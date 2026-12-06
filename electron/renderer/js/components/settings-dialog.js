// Mirrors docai/app/ui/modals.py's SettingsDialog ("Cài đặt & tài khoản"):
// three tabs — Account (email/plan/quota + log out), Business (company info
// the AI uses to auto-fill administrative documents), Limits (placeholder).
//
// Visual shell follows the design's shared modal pattern (`.scrim` + `.dlg`,
// project/DocAI UI v4 - Electron.dc.html) via components/modal.js's
// createModalShell + css/components/modal.css; the
// design has no dedicated Settings screen, so tab/field layout follows the
// Python dialog.
//
// Business logic stays in Python: account.me / account.logout /
// account.updateBusiness / account.loadConfig / account.saveConfig rpc calls.
//
// createSettingsDialog({ onClosed, onLoggedOut }) -> { el, open, close }
//   onClosed()     — dialog dismissed (saved or cancelled); caller refreshes
//                    the account/plan display, like main_window.py's
//                    _open_settings -> _refresh_account after exec().
//   onLoggedOut()  — the user logged out; caller returns to the login screen.
function createSettingsDialog({ onClosed, onLoggedOut } = {}) {
  const S = window.DOCAI_STRINGS.Settings;
  const C = window.DOCAI_CONSTANTS;
  const log = window.docaiLog;
  log.debug('createSettingsDialog()');

  const shell = createModalShell({
    name: 'settingsDialog',
    className: 'settings',
    title: S.TITLE,
    closeLabel: S.CLOSE,
    onDismiss: () => close(),
  });
  const { el, dlg, closeBtn } = shell;

  // ── Tabs ────────────────────────────────────────────────────────────────
  const tabsRow = document.createElement('div');
  tabsRow.className = 'settings-tabs';
  tabsRow.setAttribute('role', 'tablist');
  const tabNames = [S.TAB_ACCOUNT, S.TAB_BUSINESS, S.TAB_LIMITS];
  const tabBtns = tabNames.map((name, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'settings-tab';
    btn.setAttribute('role', 'tab');
    btn.textContent = name;
    btn.addEventListener('click', () => switchTab(idx));
    tabsRow.appendChild(btn);
    return btn;
  });

  const pages = [buildAccountTab(), buildBusinessTab(), buildLimitsTab()];
  const stack = document.createElement('div');
  stack.className = 'settings-stack';
  stack.append(...pages.map((p) => p.el));

  // ── Footer ──────────────────────────────────────────────────────────────
  const acts = document.createElement('div');
  acts.className = 'acts2';
  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'btn pri';
  saveBtn.textContent = S.SAVE;
  saveBtn.addEventListener('click', save);
  acts.appendChild(saveBtn);

  const note = document.createElement('div');
  note.className = 'dlg-footnote';
  note.textContent = S.FOOTNOTE;

  dlg.append(tabsRow, stack, acts, note);

  const accountTab = pages[0];
  const businessTab = pages[1];
  // Guards against a slow account.me reply from a previous open() landing
  // after the dialog was closed and reopened.
  let loadToken = 0;

  function switchTab(idx) {
    log.debug('settingsDialog.switchTab()', { idx });
    tabBtns.forEach((btn, i) => {
      btn.classList.toggle('on', i === idx);
      btn.setAttribute('aria-selected', String(i === idx));
    });
    pages.forEach((page, i) => { page.el.hidden = i !== idx; });
  }

  function buildAccountTab() {
    log.debug('settingsDialog.buildAccountTab()');
    const page = document.createElement('div');
    page.className = 'settings-page settings-account';
    page.setAttribute('role', 'tabpanel');

    const values = {};
    [
      ['email', S.FIELD_ACCOUNT],
      ['plan', S.FIELD_PLAN],
      ['quota', S.FIELD_QUOTA],
    ].forEach(([key, label]) => {
      const row = document.createElement('div');
      row.className = 'settings-kv';
      const k = document.createElement('span');
      k.className = 'k';
      k.textContent = label;
      const v = document.createElement('span');
      v.className = 'v';
      values[key] = v;
      row.append(k, v);
      page.appendChild(row);
    });

    const divider = document.createElement('hr');
    divider.className = 'settings-divider';
    const spacer = document.createElement('div');
    spacer.className = 'settings-spacer';
    const logoutRow = document.createElement('div');
    logoutRow.className = 'acts2';
    const logoutBtn = document.createElement('button');
    logoutBtn.type = 'button';
    logoutBtn.className = 'btn';
    logoutBtn.textContent = S.LOGOUT;
    logoutBtn.addEventListener('click', logout);
    logoutRow.appendChild(logoutBtn);
    page.append(divider, spacer, logoutRow);

    return { el: page, values };
  }

  function buildBusinessTab() {
    log.debug('settingsDialog.buildBusinessTab()');
    const page = document.createElement('div');
    page.className = 'settings-page settings-business';
    page.setAttribute('role', 'tabpanel');

    const inputs = {};
    C.BUSINESS_FIELDS.forEach((key) => {
      const fld = document.createElement('label');
      fld.className = 'fld';
      const lbl = document.createElement('span');
      lbl.className = 'fld-label';
      lbl.textContent = S.BUSINESS_LABELS[key];
      const wrap = document.createElement('div');
      wrap.className = 'inp';
      const input = document.createElement('input');
      input.type = 'text';
      input.name = key;
      input.autocomplete = 'off';
      wrap.appendChild(input);
      inputs[key] = input;
      fld.append(lbl, wrap);
      page.appendChild(fld);
    });
    return { el: page, inputs };
  }

  function buildLimitsTab() {
    log.debug('settingsDialog.buildLimitsTab()');
    const page = document.createElement('div');
    page.className = 'settings-page settings-limits';
    page.setAttribute('role', 'tabpanel');
    const lbl = document.createElement('p');
    lbl.className = 'settings-muted';
    lbl.textContent = S.LIMITS_PLACEHOLDER;
    page.appendChild(lbl);
    return { el: page };
  }

  async function open() {
    log.debug('settingsDialog.open()');
    const token = ++loadToken;
    switchTab(0);
    saveBtn.disabled = false;

    const v = accountTab.values;
    v.email.textContent = S.EMPTY_VALUE;
    v.plan.textContent = S.LOADING;
    v.plan.classList.remove('err');
    v.quota.textContent = S.LOADING;
    Object.values(businessTab.inputs).forEach((input) => { input.value = ''; });

    shell.show();
    closeBtn.focus();

    // Local values first (instant), then the server's account info —
    // same order as the Qt dialog's constructor -> _load_account worker.
    try {
      const [email, cfg] = await Promise.all([
        window.docaiApi.accountCurrentEmail(),
        window.docaiApi.accountLoadConfig(),
      ]);
      if (token !== loadToken) return;
      v.email.textContent = email || S.EMPTY_VALUE;
      const biz = (cfg && cfg.business) || {};
      C.BUSINESS_FIELDS.forEach((key) => { businessTab.inputs[key].value = biz[key] || ''; });
    } catch (err) {
      log.error('settingsDialog.open: failed to load local account/config', { message: err.message });
    }

    try {
      const me = await window.docaiApi.accountMe();
      if (token !== loadToken) return;
      applyAccount(me || {});
    } catch (err) {
      if (token !== loadToken) return;
      // modals.py: `self._me_worker.err.connect(lambda msg: plan.setText(msg))`
      log.debug('settingsDialog.open: account.me failed', { message: err.message });
      v.plan.textContent = err.message;
      v.plan.classList.add('err');
      v.quota.textContent = S.EMPTY_VALUE;
    }
  }

  function applyAccount(data) {
    log.debug('settingsDialog.applyAccount()', { plan: data.plan });
    const v = accountTab.values;
    v.email.textContent = data.email || v.email.textContent || S.EMPTY_VALUE;
    v.plan.textContent = data.plan === C.PLAN.PRO ? S.PLAN_PRO : S.PLAN_FREE;
    v.quota.textContent = S.quotaValue(data.quota_remaining ?? 0, data.quota_limit ?? 0);
    // Sync business info from the server into still-empty inputs.
    const biz = data.business || {};
    C.BUSINESS_FIELDS.forEach((key) => {
      const input = businessTab.inputs[key];
      if (biz[key] && !input.value.trim()) input.value = String(biz[key]);
    });
  }

  async function save() {
    log.debug('settingsDialog.save()');
    const business = {};
    C.BUSINESS_FIELDS.forEach((key) => { business[key] = businessTab.inputs[key].value.trim(); });
    saveBtn.disabled = true;
    try {
      // Save locally first so chat can use it right away.
      const cfg = await window.docaiApi.accountLoadConfig();
      cfg.business = business;
      await window.docaiApi.accountSaveConfig(cfg);
      log.info('settingsDialog.save: business info saved locally');
    } catch (err) {
      log.error('settingsDialog.save: failed to save config', { message: err.message });
    }
    // Sync to the server in the background; don't block closing the dialog
    // (the Qt version also swallowed this worker's error).
    window.docaiApi.accountUpdateBusiness(business)
      .then(() => log.debug('settingsDialog.save: business synced to server'))
      .catch((err) => log.debug('settingsDialog.save: server sync failed', { message: err.message }));
    close();
  }

  async function logout() {
    log.info('settingsDialog.logout()');
    try {
      await window.docaiApi.accountLogout();
    } catch (err) {
      log.error('settingsDialog.logout: account.logout failed', { message: err.message });
      return;
    }
    shell.hide();
    if (onLoggedOut) onLoggedOut();
  }

  function close() {
    if (!shell.isOpen()) return;
    log.debug('settingsDialog.close()');
    loadToken++;
    shell.hide();
    if (onClosed) onClosed();
  }

  return { el, open, close };
}
