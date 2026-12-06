// Port of docai/app/ui/chat.py's ChatPanel: header, conversation (user/AI
// bubbles, centered system lines, clickable file cards, arbitrary inline
// cards), quick-action chips above the input, attach + send buttons, and the
// "typed out" reveal of AI replies (main_window.py's _start_stream).
// Visual language follows the design (project/DocAI UI v4 - Electron.dc.html):
// `.bub` bubbles, `.sysline` status pills, `.ctx` + `.ft` file chips, `.chips`.
//
// createChatPanel({ onSend, onAttach, onFileCard })
//   onSend(text)          — user submitted text (Enter / send / chip click)
//   onAttach()            — paperclip clicked (main_window.py's _pick_file)
//   onFileCard(target)    — a file card was clicked; `target` is its full
//                           path if it has one, else its display name
function createChatPanel({ onSend, onAttach, onFileCard } = {}) {
  const S = window.DOCAI_STRINGS;
  const C = window.DOCAI_CONSTANTS;
  const log = window.docaiLog;
  log.debug('createChatPanel()');

  const el = document.createElement('div');
  el.className = 'chat-panel';

  const header = document.createElement('div');
  header.className = 'chat-h';
  header.textContent = S.Chat.HEADER;

  const messages = document.createElement('div');
  messages.className = 'messages';

  const chipsRow = document.createElement('div');
  chipsRow.className = 'chat-chips chips';

  const inputRow = document.createElement('div');
  inputRow.className = 'input-row';
  const attachBtn = document.createElement('button');
  attachBtn.type = 'button';
  attachBtn.className = 'attach-btn';
  attachBtn.title = S.Chat.ATTACH_TOOLTIP;
  attachBtn.setAttribute('aria-label', S.Chat.ATTACH_TOOLTIP);
  attachBtn.innerHTML = window.DOCAI_ICONS.PAPERCLIP;
  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = S.Common.INPUT_PLACEHOLDER;
  const sendBtn = document.createElement('button');
  sendBtn.type = 'button';
  sendBtn.className = 'send-btn';
  sendBtn.title = S.Chat.SEND_TOOLTIP;
  sendBtn.setAttribute('aria-label', S.Chat.SEND_TOOLTIP);
  sendBtn.innerHTML = window.DOCAI_ICONS.SEND;
  inputRow.append(attachBtn, input, sendBtn);

  el.append(header, messages, chipsRow, inputRow);

  let streamBubble = null;
  let typeTimer = null;

  function scrollToBottom() {
    messages.scrollTop = messages.scrollHeight;
  }

  function append(node) {
    messages.appendChild(node);
    scrollToBottom();
    return node;
  }

  // Back-compat entry point used before chat.py was fully ported:
  // role 'user' | 'assistant'; `pending`/`error` add state classes.
  function addMessage(role, text, { pending = false, error = false } = {}) {
    log.debug('chatPanel.addMessage()', { role, pending, error });
    const msg = document.createElement('div');
    msg.className = `msg ${role}${pending ? ' pending' : ''}${error ? ' error' : ''}`;
    msg.textContent = text;
    return append(msg);
  }

  const addUser = (text) => addMessage('user', text);
  // chat.py's add_ai — static AI bubble, no typing effect.
  const addAi = (text) => addMessage('assistant', text);

  // chat.py's add_system — centered status line (design `.sysline`).
  function addSystem(text) {
    log.debug('chatPanel.addSystem()');
    const line = document.createElement('div');
    line.className = 'sysline';
    line.textContent = text;
    return append(line);
  }

  // chat.py's add_file_card — clickable file chip. `path` (optional) is what
  // gets opened on click; without it the click reports the display name
  // (mock artifacts from classify_intent).
  function addFileCard({ name, fileType = null, badge = null, note = '', path = null }) {
    log.debug('chatPanel.addFileCard()', { fileType, hasPath: Boolean(path) });
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'file-card ctx';
    card.title = path || name;
    const ft = document.createElement('span');
    ft.className = `ft ft-${fileType || 'other'}`;
    ft.textContent = badge || C.FILE_BADGE[fileType] || 'FILE';
    const label = document.createElement('span');
    label.className = 'file-card-name';
    label.textContent = name;
    card.append(ft, label);
    if (note) {
      const noteEl = document.createElement('span');
      noteEl.className = 'file-card-note';
      noteEl.textContent = note;
      card.appendChild(noteEl);
    }
    card.addEventListener('click', () => {
      log.debug('chatPanel: file card clicked', { hasPath: Boolean(path) });
      if (onFileCard) onFileCard(path || name);
    });
    return append(card);
  }

  // chat.py's add_widget_row — any inline card (type picker, error card…).
  function addWidget(node, { fullWidth = true } = {}) {
    log.debug('chatPanel.addWidget()', { fullWidth });
    node.classList.add(fullWidth ? 'row-full' : 'row-inline');
    return append(node);
  }

  // chat.py's start_ai / stream_ai / end_ai.
  function startAi() {
    log.debug('chatPanel.startAi()');
    stopTyping();
    streamBubble = addMessage('assistant', S.Chat.STREAM_PLACEHOLDER, { pending: true });
    return streamBubble;
  }

  function streamAi(text) {
    if (!streamBubble) return;
    streamBubble.textContent = text;
    scrollToBottom();
  }

  function endAi() {
    log.debug('chatPanel.endAi()');
    stopTyping();
    if (streamBubble) streamBubble.classList.remove('pending');
    streamBubble = null;
  }

  // Abandon the in-flight AI bubble (error path: main_window.py's
  // _on_chat_error clears it, then reports the error as a system line).
  function dropAi() {
    log.debug('chatPanel.dropAi()');
    stopTyping();
    if (streamBubble) streamBubble.remove();
    streamBubble = null;
  }

  function stopTyping() {
    log.debug('chatPanel.stopTyping()');
    if (typeTimer) {
      clearInterval(typeTimer);
      typeTimer = null;
    }
  }

  // Reveal `fullText` into the current stream bubble a few characters at a
  // time; resolves once fully shown.
  function typeOut(fullText) {
    log.debug('chatPanel.typeOut()', { length: fullText.length });
    if (!streamBubble) startAi();
    streamBubble.classList.remove('pending');
    stopTyping();
    return new Promise((resolve) => {
      let pos = 0;
      const tick = () => {
        pos = Math.min(fullText.length, pos + C.TYPE_OUT_CHARS_PER_TICK);
        streamAi(fullText.slice(0, pos));
        if (pos >= fullText.length) {
          stopTyping();
          resolve();
        }
      };
      typeTimer = setInterval(tick, C.TYPE_OUT_INTERVAL_MS);
      tick();
    });
  }

  // chat.py's set_chips.
  function setChips(labels) {
    log.debug('chatPanel.setChips()', { count: (labels || []).length });
    chipsRow.textContent = '';
    for (const label of labels || []) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.textContent = label;
      chip.addEventListener('click', () => {
        if (input.disabled) return;
        log.debug('chatPanel: chip clicked');
        sendText(label);
      });
      chipsRow.appendChild(chip);
    }
    chipsRow.classList.toggle('hidden', !(labels && labels.length));
  }

  function sendText(text) {
    log.debug('chatPanel.sendText()');
    if (onSend) onSend(text);
  }

  function setSending(sending) {
    log.debug('chatPanel.setSending()', { sending });
    input.disabled = sending;
    sendBtn.disabled = sending;
    attachBtn.disabled = sending;
    el.classList.toggle('busy', sending);
  }

  function clear() {
    log.debug('chatPanel.clear()');
    stopTyping();
    streamBubble = null;
    messages.textContent = '';
    input.value = '';
  }

  // SuggestionCard chip in Folder mode appends the file name to the input.
  function appendToInput(text) {
    input.value = `${input.value} ${text}`.trim();
    input.focus();
  }

  function submit() {
    const text = input.value.trim();
    if (!text || input.disabled) return;
    log.debug('chatPanel.submit()');
    input.value = '';
    sendText(text);
  }

  sendBtn.addEventListener('click', submit);
  attachBtn.addEventListener('click', () => {
    log.debug('chatPanel: attach clicked');
    if (onAttach) onAttach();
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') submit();
  });

  return {
    el,
    addMessage, addUser, addAi, addSystem, addFileCard, addWidget,
    startAi, streamAi, endAi, dropAi, typeOut,
    setChips, sendText, setSending, clear, appendToInput,
    focus: () => input.focus(),
  };
}
