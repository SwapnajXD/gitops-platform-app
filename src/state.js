export function createReadinessState(initiallyReady = true) {
  let ready = initiallyReady;
  let startupTimer;

  return {
    isReady: () => ready,
    break: () => { ready = false; },
    fix: () => { ready = true; },
    startDelay(milliseconds) {
      ready = false;
      startupTimer = setTimeout(() => { ready = true; }, milliseconds);
      startupTimer.unref?.();
    },
    clear() {
      if (startupTimer) clearTimeout(startupTimer);
    },
  };
}
