function createChatPanel({ onSend }) {
  const S = window.DOCAI_STRINGS;
  const log = window.docaiLog;
  log.debug('createChatPanel()');

  const el = document.createElement('div');
  el.className = 'chat-panel';

  const messages = document.createElement('div');
  messages.className = 'messages';

  const inputRow = document.createElement('div');
  inputRow.className = 'input-row';
  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = S.Common.INPUT_PLACEHOLDER;
  const sendBtn = document.createElement('button');
  sendBtn.textContent = S.Common.SEND_GLYPH;
  inputRow.append(input, sendBtn);

  el.append(messages, inputRow);

  function addMessage(role, text, { pending = false, error = false } = {}) {
    log.debug('chatPanel.addMessage()', { role, pending, error });
    const msg = document.createElement('div');
    msg.className = `msg ${role}${pending ? ' pending' : ''}${error ? ' error' : ''}`;
    msg.textContent = text;
    messages.appendChild(msg);
    messages.scrollTop = messages.scrollHeight;
    return msg;
  }

  function setSending(sending) {
    log.debug('chatPanel.setSending()', { sending });
    input.disabled = sending;
    sendBtn.disabled = sending;
  }

  function submit() {
    const text = input.value.trim();
    if (!text) return;
    log.debug('chatPanel.submit()');
    input.value = '';
    onSend(text);
  }

  sendBtn.addEventListener('click', submit);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') submit();
  });

  return { el, addMessage, setSending, focus: () => input.focus() };
}
