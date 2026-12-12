import os from 'node:os';
import Fastify from 'fastify';
import client from 'prom-client';
import { createReadinessState } from './state.js';

export function buildApp(config) {
  const app = Fastify({ logger: { level: config.logLevel } });
  const readiness = createReadinessState(config.startupDelayMs === 0);
  const registry = new client.Registry();
  client.collectDefaultMetrics({ register: registry });
  const requests = new client.Counter({
    name: 'http_requests_total', help: 'Total HTTP requests', labelNames: ['method', 'route', 'status'], registers: [registry],
  });
  const duration = new client.Histogram({
    name: 'http_request_duration_seconds', help: 'HTTP request duration in seconds',
    labelNames: ['method', 'route', 'status'], registers: [registry],
  });
  const excluded = new Set(['/metrics', '/healthz', '/readyz']);

  if (config.startupDelayMs > 0) readiness.startDelay(config.startupDelayMs);

  app.addHook('onRequest', async (request) => { request.metricsStart = process.hrtime.bigint(); });
  app.addHook('onResponse', async (request, reply) => {
    const route = request.routeOptions?.url ?? 'unmatched';
    if (excluded.has(route)) return;
    const labels = { method: request.method, route, status: String(reply.statusCode) };
    requests.inc(labels);
    duration.observe(labels, Number(process.hrtime.bigint() - request.metricsStart) / 1e9);
  });

  app.get('/', async (_request, reply) => reply.type('text/html; charset=utf-8').send(
    `<!doctype html><html><head><title>GitOps Deploy Platform</title></head><body><h1>GitOps Deploy Platform</h1><section aria-labelledby="release-heading"><h2 id="release-heading">Release information</h2><dl><dt>Version</dt><dd>${escapeHtml(config.appVersion)}</dd><dt>Git SHA</dt><dd>${escapeHtml(config.gitSha)}</dd><dt>Environment</dt><dd>${escapeHtml(config.environment)}</dd><dt>Build time</dt><dd>${escapeHtml(config.buildTime)}</dd></dl></section><p>${escapeHtml(config.greeting)}</p></body></html>`,
  ));
  app.get('/healthz', { logLevel: 'warn' }, async () => ({ status: 'ok' }));
  app.get('/readyz', { logLevel: 'warn' }, async (_request, reply) => {
    if (!readiness.isReady()) return reply.code(503).send({ status: 'not-ready' });
    return { status: 'ready' };
  });
  app.get('/version', async () => ({ version: config.appVersion, gitSha: config.gitSha, buildTime: config.buildTime, environment: config.environment, hostname: os.hostname() }));
  app.get('/metrics', { logLevel: 'warn' }, async (_request, reply) => reply.type(registry.contentType).send(await registry.metrics()));

  if (config.enableAdmin) {
    app.post('/admin/break-ready', async () => { readiness.break(); return { status: 'not-ready' }; });
    app.post('/admin/fix-ready', async () => { readiness.fix(); return { status: 'ready' }; });
  }

  app.decorate('readiness', readiness);
  return app;
}

export function startShutdown(app, graceMs, processApi = process) {
  let shuttingDown = false;
  return async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    app.log.info({ signal }, 'Graceful shutdown started');
    app.readiness.break();
    await new Promise((resolve) => setTimeout(resolve, graceMs));
    await app.close();
    app.log.info({ signal }, 'Graceful shutdown complete');
    processApi.exit(0);
  };
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}
