import { loadConfig } from './config.js';
import { buildApp } from './server.js';

const config = loadConfig();
if (config.failOnStart) {
  console.error('FAIL_ON_START is enabled; exiting before server startup.');
  process.exit(1);
}

const app = buildApp(config);
let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  app.log.info({ signal }, 'Graceful shutdown started');
  app.readiness.break();
  await new Promise((resolve) => setTimeout(resolve, config.shutdownGraceMs));
  await app.close();
  app.log.info({ signal }, 'Graceful shutdown complete');
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
try {
  await app.listen({ port: config.port, host: config.host });
} catch (error) {
  app.log.error(error, 'Server startup failed');
  process.exit(1);
}
