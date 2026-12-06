// Shared modal shell for the design's `.scrim` + `.dlg` pattern
// (css/components/modal.css) — used by settings-dialog.js and
// convert-dialog.js so header/close-button/backdrop/Esc handling lives in
// one place.
//
// createModalShell({ name, className, title, closeLabel, onDismiss })
//   -> { el, dlg, closeBtn, show(), hide(), isOpen() }
//   name       — short id used in log lines (e.g. 'settingsDialog').
//   className  — extra class prefix: adds `${className}-scrim` to the
//                backdrop and `${className}-dlg` to the card.
//   onDismiss()— user asked to close (✕, backdrop click, Esc). The caller
//                decides whether to actually hide (e.g. not while busy).
// The caller appends its own body content to `dlg` after the header.
function createModalShell({ name, className, title, closeLabel, onDismiss }) {
  const log = window.docaiLog;
  log.debug('createModalShell()', { name });

  const el = document.createElement('div');
  el.className = `scrim ${className}-scrim hidden`;
  el.setAttribute('role', 'presentation');

  const dlg = document.createElement('div');
  dlg.className = `dlg ${className}-dlg`;
  dlg.setAttribute('role', 'dialog');
  dlg.setAttribute('aria-modal', 'true');
  dlg.setAttribute('aria-label', title);
  el.appendChild(dlg);

  const header = document.createElement('div');
  header.className = 'dlg-head';
  const heading = document.createElement('h4');
  heading.textContent = title;
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'dlg-close';
  closeBtn.setAttribute('aria-label', closeLabel);
  closeBtn.title = closeLabel;
  closeBtn.innerHTML = window.DOCAI_ICONS.CLOSE;
  closeBtn.addEventListener('click', () => dismiss('close-button'));
  header.append(heading, closeBtn);
  dlg.appendChild(header);

  let open = false;

  function dismiss(source) {
    log.debug(`${name}: dismiss requested`, { source });
    if (onDismiss) onDismiss();
  }

  // Click on the dimmed backdrop (outside the card) dismisses, same as
  // QDialog.reject on the ✕ button.
  el.addEventListener('mousedown', (ev) => {
    if (ev.target === el) dismiss('backdrop');
  });
  // Document-level, not on `el`: focus often isn't inside the dialog (e.g.
  // after a click on non-focusable text, or a button disabled while busy).
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && open) {
      ev.stopPropagation();
      dismiss('escape');
    }
  });

  function show() {
    log.debug(`${name}: show`);
    open = true;
    el.classList.remove('hidden');
  }

  function hide() {
    log.debug(`${name}: hide`);
    open = false;
    el.classList.add('hidden');
  }

  return { el, dlg, closeBtn, show, hide, isOpen: () => open };
}
