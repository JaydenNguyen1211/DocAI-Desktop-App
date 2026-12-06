function createEmptyState({ onSend, onAttach }) {
  const S = window.DOCAI_STRINGS;
  const log = window.docaiLog;
  log.debug('createEmptyState()');

  const el = document.createElement('div');
  el.className = 'empty-state';

  const logo = document.createElement('div');
  logo.className = 'logo';

  const title = document.createElement('div');
  title.className = 'title';
  title.textContent = S.App.APP_NAME;

  const subtitle = document.createElement('div');
  subtitle.className = 'subtitle';
  subtitle.textContent = S.EmptyState.SUBTITLE;

  const chips = document.createElement('div');
  chips.className = 'chips';
  for (const label of S.EmptyState.CHIPS) {
    const chip = document.createElement('div');
    chip.className = 'chip';
    chip.textContent = label;
    chip.addEventListener('click', () => {
      log.debug('emptyState: chip clicked', { label });
      input.value = label;
      input.focus();
    });
    chips.appendChild(chip);
  }

  const inputRow = document.createElement('div');
  inputRow.className = 'input-row';
  const attachBtn = document.createElement('button');
  attachBtn.className = 'attach-btn';
  attachBtn.textContent = '📎';
  attachBtn.title = S.EmptyState.ATTACH_TITLE;
  attachBtn.addEventListener('click', () => {
    log.debug('emptyState: attach clicked');
    onAttach();
  });
  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = S.EmptyState.INPUT_PLACEHOLDER;
  const sendBtn = document.createElement('button');
  sendBtn.textContent = S.Common.SEND_GLYPH;
  inputRow.append(attachBtn, input, sendBtn);

  function submit() {
    const text = input.value.trim();
    if (!text) return;
    log.debug('emptyState.submit()');
    input.value = '';
    onSend(text);
  }
  sendBtn.addEventListener('click', submit);
  input.addEventListener('keydown', (event) => { if (event.key === 'Enter') submit(); });

  el.addEventListener('dragover', (event) => { event.preventDefault(); });
  el.addEventListener('drop', (event) => {
    event.preventDefault();
    // Handled here, not again by app.js's window-level drop handler.
    event.stopPropagation();
    const file = event.dataTransfer.files[0];
    const path = file ? window.docai.pathForFile(file) : null;
    if (path) {
      log.debug('emptyState: file dropped');
      onAttach(path);
    }
  });

  el.append(logo, title, subtitle, chips, inputRow);
  return { el };
}
