const MODEL_DEFAULTS = {
  groq: 'openai/gpt-oss-20b',
  gemini: 'gemini-4-hydrogen',
  proxy: ''
};

function makeSettings(saved = {}) {
  const method = Object.hasOwn(MODEL_DEFAULTS, saved.method) ? saved.method : 'groq';
  const models = { ...MODEL_DEFAULTS, ...saved.models };
  if (saved.model && !saved.models) models[method] = saved.model;
  return {
    groqKey: '', geminiKey: '', proxyUrl: '', proxyKey: '',
    thinking: 'low', cueStyle: 'both', ...saved, method, models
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

const transientStatus = new Set([408, 500, 502, 503, 504]);
const timeoutErrors = new Set(['TimeoutError', 'AbortError']);

function providerMessage(error) {
  if (timeoutErrors.has(error.name)) return 'No response from the provider. Try another model or provider in Cue settings.';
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
    ? 'The provider is temporarily unavailable. Try another model or provider in Cue settings.'
    : messages[r.status] || `The provider returned HTTP ${r.status}.`;
  throw Object.assign(new Error(message), { status: r.status });
}

async function providerJSON(url, headers, body) {
  if (!body) return requestProviderJSON(url, headers, body, 24000);

  // Keep both attempts within Chrome's service worker fetch deadline.
  try {
    return await requestProviderJSON(url, headers, body, 13000);
  } catch (error) {
    if (!timeoutErrors.has(error.name) && error.name !== 'TypeError' && !transientStatus.has(error.status)) throw error;
    return requestProviderJSON(url, headers, body, 13000);
  }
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

async function generate(c, prompt, image) {
  const { base, headers } = provider(c);
  const model = c.models[c.method]?.trim();
  if (!model) throw new Error('Choose a model in Cue settings.');
  if (c.method === 'gemini') {
    const parts = [{ text: prompt }];
    const match = image?.match(/^data:(image\/[^;]+);base64,(.+)$/);
    if (match) parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
    const generationConfig = { responseMimeType: 'application/json' };
    if (c.thinking) generationConfig.thinkingConfig = { thinkingLevel: c.thinking };
    const d = await providerJSON(
      `${base}/models/${encodeURIComponent(model.replace(/^models\//, ''))}:generateContent`,
      headers, { contents: [{ parts }], generationConfig }
    );
    return d.candidates?.[0]?.content?.parts?.filter(p => !p.thought).map(p => p.text || '').join('') || '';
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
  const d = await providerJSON(base + '/chat/completions', headers, body);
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
