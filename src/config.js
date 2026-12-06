const positiveInteger = (name, value, { minimum = 0 } = {}) => {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < minimum) {
    throw new Error(`${name} must be an integer greater than or equal to ${minimum}`);
  }
  return parsed;
};

export function loadConfig(env = process.env) {
  return {
    port: positiveInteger('PORT', env.PORT ?? '3000', { minimum: 1 }),
    host: env.HOST ?? '0.0.0.0',
    appVersion: env.APP_VERSION ?? 'dev',
    gitSha: env.GIT_SHA ?? 'unknown',
    buildTime: env.BUILD_TIME ?? 'unknown',
    environment: env.APP_ENV ?? 'local',
    greeting: env.GREETING ?? 'Hello from GitOps Deploy Platform',
    logLevel: env.LOG_LEVEL ?? 'info',
    enableAdmin: env.ENABLE_ADMIN === 'true',
    failOnStart: env.FAIL_ON_START === 'true',
    startupDelayMs: positiveInteger('STARTUP_DELAY_MS', env.STARTUP_DELAY_MS ?? '0'),
    shutdownGraceMs: positiveInteger('SHUTDOWN_GRACE_MS', env.SHUTDOWN_GRACE_MS ?? '5000'),
  };
}

export { positiveInteger };
