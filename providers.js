const MODEL_DEFAULTS = {
  groq: 'openai/gpt-oss-20b',
  gemini: 'gemini-4-hydrogen',
  proxy: ''
};

const GEMINI_FALLBACK_MODEL = 'gemini-2.5-flash';

function makeSettings(saved = {}) {
  const method = Object.hasOwn(MODEL_DEFAULTS, saved.method) ? saved.method : 'groq';
  const models = { ...MODEL_DEFAULTS, ...saved.models };
  if (saved.model && !saved.models) models[method] = saved.model;
  return {
    groqKey: '', geminiKey: '', proxyUrl: '', proxyKey: '',
    thinking: 'low', cueStyle: 'dot', ...saved, method, models
  };
}

function proxyBase(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Enter a full custom endpoint URL.');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('Use an HTTP or HTTPS base URL without credentials, queries, or fragments.');
  }
  return url.href.replace(/\/+$/, '').replace(/\/v1$/, '');
}

function provider(c) {
  if (c.method === 'gemini') {
    if (!c.geminiKey) throw new Error('Enter your Gemini API key.');
    return {
      base: 'https://generativelanguage.googleapis.com/v1beta',
      headers: { 'x-goog-api-key': c.geminiKey }
    };
  }
  if (c.method === 'groq') {
    if (!c.groqKey) throw new Error('Enter your Groq API key.');
    return {
      base: 'https://api.groq.com/openai/v1',
      headers: { authorization: 'Bearer ' + c.groqKey }
    };
  }
  return {
    base: proxyBase(c.proxyUrl) + '/v1',
    headers: c.proxyKey ? { authorization: 'Bearer ' + c.proxyKey } : {}
  };
}

const transientStatus = new Set([408, 429, 500, 502, 503, 504]);
const overloadStatus = new Set([429, 500, 502, 503, 504]);
const timeoutErrors = new Set(['TimeoutError', 'AbortError']);

function isTransient(error) {
  return timeoutErrors.has(error.name) || error.name === 'TypeError' || transientStatus.has(error.status);
}

function isOverload(error) {
  return timeoutErrors.has(error.name) || overloadStatus.has(error.status);
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function providerMessage(error) {
  if (timeoutErrors.has(error.name)) return 'No response from the provider. Try again or pick another model in Cue settings.';
  if (error.name === 'TypeError') return 'Cue couldn’t reach the provider. Check your connection or switch providers in Cue settings.';
  return error.message;
}

async function requestProviderJSON(url, headers, body, timeout) {
  const r = await fetch(url, {
    method: body ? 'POST' : 'GET',
    signal: AbortSignal.timeout(timeout),
    redirect: 'error',
    headers: body ? { ...headers, 'content-type': 'application/json' } : headers,
    body: body ? JSON.stringify(body) : undefined
  });
  if (r.ok) return r.json();
  const messages = {
    401: 'The provider rejected the API key.',
    403: 'The provider denied access. Check your key and model access.',
    404: 'The provider could not find this model or endpoint.',
    429: 'The provider rate limit was reached. Try again in a moment.'
  };
  const message = transientStatus.has(r.status)
    ? (messages[r.status] || 'The provider is temporarily unavailable. Try another model or provider in Cue settings.')
    : messages[r.status] || `The provider returned HTTP ${r.status}.`;
  throw Object.assign(new Error(message), { status: r.status });
}

async function providerJSON(url, headers, body, options = {}) {
  if (!body) return requestProviderJSON(url, headers, body, 24000);

  const delays = options.retryDelays || [650, 1400];
  const maxAttempts = options.maxAttempts || 3;
  const deadline = Date.now() + (options.budgetMs || 25000);

  let lastError;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining < 2500) break;
    try {
      return await requestProviderJSON(url, headers, body, Math.min(10000, remaining));
    } catch (error) {
      lastError = error;
      if (!isTransient(error) || attempt === maxAttempts - 1) throw error;
      const wait = delays[attempt] ?? 1000;
      if (wait > 0 && deadline - Date.now() > wait + 2500) await sleep(wait);
    }
  }
  throw lastError;
}

function geminiThinkingConfig(model, thinking) {
  if (!thinking) return null;
  const clean = model.replace(/^models\//, '');
  if (/^gemini-2\.5/.test(clean)) {
    const budgets = { low: 1024, medium: 4096, high: 8192 };
    return budgets[thinking] ? { thinkingBudget: budgets[thinking] } : null;
  }
  if (/^gemini-(?:[3-9]|\d{2,})/.test(clean)) {
    return { thinkingLevel: thinking };
  }
  return null;
}

async function listModels(c) {
  const { base, headers } = provider(c);
  const gemini = c.method === 'gemini';
  const d = await providerJSON(base + '/models' + (gemini ? '?pageSize=1000' : ''), headers);
  const ids = gemini
    ? (d.models || []).filter(m => m.supportedGenerationMethods?.includes('generateContent')).map(m => m.name.replace(/^models\//, ''))
    : (d.data || []).map(m => m.id);
  return ids.filter(id => typeof id === 'string').sort();
}

function supportsImage(c) {
  return c.method !== 'groq' || !/^(?:openai\/gpt-oss-|qwen\/qwen3\.8-)/.test(c.models.groq);
}

async function callGemini(base, headers, model, parts, thinking, reqOpts) {
  const clean = model.replace(/^models\//, '');
  const generationConfig = { responseMimeType: 'application/json' };
  const tc = geminiThinkingConfig(clean, thinking);
  if (tc) generationConfig.thinkingConfig = tc;
  const d = await providerJSON(
    `${base}/models/${encodeURIComponent(clean)}:generateContent`,
    headers, { contents: [{ parts }], generationConfig }, reqOpts
  );
  return d.candidates?.[0]?.content?.parts?.filter(p => !p.thought).map(p => p.text || '').join('') || '';
}

async function generate(c, prompt, image, options = {}) {
  const { base, headers } = provider(c);
  const model = c.models[c.method]?.trim();
  if (!model) throw new Error('Choose a model in Cue settings.');
  if (c.method === 'gemini') {
    const parts = [{ text: prompt }];
    const match = image?.match(/^data:(image\/[^;]+);base64,(.+)$/);
    if (match) parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
    const clean = model.replace(/^models\//, '');
    const canFallback = options.fallback && clean !== GEMINI_FALLBACK_MODEL;
    try {
      return await callGemini(base, headers, clean, parts, c.thinking, {
        maxAttempts: canFallback ? 2 : 3,
        retryDelays: options.retryDelays,
        budgetMs: canFallback ? 16000 : 25000
      });
    } catch (error) {
      if (!canFallback || !isOverload(error)) throw error;
      return callGemini(base, headers, GEMINI_FALLBACK_MODEL, parts, c.thinking, {
        maxAttempts: 2,
        retryDelays: options.retryDelays,
        budgetMs: 12000
      });
    }
  }
  const content = image && supportsImage(c)
    ? [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: image } }]
    : prompt;
  const body = { model, messages: [{ role: 'user', content }] };
  if (c.method === 'proxy' && c.thinking) body.reasoning_effort = c.thinking;
  if (c.method === 'groq' && /^openai\/gpt-oss-/.test(model)) {
    body.reasoning_effort = 'low';
    body.response_format = { type: 'json_object' };
  }
  const d = await providerJSON(base + '/chat/completions', headers, body, {
    retryDelays: options.retryDelays
  });
  return d.choices?.[0]?.message?.content || '';
}

function parseReply(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('The model did not return a study cue.');
  const reply = JSON.parse(text.slice(start, end + 1));
  if (typeof reply.answer !== 'string') throw new Error('The model returned an invalid study cue.');
  return {
    answer: reply.answer,
    why: typeof reply.why === 'string' ? reply.why : '',
    ids: Array.isArray(reply.ids) ? reply.ids.filter(Number.isInteger) : [],
    dropdowns: Array.isArray(reply.dropdowns) ? reply.dropdowns.map(v => typeof v === 'string' ? v : '') : [],
    answers: Array.isArray(reply.answers) ? reply.answers
      .filter(a => Number.isInteger(a?.q) && typeof a.answer === 'string')
      .map(a => ({ q: a.q, answer: a.answer, why: typeof a.why === 'string' ? a.why : '' })) : []
  };
}
