import { loadConfig } from './config.js';
import { buildApp, startShutdown } from './server.js';

export async function run({ env = process.env, proc = process, exit = process.exit, createApp = buildApp } = {}) {
  let config;
  try {
    config = loadConfig(env);
  } catch (error) {
    console.error(`Invalid configuration: ${error.message}`);
    exit(1);
    return;
  }

  if (config.failOnStart) {
    console.error('FAIL_ON_START is enabled; exiting before server startup.');
    exit(1);
    return;
  }

  const app = createApp(config);
  const shutdown = startShutdown(app, config.shutdownGraceMs, { exit });
  proc.on('SIGTERM', shutdown);
  proc.on('SIGINT', shutdown);
  try {
    await app.listen({ port: config.port, host: config.host });
    return app;
  } catch (error) {
    app.log.error(error, 'Server startup failed');
    exit(1);
  }
}
