// Port of docai/app/ui/modals.py's NewDocumentDialog (design Flow7 7.3 "đặt
// tên & chọn nơi lưu", EC1 duplicate name, EC2 invalid save location, EC3
// empty/forbidden name). Filesystem checks (folder writable, file exists)
// run in Python via rpc `create.checkTarget`; the name check is the same
// regex as docai/modules/common/filenames.py, mirrored in constants.js.
//
// createNewDocumentDialog() -> { el, ask({ fileType, suggestedName, defaultDir }) }
//   ask() resolves { path, openAfter } on "Tạo file", or null if canceled.
function createNewDocumentDialog() {
  const S = window.DOCAI_STRINGS.NewDocument;
  const C = window.DOCAI_CONSTANTS;
  const log = window.docaiLog;
  log.debug('createNewDocumentDialog()');

  const shell = createModalShell({
    name: 'newDocumentDialog',
    className: 'newdoc',
    title: S.DEFAULT_TITLE,
    closeLabel: S.CLOSE,
    onDismiss: () => settle(null),
  });
  const heading = shell.dlg.querySelector('.dlg-head h4');

  // ── Form page ───────────────────────────────────────────────────────────
  const form = document.createElement('div');
  form.className = 'newdoc-form';

  const nameField = document.createElement('label');
  nameField.className = 'fld';
  const nameLabel = document.createElement('span');
  nameLabel.className = 'fld-label';
  nameLabel.textContent = S.FILE_NAME_LABEL;
  const nameBox = document.createElement('div');
  nameBox.className = 'inp';
  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  const extLabel = document.createElement('span');
  extLabel.className = 'newdoc-ext';
  nameBox.append(nameInput, extLabel);
  const nameError = document.createElement('div');
  nameError.className = 'newdoc-error';
  nameError.hidden = true;
  nameField.append(nameLabel, nameBox, nameError);

  const locField = document.createElement('div');
  locField.className = 'fld';
  const locLabel = document.createElement('span');
  locLabel.className = 'fld-label';
  locLabel.textContent = S.SAVE_LOCATION_LABEL;
  const locRow = document.createElement('div');
  locRow.className = 'inp newdoc-loc';
  const locPath = document.createElement('span');
  locPath.className = 'newdoc-path';
  const changeBtn = document.createElement('button');
  changeBtn.type = 'button';
  changeBtn.className = 'btn';
  changeBtn.textContent = S.CHANGE;
  locRow.append(locPath, changeBtn);
  locField.append(locLabel, locRow);

  const openRow = document.createElement('label');
  openRow.className = 'newdoc-check';
  const openCheck = document.createElement('input');
  openCheck.type = 'checkbox';
  openCheck.checked = true;
  const openText = document.createElement('span');
  openText.textContent = S.OPEN_AFTER_CREATE;
  openRow.append(openCheck, openText);

  // EC1 — duplicate name choice (hidden until "Tạo file" finds a clash).
  const dupHost = document.createElement('div');
  dupHost.className = 'newdoc-dup';
  dupHost.hidden = true;
  const dupWarn = document.createElement('div');
  dupWarn.className = 'newdoc-error';
  dupWarn.textContent = S.DUPLICATE_WARNING;
  const renameOpt = document.createElement('button');
  renameOpt.type = 'button';
  renameOpt.className = 'newdoc-option';
  const overwriteOpt = document.createElement('button');
  overwriteOpt.type = 'button';
  overwriteOpt.className = 'newdoc-option';
  overwriteOpt.textContent = S.OVERWRITE_OLD;
  dupHost.append(dupWarn, renameOpt, overwriteOpt);

  const formActions = document.createElement('div');
  formActions.className = 'acts2';
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn';
  cancelBtn.textContent = S.CANCEL;
  const createBtn = document.createElement('button');
  createBtn.type = 'button';
  createBtn.className = 'btn pri';
  createBtn.textContent = S.CREATE_FILE;
  formActions.append(cancelBtn, createBtn);

  form.append(nameField, locField, openRow, dupHost, formActions);

  // ── EC2 error page ──────────────────────────────────────────────────────
  const errorPage = document.createElement('div');
  errorPage.className = 'newdoc-path-error';
  errorPage.hidden = true;
  const errHead = document.createElement('div');
  errHead.className = 'overwrite-body';
  const errIcon = document.createElement('div');
  errIcon.className = 'dico danger';
  errIcon.innerHTML = window.DOCAI_ICONS.ALERT;
  const errText = document.createElement('div');
  const errTitle = document.createElement('div');
  errTitle.className = 'newdoc-err-title';
  errTitle.textContent = S.PATH_ERROR_TITLE;
  const errMsg = document.createElement('p');
  errText.append(errTitle, errMsg);
  errHead.append(errIcon, errText);
  const errActions = document.createElement('div');
  errActions.className = 'acts2';
  const retryBtn = document.createElement('button');
  retryBtn.type = 'button';
  retryBtn.className = 'btn';
  retryBtn.textContent = S.RETRY;
  const chooseBtn = document.createElement('button');
  chooseBtn.type = 'button';
  chooseBtn.className = 'btn pri';
  chooseBtn.textContent = S.CHOOSE_OTHER_LOCATION;
  errActions.append(retryBtn, chooseBtn);
  errorPage.append(errHead, errActions);

  shell.dlg.append(form, errorPage);

  let resolver = null;
  let fileType = null;
  let saveDir = '';
  let dupChoice = null;
  let dupInfo = null;

  function settle(result) {
    log.debug('newDocumentDialog: settled', { created: Boolean(result) });
    shell.hide();
    const resolve = resolver;
    resolver = null;
    if (resolve) resolve(result);
  }

  function showPage(which) {
    form.hidden = which !== 'form';
    errorPage.hidden = which !== 'error';
  }

  function resetDup() {
    log.debug('newDocumentDialog.resetDup()');
    dupChoice = null;
    dupInfo = null;
    dupHost.hidden = true;
    renameOpt.classList.remove('on');
    overwriteOpt.classList.remove('on');
  }

  // EC3 — returns the error text, or '' if the name is fine.
  function nameProblem() {
    const name = nameInput.value.trim();
    if (!name) return S.NAME_EMPTY;
    const forbidden = [...new Set(name.match(C.FORBIDDEN_FILENAME_RE) || [])].sort();
    return forbidden.length ? S.nameForbidden(forbidden.join(' ')) : '';
  }

  function validate() {
    const problem = nameProblem();
    nameError.hidden = !problem;
    nameError.textContent = problem ? `⚠ ${problem}` : '';
    nameBox.classList.toggle('err', Boolean(problem));
    createBtn.disabled = Boolean(problem) || (!dupHost.hidden && !dupChoice);
  }

  function setDir(dir) {
    log.debug('newDocumentDialog.setDir()');
    saveDir = dir;
    locPath.textContent = dir;
    locPath.title = dir;
  }

  async function pickDir() {
    log.debug('newDocumentDialog.pickDir()');
    const dir = await window.docai.openDirectory();
    if (dir) setDir(dir);
    return dir;
  }

  function pickDup(choice) {
    log.debug('newDocumentDialog.pickDup()', { choice });
    dupChoice = choice;
    renameOpt.classList.toggle('on', choice === 'rename');
    overwriteOpt.classList.toggle('on', choice === 'overwrite');
    validate();
  }

  async function create() {
    if (nameProblem()) return;
    const name = nameInput.value.trim();
    createBtn.disabled = true;
    let info;
    try {
      info = await window.docaiApi.createCheckTarget({ folder: saveDir, name, fileType });
    } catch (err) {
      log.error('newDocumentDialog: create.checkTarget failed', { message: err.message });
      validate();
      return;
    }
    if (!info.dirOk) {
      // EC2.
      errMsg.textContent = S.pathErrorMessage(saveDir);
      showPage('error');
      validate();
      return;
    }
    if (info.exists && !dupChoice) {
      // EC1 — make the user choose rename vs overwrite before continuing.
      dupInfo = info;
      renameOpt.textContent = S.renameTo(info.renameName);
      dupHost.hidden = false;
      validate();
      return;
    }
    const path = dupChoice === 'rename' ? (dupInfo || info).renamePath : info.path;
    settle({ path, openAfter: openCheck.checked });
  }

  nameInput.addEventListener('input', () => { resetDup(); validate(); });
  nameInput.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !createBtn.disabled) create(); });
  changeBtn.addEventListener('click', async () => {
    if (await pickDir()) { resetDup(); validate(); }
  });
  renameOpt.addEventListener('click', () => pickDup('rename'));
  overwriteOpt.addEventListener('click', () => pickDup('overwrite'));
  cancelBtn.addEventListener('click', () => settle(null));
  createBtn.addEventListener('click', create);
  retryBtn.addEventListener('click', () => showPage('form'));
  chooseBtn.addEventListener('click', async () => {
    await pickDir();
    showPage('form');
  });

  function ask({ fileType: type, suggestedName, defaultDir }) {
    log.debug('newDocumentDialog.ask()', { fileType: type });
    if (resolver) settle(null);
    fileType = type;
    const title = S.TITLES[type] || S.DEFAULT_TITLE;
    heading.textContent = title;
    shell.dlg.setAttribute('aria-label', title);
    nameInput.value = suggestedName || '';
    extLabel.textContent = C.CREATE_EXT[type] || '';
    openCheck.checked = true;
    setDir(defaultDir);
    resetDup();
    showPage('form');
    validate();
    shell.show();
    nameInput.focus();
    nameInput.select();
    return new Promise((resolve) => { resolver = resolve; });
  }

  return { el: shell.el, ask };
}
