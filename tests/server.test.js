import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp, startShutdown } from '../src/server.js';
import { loadConfig } from '../src/config.js';

const base = { ...loadConfig({ LOG_LEVEL: process.env.LOG_LEVEL ?? 'silent' }), shutdownGraceMs: 0 };
let apps = [];
function appFor(overrides = {}) {
  const app = buildApp({ ...base, ...overrides });
  apps.push(app);
  return app;
}
afterEach(async () => {
  for (const app of apps) {
    app.readiness.clear();
    await app.close();
  }
  apps = [];
  vi.useRealTimers();
});

describe('HTTP endpoints', () => {
  it('renders configured version and greeting as HTML', async () => {
    const response = await appFor({
      appVersion: '1.2.3',
      gitSha: 'abc',
      buildTime: '2026-12-12T10:00:00Z',
      environment: 'dev',
      greeting: 'Hi!',
    }).inject('/');
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toContain('text/html');
    expect(response.body).toContain('<h2 id="release-heading">Release information</h2>');
    expect(response.body).toContain('<dt>Version</dt><dd>1.2.3</dd>');
    expect(response.body).toContain('<dt>Git SHA</dt><dd>abc</dd>');
    expect(response.body).toContain('<dt>Environment</dt><dd>dev</dd>');
    expect(response.body).toContain('<dt>Build time</dt><dd>2026-12-12T10:00:00Z</dd>');
    expect(response.body).toContain('1.2.3');
    expect(response.body).toContain('abc');
    expect(response.body).toContain('Hi!');
  });

  it('serves liveness and readiness and allows readiness toggles', async () => {
    const app = appFor({ enableAdmin: true });
    expect((await app.inject('/healthz')).statusCode).toBe(200);
    expect((await app.inject('/readyz')).json()).toEqual({ status: 'ready' });
    await app.inject({ method: 'POST', url: '/admin/break-ready' });
    expect((await app.inject('/readyz')).statusCode).toBe(503);
    await app.inject({ method: 'POST', url: '/admin/fix-ready' });
    expect((await app.inject('/readyz')).statusCode).toBe(200);
  });

  it('hides admin endpoints unless explicitly enabled', async () => {
    const response = await appFor().inject({ method: 'POST', url: '/admin/break-ready' });
    expect(response.statusCode).toBe(404);
  });

  it('returns version metadata', async () => {
    const response = await appFor({ appVersion: 'v1', gitSha: 'sha', buildTime: 'time', environment: 'test' }).inject('/version');
    expect(response.json()).toMatchObject({ version: 'v1', gitSha: 'sha', buildTime: 'time', environment: 'test' });
    expect(response.json().hostname).toBeTruthy();
  });

  it('exports request metrics using route patterns and omits probe requests', async () => {
    const app = appFor();
    await app.inject('/');
    await app.inject('/healthz');
    await app.inject('/readyz');
    const metrics = (await app.inject('/metrics')).body;
    expect(metrics).toContain('http_requests_total{method="GET",route="/",status="200"} 1');
    expect(metrics).not.toContain('route="/healthz"');
    expect(metrics).not.toContain('route="/readyz"');
  });

  it('uses a constant label for unmatched routes', async () => {
    const app = appFor();
    const privatePath = '/random-path-do-not-label';
    await app.inject(privatePath);
    const metrics = (await app.inject('/metrics')).body;
    expect(metrics).toContain('route="unmatched"');
    expect(metrics).not.toContain(privatePath);
  });

  it('keeps readiness false until startup delay expires', async () => {
    vi.useFakeTimers();
    const app = appFor({ startupDelayMs: 100 });
    expect((await app.inject('/readyz')).statusCode).toBe(503);
    await vi.advanceTimersByTimeAsync(100);
    expect((await app.inject('/readyz')).statusCode).toBe(200);
  });
});

describe('configuration', () => {
  it('provides defaults and parses explicit values', () => {
    expect(loadConfig({})).toMatchObject({ port: 3000, host: '0.0.0.0', appVersion: 'dev', enableAdmin: false, greeting: expect.any(String) });
    expect(loadConfig({ PORT: '3100', ENABLE_ADMIN: 'true', STARTUP_DELAY_MS: '250' })).toMatchObject({ port: 3100, enableAdmin: true, startupDelayMs: 250 });
  });

  it('rejects invalid numeric settings with a clear error', () => {
    expect(() => loadConfig({ PORT: 'abc' })).toThrow('PORT must be an integer');
    expect(() => loadConfig({ STARTUP_DELAY_MS: '-1' })).toThrow('STARTUP_DELAY_MS must be an integer');
  });
});

describe('process lifecycle', () => {
  it('marks the app not ready, closes it after the grace period, and exits once', async () => {
    const app = appFor();
    const exit = vi.fn();
    const shutdown = startShutdown(app, 0, { exit });

    await shutdown('SIGTERM');
    expect(app.readiness.isReady()).toBe(false);
    expect(exit).toHaveBeenCalledOnce();
    await shutdown('SIGINT');
    expect(exit).toHaveBeenCalledOnce();
  });
});
