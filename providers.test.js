const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(require.resolve('./providers.js'), 'utf8');

function fixture(body, status = 200) {
  const requests = [];
  const context = vm.createContext({
    URL, AbortSignal,
    fetch: async (url, options) => {
      requests.push({ url, ...options, body: options.body && JSON.parse(options.body) });
      return { ok: status === 200, status, json: async () => body };
    }
  });
  vm.runInContext(source, context);
  return { context, requests, run: code => vm.runInContext(code, context) };
}

test('Gemini sends Hydrogen and low thinking, and skips thought parts', async () => {
  const { run, requests } = fixture({ candidates: [{ content: { parts: [
    { text: 'private thought', thought: true }, { text: '{"answer":"4"}' }
  ] } }] });
  const reply = await run(`generate(makeSettings({ method: 'gemini', geminiKey: 'test' }), 'Question')`);
  assert.match(requests[0].url, /gemini-4-hydrogen:generateContent$/);
  assert.deepEqual(requests[0].body.generationConfig.thinkingConfig, { thinkingLevel: 'low' });
  assert.equal(reply, '{"answer":"4"}');
});

test('Groq uses low reasoning and JSON output for the default text model', async () => {
  const { run, requests } = fixture({ choices: [{ message: { content: '{"answer":"4"}' } }] });
  await run(`generate(makeSettings({ groqKey: 'test' }), 'Question', 'data:image/jpeg;base64,eA==')`);
  assert.equal(requests[0].body.model, 'openai/gpt-oss-20b');
  assert.equal(requests[0].body.reasoning_effort, 'low');
  assert.equal(requests[0].body.messages[0].content, 'Question');
  assert.equal(requests[0].body.response_format.type, 'json_object');
});

test('Custom endpoints accept an existing /v1 and preserve the legacy model', async () => {
  const { run, requests } = fixture({ choices: [{ message: { content: '{"answer":"4"}' } }] });
  await run(`generate(makeSettings({
    method: 'proxy', model: 'custom-model', proxyUrl: 'https://example.test/api/v1/'
  }), 'Question')`);
  assert.equal(requests[0].url, 'https://example.test/api/v1/chat/completions');
  assert.equal(requests[0].body.model, 'custom-model');
  assert.equal(requests[0].body.reasoning_effort, 'low');
});

test('Unavailable models surface an error without a fallback request', async () => {
  const { run, requests } = fixture({}, 404);
  await assert.rejects(
    run(`generate(makeSettings({ groqKey: 'test', model: 'missing' }), 'Question')`),
    /could not find this model/
  );
  assert.equal(requests.length, 1);
});
