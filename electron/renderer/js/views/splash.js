(async function () {
  const S = window.DOCAI_STRINGS;
  const log = window.docaiLog;
  log.debug('splash: view init');

  // Page after a successful login/signup or an already-active session.
  const MAIN_WINDOW_PAGE = 'index.html';

  const loadingCard = document.getElementById('loadingCard');
  const appTitle = document.getElementById('appTitle');
  const statusEl = document.getElementById('status');
  document.title = `${S.App.APP_NAME} — ${S.Splash.LOGIN}`;
  appTitle.textContent = S.App.APP_NAME;
  statusEl.textContent = S.Splash.STARTING;

  const authCard = document.getElementById('authCard');
  const authHeading = document.getElementById('authHeading');
  const authSub = document.getElementById('authSub');
  const emailLabel = document.getElementById('emailLabel');
  const emailInput = document.getElementById('emailInput');
  const passwordLabel = document.getElementById('passwordLabel');
  const passwordInput = document.getElementById('passwordInput');
  const authError = document.getElementById('authError');
  const authErrorText = document.getElementById('authErrorText');
  const submitBtn = document.getElementById('submitBtn');
  const switchHint = document.getElementById('switchHint');
  const switchBtn = document.getElementById('switchBtn');
  const officeStatus = document.getElementById('officeStatus');

  emailLabel.textContent = S.Splash.EMAIL_LABEL;
  emailInput.placeholder = S.Splash.EMAIL_PLACEHOLDER;
  passwordLabel.textContent = S.Splash.PASSWORD_LABEL;
  passwordInput.placeholder = S.Splash.PASSWORD_PLACEHOLDER;

  const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  // "login" | "signup" — docai/app/ui/splash.py's SplashWindow._mode.
  let mode = 'login';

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

  // ── Login/signup form (docai/app/ui/splash.py's SplashWindow) ────────────

  function showError(message) {
    log.debug('splash.showError()', { message });
    authErrorText.textContent = message;
    authError.classList.add('visible');
  }

  function hideError() {
    log.debug('splash.hideError()');
    authError.classList.remove('visible');
  }

  function applyMode() {
    log.debug('splash.applyMode()', { mode });
    // Mirrors docai/app/ui/splash.py's SplashWindow._toggle_mode: the hint
    // next to the switch button always names the *other* mode ("no
    // account yet?" while on the login form, "already have one?" while on
    // the signup form), and the switch button itself jumps to that mode.
    if (mode === 'signup') {
      authHeading.textContent = S.Splash.SIGNUP;
      authSub.textContent = S.Splash.SIGNUP_SUB;
      submitBtn.textContent = S.Splash.SIGNUP;
      switchHint.textContent = S.Splash.HAS_ACCOUNT_HINT;
      switchBtn.textContent = S.Splash.LOGIN;
    } else {
      authHeading.textContent = S.Splash.LOGIN;
      authSub.textContent = S.Splash.LOGIN_SUB;
      submitBtn.textContent = S.Splash.LOGIN;
      switchHint.textContent = S.Splash.NO_ACCOUNT_HINT;
      switchBtn.textContent = S.Splash.SIGNUP;
    }
  }

  function toggleMode() {
    log.debug('splash.toggleMode()', { from: mode });
    mode = mode === 'login' ? 'signup' : 'login';
    applyMode();
    hideError();
  }

  function setBusy(busy) {
    log.debug('splash.setBusy()', { busy, mode });
    submitBtn.disabled = busy;
    switchBtn.disabled = busy;
    emailInput.disabled = busy;
    passwordInput.disabled = busy;
    if (busy) {
      submitBtn.textContent = mode === 'login' ? S.Splash.LOGGING_IN : S.Splash.SIGNING_UP;
    } else {
      submitBtn.textContent = mode === 'login' ? S.Splash.LOGIN : S.Splash.SIGNUP;
    }
  }

  async function submit(event) {
    event.preventDefault();
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    log.debug('splash.submit()', { mode });

    if (!EMAIL_RE.test(email)) {
      showError(S.Splash.INVALID_EMAIL);
      return;
    }
    if (password.length < 6) {
      showError(S.Splash.PASSWORD_TOO_SHORT);
      return;
    }

    hideError();
    setBusy(true);
    try {
      if (mode === 'login') {
        await window.docaiApi.accountLogin(email, password);
      } else {
        await window.docaiApi.accountSignup(email, password);
      }
      log.info('splash.submit: success', { mode });
      window.location.href = MAIN_WINDOW_PAGE;
    } catch (err) {
      log.error('splash.submit: failed', { mode, message: err.message });
      setBusy(false);
      showError(err.message);
    }
  }

  async function checkOfficeEngine() {
    log.debug('splash.checkOfficeEngine()');
    officeStatus.textContent = S.Splash.CHECKING_OFFICE;
    try {
      const message = await window.docaiApi.accountDetectOfficeEngine();
      log.info('splash.checkOfficeEngine: done', { message });
      officeStatus.textContent = message;
    } catch (err) {
      log.error('splash.checkOfficeEngine: failed', { message: err.message });
      officeStatus.textContent = '';
    }
  }

  async function showAuthForm() {
    log.debug('splash.showAuthForm()');
    applyMode();
    loadingCard.style.display = 'none';
    authCard.classList.add('visible');

    try {
      const configured = await window.docaiApi.accountIsConfigured();
      if (!configured) showError(S.Splash.SERVER_NOT_CONFIGURED);
    } catch (err) {
      log.error('splash.showAuthForm: account.isConfigured failed', { message: err.message });
    }

    checkOfficeEngine();
  }

  authCard.addEventListener('submit', submit);
  switchBtn.addEventListener('click', toggleMode);

  // ── Startup sequence ───────────────────────────────────────────────────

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

  if (loggedIn) {
    window.location.href = MAIN_WINDOW_PAGE;
    return;
  }

  await showAuthForm();
})();
