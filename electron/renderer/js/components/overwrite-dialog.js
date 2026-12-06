// Port of docai/app/ui/modals.py's OverwriteDialog, laid out per the
// design's 11.4 "Xác nhận ghi đè" (project/DocAI UI v4 - Electron.dc.html):
// icon tile + "Ghi đè <file>?" + secondary "Lưu bản mới" / primary "Ghi đè".
//
// createOverwriteDialog() -> { el, ask(fileName) }
//   ask() resolves 'overwrite' | 'copy', or null if dismissed (✕ / Esc /
//   backdrop — QDialog.reject, which main_window.py treats as "do nothing").
function createOverwriteDialog() {
  const S = window.DOCAI_STRINGS.Overwrite;
  const log = window.docaiLog;
  log.debug('createOverwriteDialog()');

  const shell = createModalShell({
    name: 'overwriteDialog',
    className: 'overwrite',
    title: S.title(''),
    closeLabel: S.CLOSE,
    onDismiss: () => settle(null),
  });
  const heading = shell.dlg.querySelector('.dlg-head h4');

  const body = document.createElement('div');
  body.className = 'overwrite-body';
  const icon = document.createElement('div');
  icon.className = 'dico';
  icon.innerHTML = window.DOCAI_ICONS.SAVE;
  const message = document.createElement('p');
  body.append(icon, message);

  const actions = document.createElement('div');
  actions.className = 'acts2';
  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'btn';
  copyBtn.textContent = S.SAVE_COPY;
  copyBtn.addEventListener('click', () => settle('copy'));
  const overwriteBtn = document.createElement('button');
  overwriteBtn.type = 'button';
  overwriteBtn.className = 'btn pri';
  overwriteBtn.textContent = S.OVERWRITE;
  overwriteBtn.addEventListener('click', () => settle('overwrite'));
  actions.append(copyBtn, overwriteBtn);

  shell.dlg.append(body, actions);

  let resolver = null;

  function settle(choice) {
    log.debug('overwriteDialog: settled', { choice });
    shell.hide();
    const resolve = resolver;
    resolver = null;
    if (resolve) resolve(choice);
  }

  function ask(fileName) {
    log.debug('overwriteDialog.ask()');
    if (resolver) settle(null);
    heading.textContent = S.title(fileName);
    shell.dlg.setAttribute('aria-label', S.title(fileName));
    message.textContent = S.message(fileName);
    shell.show();
    overwriteBtn.focus();
    return new Promise((resolve) => { resolver = resolve; });
  }

  return { el: shell.el, ask };
}
