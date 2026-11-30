const MODEL_DEFAULTS = {
  groq: 'openai/gpt-oss-20b',
  gemini: 'gemini-2.5-flash',
  proxy: 'llama3.2'
};

const DEFAULTS = {
  method: 'groq',
  geminiKey: '',
  groqKey: '',
  proxyUrl: '',
  proxyKey: '',
  models: { ...MODEL_DEFAULTS },
  thinking: 'low',
  cueStyle: 'both'
};

const $ = id => document.getElementById(id);
const fields = ['geminiKey', 'groqKey', 'proxyUrl', 'proxyKey', 'thinking', 'cueStyle'];
let state = structuredClone(DEFAULTS);
let currentMethod = DEFAULTS.method;

const selectedMethod = () => document.querySelector('[name=method]:checked').value;

function setStatus(kind, text) {
  const s = $('status');
  s.className = 'status' + (kind ? ' ' + kind : '');
  const m = $('msg');
  m.className = kind || '';
  m.textContent = text;
}

function updateBanner() {
  const hasAny = Boolean($('groqKey').value.trim() || $('geminiKey').value.trim() || $('proxyUrl').value.trim());
  $('banner').classList.toggle('on', !hasAny);
}

function showMethod(m) {
  state.models[currentMethod] = $('model').value.trim() || MODEL_DEFAULTS[currentMethod];
  currentMethod = m;
  ['groq', 'gemini', 'proxy'].forEach(k => $('g-' + k).classList.toggle('on', k === m));
  $('model').value = state.models[m] || MODEL_DEFAULTS[m];
  $('models').replaceChildren();
}

async function ensureHostPermission(urlStr) {
  if (!urlStr) return true;
  try {
    const u = new URL(urlStr);
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return true;
    const origin = `${u.origin}/*`;
    const has = await chrome.permissions.contains({ origins: [origin] });
    if (has) return true;
    return await chrome.permissions.request({ origins: [origin] });
  } catch {
    return false;
  }
}

async function save(silent = false) {
  const m = selectedMethod();
  state.models[m] = $('model').value.trim() || MODEL_DEFAULTS[m];
  const data = {
    method: m,
    models: { ...state.models },
    ...Object.fromEntries(fields.map(f => [f, $(f).value.trim()]))
  };
  if (m === 'proxy' && data.proxyUrl && !silent) {
    const granted = await ensureHostPermission(data.proxyUrl);
    if (!granted) setStatus('err', 'Host permission denied for custom URL.');
  }
  await chrome.storage.local.set(data);
  updateBanner();
  if (!silent) {
    setStatus('', 'Saved.');
    setTimeout(() => { if ($('msg').textContent === 'Saved.') $('msg').textContent = ''; }, 1500);
  }
}

chrome.storage.local.get().then(s => {
  const models = { ...MODEL_DEFAULTS, ...(s.models || {}) };
  if (s.model && !s.models) models[s.method || DEFAULTS.method] = s.model;
  state = { ...DEFAULTS, ...s, models };
  currentMethod = state.method;
  fields.forEach(f => ($(f).value = state[f] ?? ''));
  const radio = document.querySelector(`[name=method][value=${state.method}]`) || document.querySelector('[name=method]');
  radio.checked = true;
  ['groq', 'gemini', 'proxy'].forEach(k => $('g-' + k).classList.toggle('on', k === state.method));
  $('model').value = state.models[state.method] || MODEL_DEFAULTS[state.method];
  updateBanner();
});

document.querySelectorAll('[name=method]').forEach(r => {
  r.onchange = () => { showMethod(selectedMethod()); save(true); };
});

[...fields, 'model'].forEach(id => {
  $(id).addEventListener('change', () => save(true));
});

$('save').onclick = () => save(false);

$('test').onclick = async () => {
  const btn = $('test');
  btn.disabled = true;
  setStatus('', 'Testing connection…');
  try {
    const m = selectedMethod();
    let res, ids = [];
    if (m === 'gemini') {
      const k = $('geminiKey').value.trim();
      if (!k) throw new Error('Paste a Gemini API key first.');
      res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', { headers: { 'x-goog-api-key': k } });
      if (!res.ok) throw new Error(`${res.status}: ${res.status === 401 || res.status === 403 ? 'key rejected' : 'request failed'}`);
      const d = await res.json();
      ids = (d.models || []).filter(x => x.supportedGenerationMethods?.includes('generateContent')).map(x => x.name.replace('models/', '')).sort();
    } else if (m === 'groq') {
      const k = $('groqKey').value.trim();
      if (!k) throw new Error('Paste a Groq API key first.');
      res = await fetch('https://api.groq.com/openai/v1/models', { headers: { authorization: `Bearer ${k}` } });
      if (!res.ok) throw new Error(`${res.status}: ${res.status === 401 ? 'key rejected' : 'request failed'}`);
      const d = await res.json();
      ids = (d.data || []).map(x => x.id).sort();
    } else {
      const base = $('proxyUrl').value.trim().replace(/\/$/, '');
      if (!base) throw new Error('Enter a base URL first.');
      const granted = await ensureHostPermission(base);
      if (!granted) throw new Error('Host permission was not granted.');
      const k = $('proxyKey').value.trim();
      res = await fetch(`${base}/v1/models`, { headers: k ? { authorization: `Bearer ${k}` } : {} });
      if (!res.ok) throw new Error(`${res.status}: ${res.status === 401 ? 'key rejected' : 'endpoint error'}`);
      const d = await res.json();
      ids = (d.data || []).map(x => x.id).sort();
    }
    $('models').replaceChildren(...ids.map(id => new Option(id)));
    if (ids.length && !ids.includes($('model').value.trim())) {
      const pick = m === 'groq'
        ? (ids.find(i => /gpt-oss-20b/i.test(i)) || ids[0])
        : (ids.find(i => /gemini-2\.5|hydrogen/i.test(i)) || ids[0]);
      $('model').value = pick;
    }
    await save(true);
    setStatus('ok', `Connected · ${ids.length} models`);
  } catch (e) {
    setStatus('err', e.message || 'Connection failed');
  } finally {
    btn.disabled = false;
  }
};

$('export').onclick = async () => {
  const { history = [] } = await chrome.storage.local.get('history');
  if (!history.length) return setStatus('', 'No study history yet.');
  const clean = s => String(s || '').replace(/[\t\r\n]+/g, ' ').trim();
  const tsv = history.map(h => `${clean(h.q)}\t${clean(h.answer)}${h.why ? ' — ' + clean(h.why) : ''}`).join('\n');
  const url = URL.createObjectURL(new Blob([tsv], { type: 'text/tab-separated-values' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'cue-anki.tsv' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setStatus('ok', `Exported ${history.length} cards to cue-anki.tsv`);
};
