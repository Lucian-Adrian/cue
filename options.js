const $ = id => document.getElementById(id);
const form = $('settings');
const fields = ['geminiKey', 'groqKey', 'proxyUrl', 'proxyKey', 'thinking', 'cueStyle'];
let state;
let currentMethod;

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
    status(e.name === 'TimeoutError' ? 'The provider took too long. Try again.' : e.message, 'error');
  } finally {
    form.disabled = false;
    button.removeAttribute('aria-busy');
  }
}

async function init() {
  state = makeSettings(await chrome.storage.local.get());
  for (const id of fields) $(id).value = state[id];
  form.querySelectorAll('[name=method]').forEach(radio => {
    radio.checked = radio.value === state.method;
    radio.addEventListener('change', () => {
      state.models[currentMethod] = $('model').value.trim();
      showMethod(radio.value);
      status('');
    });
  });
  showMethod(state.method);
  form.disabled = false;
}

$('save').onclick = () => run($('save'), async () => {
  const data = readForm();
  validate(data);
  if (!await requestHost(data)) throw new Error('Allow Cue to connect to your custom endpoint.');
  await chrome.storage.local.set(data);
  state = data;
  status('Settings saved.', 'success');
});

$('test').onclick = () => run($('test'), async () => {
  const data = readForm();
  validate(data);
  const permission = requestHost(data);
  status('Waiting for the model…');
  if (!await permission) throw new Error('Allow Cue to connect to your custom endpoint.');
  const started = performance.now();
  const response = await generate(data, 'What is 2 + 2? Return only a JSON object with the result as a quoted string in the answer field.');
  if (parseReply(response).answer.trim() !== '4') {
    throw new Error('The model responded, but its test answer was unexpected.');
  }
  status(`Model verified in ${((performance.now() - started) / 1000).toFixed(1)} s.`, 'success');
});

$('load-models').onclick = () => run($('load-models'), async () => {
  const data = readForm();
  const permission = requestHost(data);
  status('Loading models…');
  if (!await permission) throw new Error('Allow Cue to connect to your custom endpoint.');
  const ids = await listModels(data);
  $('models').replaceChildren(...ids.map(id => new Option(id)));
  if (ids.length === 1 && !$('model').value) $('model').value = ids[0];
  status(ids.length ? `${ids.length} models available. Open the Model field to choose one.` : 'The provider returned no models.');
});

$('export').onclick = async () => {
  const { history = [] } = await chrome.storage.local.get('history');
  if (!history.length) return status('No study history yet.');
  const clean = s => String(s ?? '').replace(/[\t\r\n]+/g, ' ').trim();
  const tsv = history.map(h => `${clean(h.q)}\t${clean(h.answer)}${h.why ? ' · ' + clean(h.why) : ''}`).join('\n');
  const url = URL.createObjectURL(new Blob([tsv], { type: 'text/tab-separated-values' }));
  Object.assign(document.createElement('a'), { href: url, download: 'cue-anki.tsv' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  status(`Exported ${history.length} Anki cards.`, 'success');
};

init().catch(() => status('Unable to read Cue settings.', 'error'));
