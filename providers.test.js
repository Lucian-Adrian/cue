const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(require.resolve('./providers.js'), 'utf8');

function fixture(handler) {
  const requests = [];
  const context = vm.createContext({
    URL, AbortSignal, setTimeout, clearTimeout,
    fetch: async (url, options) => {
      const req = { url, ...options, body: options.body && JSON.parse(options.body) };
      requests.push(req);
      return handler(req, requests.length);
    }
  });
  vm.runInContext(source, context);
  return { context, requests, run: code => vm.runInContext(code, context) };
}

function ok(body) {
  return { ok: true, status: 200, json: async () => body };
}

function fail(status) {
  return { ok: false, status, json: async () => ({}) };
}

test('Study cues accept JSON wrapped in model commentary', () => {
  const { run } = fixture(() => assert.fail('Parsing should not request a provider'));
  const text = 'Here is the cue:\n```json\n{"answer":"11","why":"Prime","ids":[2],"dropdowns":["404"],"answers":[{"q":1,"answer":"Na","why":"Sodium"}]}\n```';
  const reply = run(`parseReply(${JSON.stringify(text)})`);
  assert.deepEqual(JSON.parse(JSON.stringify(reply)), {
    answer: '11', why: 'Prime', ids: [2], dropdowns: ['404'],
    answers: [{ q: 1, answer: 'Na', why: 'Sodium' }]
  });
});

test('Study cues discard invalid optional fields and answer entries', () => {
  const { run } = fixture(() => assert.fail('Parsing should not request a provider'));
  const text = JSON.stringify({
    answer: '11', why: null, ids: [2, '3', 1.5, null],
    dropdowns: ['404', 404, null],
    answers: [null, { q: '1', answer: 'Na' }, { q: 2, answer: 17 }, { q: 3, answer: 'Na', why: false }]
  });
  const reply = run(`parseReply(${JSON.stringify(text)})`);
  assert.deepEqual(JSON.parse(JSON.stringify(reply)), {
    answer: '11', why: '', ids: [2], dropdowns: ['404', '', ''],
    answers: [{ q: 3, answer: 'Na', why: '' }]
  });
});

test('Study cues reject missing JSON, malformed JSON, and non-string answers', () => {
  const { run } = fixture(() => assert.fail('Parsing should not request a provider'));
  for (const text of ['No cue available', '{', '{"answer":}', '{}', '{"answer":17}', '{"answer":null}']) {
    assert.throws(() => run(`parseReply(${JSON.stringify(text)})`), undefined, text);
  }
});

test('Gemini sends Hydrogen and low thinking, and skips thought parts', async () => {
  const { run, requests } = fixture(() => ok({ candidates: [{ content: { parts: [
    { text: 'private thought', thought: true }, { text: '{"answer":"4"}' }
  ] } }] }));
  const reply = await run(`generate(makeSettings({ method: 'gemini', geminiKey: 'test' }), 'Question', null, { retryDelays: [0, 0] })`);
  assert.match(requests[0].url, /gemini-4-hydrogen:generateContent$/);
  assert.deepEqual(requests[0].body.generationConfig.thinkingConfig, { thinkingLevel: 'low' });
  assert.equal(reply, '{"answer":"4"}');
});

test('Gemini 2.5 uses thinkingBudget instead of thinkingLevel', async () => {
  const { run, requests } = fixture(() => ok({ candidates: [{ content: { parts: [{ text: '{"answer":"4"}' }] } }] }));
  await run(`generate(makeSettings({ method: 'gemini', geminiKey: 'test', models: { gemini: 'gemini-2.5-flash' } }), 'Question', null, { retryDelays: [0, 0] })`);
  assert.match(requests[0].url, /gemini-2\.5-flash:generateContent$/);
  assert.deepEqual(requests[0].body.generationConfig.thinkingConfig, { thinkingBudget: 1024 });
});

test('Gemini model discovery keeps only generative models and removes the models prefix', async () => {
  const { run, requests } = fixture(() => ok({ models: [
    { name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/text-embedding-004', supportedGenerationMethods: ['embedContent'] },
    { name: 'models/gemini-2.0-flash', supportedGenerationMethods: ['generateContent'] }
  ] }));
  const ids = await run(`listModels(makeSettings({ method: 'gemini', geminiKey: 'test' }))`);
  assert.equal(requests[0].url, 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000');
  assert.deepEqual(Array.from(ids), ['gemini-2.0-flash', 'gemini-2.5-flash']);
});

test('Gemini retries a timed-out completion with the same model', async () => {
  const { run, requests } = fixture((_, n) => {
    if (n === 1) throw new DOMException('Timed out', 'TimeoutError');
    return ok({ candidates: [{ content: { parts: [{ text: '{"answer":"4"}' }] } }] });
  });
  const reply = await run(`generate(makeSettings({ method: 'gemini', geminiKey: 'test' }), 'Question', null, { retryDelays: [0, 0] })`);
  assert.equal(reply, '{"answer":"4"}');
  assert.equal(requests.length, 2);
  assert.equal(requests[0].url, requests[1].url);
});

test('Temporary provider failure retries up to 3 attempts when fallback is off', async () => {
  const { run, requests } = fixture(() => fail(503));
  await assert.rejects(
    run(`generate(makeSettings({ groqKey: 'test' }), 'Question', null, { retryDelays: [0, 0] })`),
    /temporarily unavailable/
  );
  assert.equal(requests.length, 3);
});

test('Gemini live fallback rescues persistent 503 using gemini-2.5-flash on the same provider', async () => {
  const { run, requests } = fixture(req => {
    if (req.url.includes('gemini-4-hydrogen')) return fail(503);
    return ok({ candidates: [{ content: { parts: [{ text: '{"answer":"4"}' }] } }] });
  });
  const reply = await run(`generate(makeSettings({ method: 'gemini', geminiKey: 'test' }), 'Question', null, { fallback: true, retryDelays: [0, 0] })`);
  assert.equal(reply, '{"answer":"4"}');
  assert.equal(requests.length, 3);
  assert.match(requests[0].url, /gemini-4-hydrogen:generateContent$/);
  assert.match(requests[1].url, /gemini-4-hydrogen:generateContent$/);
  assert.match(requests[2].url, /gemini-2\.5-flash:generateContent$/);
  assert.deepEqual(requests[2].body.generationConfig.thinkingConfig, { thinkingBudget: 1024 });
});

test('Unavailable models (404) surface an error without a fallback request', async () => {
  const { run, requests } = fixture(() => fail(404));
  await assert.rejects(
    run(`generate(makeSettings({ method: 'gemini', geminiKey: 'test', model: 'missing' }), 'Question', null, { fallback: true, retryDelays: [0, 0] })`),
    /could not find this model/
  );
  assert.equal(requests.length, 1);
});

test('Gemini authentication and access errors skip retries and fallback', async () => {
  for (const [status, message] of [
    [401, /rejected the API key/],
    [403, /denied access/]
  ]) {
    const { run, requests } = fixture(() => fail(status));
    await assert.rejects(
      run(`generate(makeSettings({ method: 'gemini', geminiKey: 'test' }), 'Question', null, { fallback: true, retryDelays: [0, 0] })`),
      message
    );
    assert.equal(requests.length, 1, `HTTP ${status} should make only one request`);
  }
});

test('Groq uses low reasoning and JSON output for the default text model', async () => {
  const { run, requests } = fixture(() => ok({ choices: [{ message: { content: '{"answer":"4"}' } }] }));
  await run(`generate(makeSettings({ groqKey: 'test' }), 'Question', 'data:image/jpeg;base64,eA==', { retryDelays: [0, 0] })`);
  assert.equal(requests[0].body.model, 'openai/gpt-oss-20b');
  assert.equal(requests[0].body.reasoning_effort, 'low');
  assert.equal(requests[0].body.messages[0].content, 'Question');
  assert.equal(requests[0].body.response_format.type, 'json_object');
});

test('Groq text-only models omit image content', async () => {
  const { run, requests } = fixture(() => ok({ choices: [{ message: { content: '{"answer":"4"}' } }] }));
  await run(`generate(makeSettings({
    groqKey: 'test', models: { groq: 'openai/gpt-oss-20b' }
  }), 'Question', 'data:image/jpeg;base64,eA==', { retryDelays: [0, 0] })`);
  assert.equal(requests[0].body.messages[0].content, 'Question');
});

test('Custom endpoints accept an existing /v1 and preserve the legacy model', async () => {
  const { run, requests } = fixture(() => ok({ choices: [{ message: { content: '{"answer":"4"}' } }] }));
  await run(`generate(makeSettings({
    method: 'proxy', model: 'custom-model', proxyUrl: 'https://example.test/api/v1/'
  }), 'Question', null, { retryDelays: [0, 0] })`);
  assert.equal(requests[0].url, 'https://example.test/api/v1/chat/completions');
  assert.equal(requests[0].body.model, 'custom-model');
  assert.equal(requests[0].body.reasoning_effort, 'low');
});
