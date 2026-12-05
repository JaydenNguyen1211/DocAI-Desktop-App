(async function () {
  const S = window.DOCAI_STRINGS;
  const log = window.docaiLog;
  const statusEl = document.getElementById('status');
  statusEl.textContent = S.Splash.STARTING;

  async function waitForBackend(
    maxAttempts = window.DOCAI_CONSTANTS.BACKEND_POLL_MAX_ATTEMPTS,
    delayMs = window.DOCAI_CONSTANTS.BACKEND_POLL_DELAY_MS,
  ) {
    log.debug('splash.waitForBackend()', { maxAttempts, delayMs });
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const result = await window.docaiApi.systemPing();
        if (result === 'pong') return true;
      } catch (err) {
        // backend not ready yet — retry
        log.debug('splash.waitForBackend: not ready yet', { attempt, message: err.message });
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    return false;
  }

  const ready = await waitForBackend();
  log.info('splash: backend ready', { ready });
  if (!ready) {
    statusEl.textContent = S.Splash.BACKEND_UNREACHABLE;
    statusEl.classList.add('error');
    return;
  }

  let loggedIn = false;
  try {
    loggedIn = await window.docaiApi.accountIsLoggedIn();
    log.info('splash: isLoggedIn', { loggedIn });
  } catch (err) {
    log.error('splash: isLoggedIn failed', { message: err.message });
    statusEl.textContent = S.Common.errorPrefix(err.message);
    statusEl.classList.add('error');
    return;
  }

  window.location.href = loggedIn ? 'index.html' : 'index.html?login=1';
})();
