const suggestions = [
  ['Find graduate programs', 'Find thesis master’s programs for antenna design and electromagnetics'],
  ['Compare funding', 'Show master’s programs with tuition and funding links'],
  ['Draft a supervisor email', 'Draft a short email to a professor working on federated learning'],
  ['Check study updates', 'Show recent study permit updates']
];

export function mountAssistant(icon) {
  const dialog = document.querySelector('#study-assistant');
  const launcher = document.querySelector('#assistant-launcher');
  dialog.innerHTML = `<div class="assistant-frame">
    <header class="assistant-header">
      <span class="assistant-logo">${icon('spark')}</span>
      <div class="assistant-title"><h2 id="assistant-title">Study Assistant</h2><p id="assistant-mode">Canada-CAD directory</p></div>
      <button class="assistant-header-button" type="button" id="assistant-reset">New chat</button>
      <button class="assistant-header-button" type="button" id="assistant-close" aria-label="Close Study Assistant">✕</button>
    </header>
    <div class="assistant-scroll">
      <div class="assistant-intro">
        <h3>What are you looking for?</h3>
        <p>Explore Canadian graduate programs, research groups, funding, and official updates.</p>
        <div class="assistant-prompts">${suggestions.map(([label], index) =>
          `<button class="secondary" type="button" data-suggestion="${index}">${label}</button>`).join('')}</div>
      </div>
      <div class="assistant-log" role="log" aria-label="Study Assistant conversation"></div>
      <div class="assistant-pending" role="status" hidden><span aria-hidden="true"></span> Searching Canada-CAD sources…</div>
    </div>
    <div class="assistant-entry">
      <div id="assistant-context" class="assistant-context" hidden><span></span><button type="button" class="text-button">Clear location</button></div>
      <form id="assistant-form">
        <label for="assistant-input" class="sr-only">Ask about studying in Canada</label>
        <textarea id="assistant-input" rows="2" required maxlength="800" placeholder="Ask about a program, university, or research fit…"></textarea>
        <button class="primary" type="submit">Send</button>
      </form>
      <p class="assistant-privacy">Keep personal documents and sensitive details out of chat.</p>
    </div>
  </div>`;

  const form = dialog.querySelector('form');
  const input = form.querySelector('textarea');
  const send = form.querySelector('button');
  const log = dialog.querySelector('.assistant-log');
  const intro = dialog.querySelector('.assistant-intro');
  const pending = dialog.querySelector('.assistant-pending');
  const scroll = dialog.querySelector('.assistant-scroll');
  const context = dialog.querySelector('#assistant-context');
  let province = '';
  let previous = '';
  let current;
  let opener;

  function setMode(mode) {
    dialog.querySelector('#assistant-mode').textContent = mode === 'ai' ? 'AI with Canada-CAD sources' : 'Canada-CAD directory search';
  }

  function setContext(region) {
    province = region?.code || '';
    context.hidden = !province;
    context.querySelector('span').textContent = region?.name || '';
  }

  function open(event, region) {
    opener = event?.target.closest('button') || launcher;
    if (region) setContext(region);
    if (!dialog.open) dialog.showModal();
    launcher.setAttribute('aria-expanded', 'true');
  }

  function appendMessage(role, answer, sources = []) {
    const row = document.createElement('article');
    row.className = 'assistant-message assistant-' + role;
    const label = document.createElement('strong');
    label.textContent = role === 'user' ? 'You' : 'Study Assistant';
    const text = document.createElement('p');
    text.textContent = answer;
    row.append(label, text);
    if (sources.length) {
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = 'Sources and next steps (' + sources.length + ')';
      details.append(summary);
      details.open = true;
      const list = document.createElement('ul');
      for (const source of sources) {
        if (!/^https?:\/\//i.test(source.url) && !source.url.startsWith('#universities')) continue;
        const item = document.createElement('li');
        const link = document.createElement('a');
        link.href = source.url;
        link.textContent = source.title;
        if (source.url.startsWith('#')) link.addEventListener('click', () => dialog.close());
        else {
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
        }
        item.append(link);
        if (source.detail) {
          const detail = document.createElement('p');
          detail.textContent = source.detail;
          item.append(detail);
        }
        list.append(item);
      }
      details.append(list);
      row.append(details);
    }
    log.append(row);
    return row;
  }

  async function submit(message) {
    if (!message || current) return;
    const controller = new AbortController();
    current = controller;
    input.value = '';
    intro.hidden = true;
    appendMessage('user', message);
    pending.hidden = false;
    send.disabled = true;
    scroll.scrollTop = scroll.scrollHeight;
    let latest;
    try {
      const response = await fetch('/api/assistant', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, previous, province }), signal: controller.signal
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'The assistant is unavailable. Try again.');
      if (current !== controller) return;
      setMode(result.mode);
      latest = appendMessage('reply', result.answer, result.sources);
      previous = message;
    } catch (error) {
      if (current !== controller) return;
      latest = appendMessage('reply', error.message);
      input.value = message;
    } finally {
      if (current === controller) {
        current = null;
        pending.hidden = true;
        send.disabled = false;
        if (dialog.open && latest) scroll.scrollTop = latest.offsetTop - scroll.offsetTop;
      }
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const message = input.value.trim();
    if (message) submit(message);
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  intro.addEventListener('click', event => {
    const button = event.target.closest('[data-suggestion]');
    if (button) {
      form.querySelector('textarea').focus({ preventScroll: true });
      submit(suggestions[Number(button.dataset.suggestion)][1]);
    }
  });
  context.querySelector('button').addEventListener('click', () => { setContext(); input.focus(); });
  dialog.querySelector('#assistant-reset').addEventListener('click', () => {
    current?.abort();
    current = null;
    previous = '';
    log.replaceChildren();
    intro.hidden = false;
    pending.hidden = true;
    send.disabled = false;
    input.value = '';
    scroll.scrollTop = 0;
    input.focus();
  });
  dialog.querySelector('#assistant-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    launcher.setAttribute('aria-expanded', 'false');
    (opener?.isConnected ? opener : launcher).focus({ preventScroll: true });
  });
  launcher.addEventListener('click', open);
  document.addEventListener('click', event => {
    const button = event.target.closest('button[data-assistant-region]');
    if (button) open(event, { code: button.dataset.assistantRegion, name: button.dataset.assistantRegionName });
  });
  return { setMode };
}
