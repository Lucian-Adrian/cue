const MODEL_DEFAULTS = {
  gemini: 'gemini-2.5-flash',
  groq: 'openai/gpt-oss-20b',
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

async function cfg() {
  const s = await chrome.storage.local.get();
  const models = { ...MODEL_DEFAULTS, ...(s.models || {}) };
  if (s.model && !s.models) models[s.method || DEFAULTS.method] = s.model;
  return { ...DEFAULTS, ...s, models };
}

chrome.runtime.onInstalled.addListener(d => {
  if (d.reason === 'install') chrome.runtime.openOptionsPage();
});

chrome.action.onClicked.addListener(async tab => {
  const c = await cfg();
  const unconfigured =
    (c.method === 'gemini' && !c.geminiKey) ||
    (c.method === 'groq' && !c.groqKey) ||
    (c.method === 'proxy' && !c.proxyUrl);
  if (unconfigured) return chrome.runtime.openOptionsPage();

  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
  } catch {
    chrome.action.setBadgeBackgroundColor({ color: '#e5484d', tabId: tab.id });
    chrome.action.setBadgeText({ text: '!', tabId: tab.id });
    setTimeout(() => chrome.action.setBadgeText({ text: '', tabId: tab.id }).catch(() => {}), 2200);
  }
});

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.type === 'ask') {
    ask(msg.prompt, msg.image, msg.meta, sender.tab?.url)
      .then(r => reply({ ok: true, ...r }), e => reply({ ok: false, error: formatError(e) }));
    return true;
  }
  if (msg.type === 'capture') {
    chrome.tabs.captureVisibleTab(sender.tab?.windowId, { format: 'jpeg', quality: 85 })
      .then(dataUrl => reply({ ok: true, dataUrl }), e => reply({ ok: false, error: String(e.message || e) }));
    return true;
  }
});

function formatError(e) {
  const m = String(e?.message || e || 'Unknown error');
  if (e?.name === 'TimeoutError' || /timed out/i.test(m)) return 'Timed out — try lower thinking or a faster model';
  return m;
}

function parseJsonReply(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('No JSON in model reply');
  const slice = text.slice(start, end + 1);
  try {
    return JSON.parse(slice);
  } catch {
    // Recover from unescaped LaTeX backslashes like \frac or \alpha
    const fixed = slice.replace(/\\(?!["\\/bfnrtu])/g, '\\\\');
    return JSON.parse(fixed);
  }
}

async function ask(prompt, image, meta, url) {
  const c = await cfg();
  const model = c.models[c.method] || MODEL_DEFAULTS[c.method];
  const call = (img, think) =>
    c.method === 'gemini'
      ? callGemini(c, model, prompt, img, think)
      : callOpenAI(c, model, prompt, img, think);

  let text;
  try {
    text = await call(image, c.thinking);
  } catch (err) {
    // Graceful fallback: retry without thinking on 400, or without image on text-only models
    if (err.status === 400 && c.thinking) {
      try {
        text = await call(image, '');
      } catch (err2) {
        if (image) text = await call(null, '');
        else throw err2;
      }
    } else if (image) {
      text = await call(null, c.thinking);
    } else {
      throw err;
    }
  }

  const parsed = parseJsonReply(text);
  saveHistory(meta?.q || '', parsed.answer || '', parsed.why || '', url || '').catch(() => {});
  return { ...parsed, cueStyle: c.cueStyle };
}

async function saveHistory(q, answer, why, url) {
  if (!answer) return;
  const { history = [] } = await chrome.storage.local.get('history');
  history.unshift({ q: q.slice(0, 240), answer: String(answer).slice(0, 240), why: String(why).slice(0, 240), url, t: Date.now() });
  await chrome.storage.local.set({ history: history.slice(0, 200) });
}

async function callGemini(c, model, prompt, image, thinking) {
  if (!c.geminiKey) throw new Error('Set a Gemini API key in options');
  const parts = [{ text: prompt }];
  if (image) {
    const m = image.match(/^data:([^;]+);base64,(.+)$/);
    if (m) parts.push({ inlineData: { mimeType: m[1], data: m[2] } });
  }
  const generationConfig = { responseMimeType: 'application/json', temperature: 0 };
  if (thinking) generationConfig.thinkingConfig = { thinkingLevel: thinking };

  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    signal: AbortSignal.timeout(25000),
    headers: { 'content-type': 'application/json', 'x-goog-api-key': c.geminiKey },
    body: JSON.stringify({ contents: [{ parts }], generationConfig })
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(d.error?.message || `Gemini ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return d.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
}

async function callOpenAI(c, model, prompt, image, thinking) {
  const isGroq = c.method === 'groq';
  if (isGroq && !c.groqKey) throw new Error('Set a Groq API key in options');
  if (!isGroq && !c.proxyUrl) throw new Error('Set a custom endpoint URL in options');

  const url = isGroq
    ? 'https://api.groq.com/openai/v1/chat/completions'
    : `${c.proxyUrl.replace(/\/$/, '')}/v1/chat/completions`;
  const key = isGroq ? c.groqKey : c.proxyKey;

  const content = image
    ? [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: image } }]
    : prompt;
  const body = { model, temperature: 0, messages: [{ role: 'user', content }] };
  if (!isGroq && thinking) body.reasoning_effort = thinking;

  const r = await fetch(url, {
    method: 'POST',
    signal: AbortSignal.timeout(25000),
    headers: { 'content-type': 'application/json', ...(key && { authorization: `Bearer ${key}` }) },
    body: JSON.stringify(body)
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(d.error?.message || `${isGroq ? 'Groq' : 'Endpoint'} ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return d.choices?.[0]?.message?.content || '';
}
