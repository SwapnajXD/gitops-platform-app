import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { run } from '../src/main.js';

const logger = vi.spyOn(console, 'error').mockImplementation(() => {});
afterEach(() => {
  logger.mockClear();
});

describe('application entrypoint', () => {
  it('exits with 1 when FAIL_ON_START is enabled', async () => {
    const proc = new EventEmitter();
    const exit = vi.fn();
    await run({ env: { FAIL_ON_START: 'true' }, proc, exit });
    expect(exit).toHaveBeenCalledWith(1);
    expect(logger).toHaveBeenCalledWith(expect.stringContaining('FAIL_ON_START'));
  });

  it('exits with 1 and logs a clear error for invalid configuration', async () => {
    const proc = new EventEmitter();
    const exit = vi.fn();
    await run({ env: { PORT: 'not-a-port' }, proc, exit });
    expect(exit).toHaveBeenCalledWith(1);
    expect(logger).toHaveBeenCalledWith(expect.stringContaining('PORT must be an integer'));
  });

  it('starts on port zero and shuts down once after SIGTERM', async () => {
    const proc = new EventEmitter();
    const exit = vi.fn();
    const testApp = {
      readiness: { ready: true, isReady() { return this.ready; }, break() { this.ready = false; } },
      log: { info: vi.fn(), error: vi.fn() },
      server: { listening: false },
      listen: vi.fn(async ({ port }) => { expect(port).toBe(0); testApp.server.listening = true; }),
      close: vi.fn(async () => { testApp.server.listening = false; }),
    };
    const app = await run({
      env: { PORT: '0', HOST: '127.0.0.1', LOG_LEVEL: 'silent', SHUTDOWN_GRACE_MS: '0' },
      proc,
      exit,
      createApp: () => testApp,
    });
    expect(app.server.listening).toBe(true);
    proc.emit('SIGTERM');
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(0));
    expect(app.server.listening).toBe(false);
    expect(app.readiness.isReady()).toBe(false);
    proc.emit('SIGINT');
    await Promise.resolve();
    expect(exit).toHaveBeenCalledTimes(1);
  });
});
