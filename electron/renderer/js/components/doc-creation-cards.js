// Port of docai/app/ui/doc_creation_widgets.py — inline conversation cards
// for the "create a new document via chat" flow (design Flow7: 7.2 type
// picker, EC4 quota warning, EC5 generation failed, EC6 clarifying
// question with quick-reply chips). Each factory returns a detached element
// for chatPanel.addWidget(). Every card disables itself after its one
// action, same as the Qt widgets.

// 7.2 — Word/Excel/PowerPoint picker + "Tạo …" confirm button.
// createDocTypePicker({ defaultKey, pageCount, onConfirm(fileType) })
function createDocTypePicker({ defaultKey, pageCount, onConfirm }) {
  const S = window.DOCAI_STRINGS.DocCreation;
  const C = window.DOCAI_CONSTANTS;
  const log = window.docaiLog;
  log.debug('createDocTypePicker()', { defaultKey, pageCount });

  const el = document.createElement('div');
  el.className = 'doc-type-picker';
  const options = document.createElement('div');
  options.className = 'type-options';
  el.appendChild(options);

  let selected = C.CREATE_TYPES.includes(defaultKey) ? defaultKey : C.CREATE_TYPES[0];
  const cards = new Map();
  for (const key of C.CREATE_TYPES) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'type-option';
    card.setAttribute('aria-pressed', 'false');
    const ft = document.createElement('span');
    ft.className = `ft ft-${key}`;
    ft.textContent = C.FILE_BADGE[key];
    const label = document.createElement('span');
    label.textContent = S.TYPE_LABELS[key];
    card.append(ft, label);
    card.addEventListener('click', () => select(key));
    cards.set(key, card);
    options.appendChild(card);
  }

  const confirmBtn = document.createElement('button');
  confirmBtn.type = 'button';
  confirmBtn.className = 'btn pri';
  confirmBtn.addEventListener('click', () => {
    log.debug('docTypePicker: confirmed', { selected });
    for (const card of cards.values()) card.disabled = true;
    confirmBtn.disabled = true;
    onConfirm(selected);
  });
  el.appendChild(confirmBtn);

  function select(key) {
    log.debug('docTypeCard.select()', { key });
    selected = key;
    for (const [k, card] of cards) {
      card.classList.toggle('on', k === key);
      card.setAttribute('aria-pressed', String(k === key));
    }
    const label = S.TYPE_LABELS[key];
    confirmBtn.textContent = S.confirm(label, key !== 'excel' ? pageCount : 0);
  }
  select(selected);
  return el;
}

// EC6 / Folder-mode clarification — AI question bubble + quick-reply chips.
// createSuggestionCard({ question, chips, onChip(text) })
function createSuggestionCard({ question, chips, onChip }) {
  const log = window.docaiLog;
  log.debug('createSuggestionCard()', { chipCount: (chips || []).length });
  const el = document.createElement('div');
  el.className = 'suggestion-card';
  const bubble = document.createElement('div');
  bubble.className = 'msg assistant';
  bubble.textContent = question;
  el.appendChild(bubble);
  if (chips && chips.length) {
    const row = document.createElement('div');
    row.className = 'chips';
    for (const text of chips) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.textContent = text;
      chip.addEventListener('click', () => {
        log.debug('suggestionCard: chip clicked');
        for (const b of row.querySelectorAll('button')) b.disabled = true;
        onChip(text);
      });
      row.appendChild(chip);
    }
    el.appendChild(row);
  }
  return el;
}

// EC4 — out of AI actions for the month.
// createQuotaWarningCard({ message, hint, onUpgrade })
function createQuotaWarningCard({ message, hint, onUpgrade }) {
  const S = window.DOCAI_STRINGS.DocCreation;
  const log = window.docaiLog;
  log.debug('createQuotaWarningCard()');
  const el = document.createElement('div');
  el.className = 'notice-card warn';
  const title = document.createElement('div');
  title.className = 'notice-title';
  title.textContent = `⚠ ${message}`;
  el.appendChild(title);
  if (hint) {
    const sub = document.createElement('div');
    sub.className = 'notice-hint';
    sub.textContent = hint;
    el.appendChild(sub);
  }
  const row = document.createElement('div');
  row.className = 'notice-actions';
  const upgrade = document.createElement('button');
  upgrade.type = 'button';
  upgrade.className = 'btn pri';
  upgrade.textContent = S.UPGRADE_PRO;
  const later = document.createElement('button');
  later.type = 'button';
  later.className = 'btn';
  later.textContent = S.LATER;
  const disable = () => { upgrade.disabled = true; later.disabled = true; };
  upgrade.addEventListener('click', () => { disable(); onUpgrade(); });
  later.addEventListener('click', disable);
  row.append(upgrade, later);
  el.appendChild(row);
  return el;
}

// EC5 — generation failed partway through.
// createGenErrorCard({ message, pagesDone, total, canSavePartial, onRetry, onSavePartial })
function createGenErrorCard({ message, pagesDone, total, canSavePartial, onRetry, onSavePartial }) {
  const S = window.DOCAI_STRINGS.DocCreation;
  const log = window.docaiLog;
  log.debug('createGenErrorCard()', { pagesDone, total, canSavePartial });
  const el = document.createElement('div');
  el.className = 'notice-card error';
  const head = document.createElement('div');
  head.className = 'notice-head';
  const icon = document.createElement('span');
  icon.className = 'notice-icon';
  icon.innerHTML = window.DOCAI_ICONS.CLOSE;
  const title = document.createElement('span');
  title.className = 'notice-title';
  title.textContent = S.GEN_FAILED_TITLE;
  head.append(icon, title);
  if (total) {
    const prog = document.createElement('span');
    prog.className = 'notice-progress';
    prog.textContent = S.genProgress(pagesDone, total);
    head.appendChild(prog);
  }
  const body = document.createElement('div');
  body.className = 'notice-hint';
  body.textContent = message;
  const row = document.createElement('div');
  row.className = 'notice-actions';
  const buttons = [];
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'btn pri';
  retry.textContent = S.RETRY;
  retry.addEventListener('click', () => { buttons.forEach((b) => { b.disabled = true; }); onRetry(); });
  buttons.push(retry);
  row.appendChild(retry);
  if (canSavePartial) {
    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'btn';
    save.textContent = S.savePartial(pagesDone);
    save.addEventListener('click', () => { buttons.forEach((b) => { b.disabled = true; }); onSavePartial(); });
    buttons.push(save);
    row.appendChild(save);
  }
  el.append(head, body, row);
  return el;
}
