const $ = id => document.getElementById(id);
const formEl = $('settings-form');
const form = $('settings');
const fields = ['geminiKey', 'groqKey', 'proxyUrl', 'proxyKey', 'thinking', 'cueStyle'];
let state;
let currentMethod;
let clearConfirmTimer = 0;

function status(message, kind = '') {
  $('message').textContent = message;
  $('message').className = kind;
}

function showMethod(method) {
  currentMethod = method;
  for (const name of Object.keys(MODEL_DEFAULTS)) $('g-' + name).hidden = name !== method;
  $('thinking-field').hidden = method === 'groq';
  $('model').value = state.models[method];
  $('models').replaceChildren();
}

function readForm() {
  return {
    method: currentMethod,
    models: { ...state.models, [currentMethod]: $('model').value.trim() },
    ...Object.fromEntries(fields.map(id => [id, $(id).value.trim()]))
  };
}

function isDirty() {
  if (!state) return false;
  const now = readForm();
  if (now.method !== state.method) return true;
  if (now.models[now.method] !== (state.models[now.method] || '')) return true;
  return fields.some(id => now[id] !== (state[id] || ''));
}

function syncDirty() {
  $('save-badge').hidden = !isDirty();
}

function validate(data) {
  provider(data);
  if (!data.models[data.method]) throw new Error('Enter a model or choose one from the provider list.');
}

function requestHost(data) {
  if (data.method !== 'proxy') return Promise.resolve(true);
  const { protocol, hostname } = new URL(proxyBase(data.proxyUrl));
  const origin = `${protocol}//${hostname}/*`;
  return chrome.permissions.request({ origins: [origin] });
}

async function run(button, work) {
  form.disabled = true;
  button.setAttribute('aria-busy', 'true');
  try {
    await work();
  } catch (e) {
    status(providerMessage(e), 'error');
  } finally {
    form.disabled = false;
    button.removeAttribute('aria-busy');
  }
}

async function refreshShortcut() {
  const keyEl = $('trigger-key');
  try {
    const commands = await chrome.commands?.getAll?.();
    const action = commands?.find(c => c.name === '_execute_action');
    if (action?.shortcut) {
      keyEl.textContent = action.shortcut;
      keyEl.classList.remove('kbd-warn');
    } else if (action) {
      keyEl.textContent = 'Not set';
      keyEl.classList.add('kbd-warn');
    }
  } catch { /* keep default label */ }
}

async function refreshHistory() {
  const { history = [] } = await chrome.storage.local.get('history');
  const count = history.length;
  $('history-count').textContent = count
    ? `${count} saved ${count === 1 ? 'cue' : 'cues'}`
    : 'No saved cues yet';
  $('export').disabled = count === 0;
  $('clear-history').hidden = count === 0;
  resetClearButton();
}

function resetClearButton() {
  clearTimeout(clearConfirmTimer);
  const btn = $('clear-history');
  btn.dataset.confirm = '';
  btn.textContent = 'Clear';
}

async function init() {
  state = makeSettings(await chrome.storage.local.get());
  for (const id of fields) $(id).value = state[id];
  form.querySelectorAll('[name=method]').forEach(radio => {
    radio.checked = radio.value === state.method;
    radio.addEventListener('change', () => {
      state.models[currentMethod] = $('model').value.trim();
      showMethod(radio.value);
      syncDirty();
      status('');
    });
  });
  formEl.addEventListener('input', syncDirty);
  formEl.addEventListener('change', syncDirty);
  document.querySelectorAll('.input-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = $(btn.dataset.toggle);
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.textContent = show ? 'Hide' : 'Show';
      btn.setAttribute('aria-pressed', String(show));
    });
  });
  showMethod(state.method);
  syncDirty();
  form.disabled = false;
  await Promise.all([refreshShortcut(), refreshHistory()]);
}

formEl.onsubmit = e => {
  e.preventDefault();
  run($('save'), async () => {
    const data = readForm();
    validate(data);
    if (!await requestHost(data)) throw new Error('Allow Cue to connect to your custom endpoint.');
    await chrome.storage.local.set(data);
    state = data;
    syncDirty();
    status('Settings saved.', 'success');
  });
};

$('test').onclick = () => run($('test'), async () => {
  const data = readForm();
  validate(data);
  const permission = requestHost(data);
  status('Testing model…');
  if (!await permission) throw new Error('Allow Cue to connect to your custom endpoint.');
  const started = performance.now();
  const response = await generate(data, 'What is 2 + 2? Return only a JSON object with the result as a quoted string in the answer field.');
  if (parseReply(response).answer.trim() !== '4') {
    throw new Error('The model responded, but its test answer was unexpected.');
  }
  const secs = ((performance.now() - started) / 1000).toFixed(1);
  status(
    isDirty() ? `Model verified in ${secs} s. Click Save settings to keep changes.` : `Model verified in ${secs} s.`,
    'success'
  );
});

$('load-models').onclick = () => run($('load-models'), async () => {
  const data = readForm();
  const permission = requestHost(data);
  status('Loading models…');
  if (!await permission) throw new Error('Allow Cue to connect to your custom endpoint.');
  const ids = await listModels(data);
  $('models').replaceChildren(...ids.map(id => new Option(id)));
  if (ids.length === 1 && !$('model').value) {
    $('model').value = ids[0];
    syncDirty();
  }
  status(ids.length ? `${ids.length} models available. Open the Model field to choose one.` : 'The provider returned no models.');
});

$('open-shortcuts').onclick = () => {
  chrome.tabs?.create?.({ url: 'chrome://extensions/shortcuts' }).catch?.(() => {
    status('Open chrome://extensions/shortcuts in your address bar to edit shortcuts.');
  });
};

$('export').onclick = async () => {
  const { history = [] } = await chrome.storage.local.get('history');
  if (!history.length) return status('No study history yet.');
  const clean = s => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim();
  const tsv = history.map(h => `${clean(h.q)}\t${clean(h.answer)}${h.why ? ' · ' + clean(h.why) : ''}`).join('\n');
  const url = URL.createObjectURL(new Blob([tsv], { type: 'text/tab-separated-values' }));
  Object.assign(document.createElement('a'), { href: url, download: 'cue-anki.tsv' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  status(`Exported ${history.length} Anki ${history.length === 1 ? 'card' : 'cards'}.`, 'success');
};

$('clear-history').onclick = async () => {
  const btn = $('clear-history');
  if (!btn.dataset.confirm) {
    btn.dataset.confirm = '1';
    btn.textContent = 'Confirm clear?';
    clearConfirmTimer = setTimeout(resetClearButton, 4000);
    return;
  }
  await chrome.storage.local.set({ history: [] });
  await refreshHistory();
  status('Study history cleared.');
};

window.addEventListener('focus', refreshShortcut);
init().catch(() => status('Unable to read Cue settings.', 'error'));
