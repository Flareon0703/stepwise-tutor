'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ProviderError,
  buildRequest,
  callModel,
  cleanBaseUrl,
  extractText,
  validateBaseUrl,
} = require('../electron/providers.cjs');

const IMAGE = {
  dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
};
const BASE = {
  system: 'SYSTEM RULES',
  userText: 'Solve 2x = 6',
  image: null,
  jsonMode: true,
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('base URL normalisation handles trailing slashes and pasted endpoints', () => {
  assert.equal(cleanBaseUrl('openai', 'https://api.openai.com/v1/'), 'https://api.openai.com/v1');
  assert.equal(cleanBaseUrl('openai', 'https://api.openai.com/v1/chat/completions'), 'https://api.openai.com/v1');
  assert.equal(cleanBaseUrl('anthropic', 'https://api.anthropic.com/v1/messages/'), 'https://api.anthropic.com/v1');
  assert.equal(cleanBaseUrl('gemini', 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent'), 'https://generativelanguage.googleapis.com/v1beta');
  assert.throws(() => validateBaseUrl('ftp://example.com'), /http/);
  assert.throws(() => validateBaseUrl('not a url'), /valid API base URL/);
  assert.throws(() => validateBaseUrl('https://user:pass@example.com/v1'), /username and password/);
});

test('OpenAI-compatible requests include auth, text and image parts', () => {
  const textRequest = buildRequest({
    ...BASE,
    presetId: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-test',
    apiKey: 'sk-test',
  });
  assert.equal(textRequest.url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(textRequest.headers.Authorization, 'Bearer sk-test');
  assert.equal(textRequest.body.model, 'gpt-test');
  assert.deepEqual(textRequest.body.messages[0], { role: 'system', content: 'SYSTEM RULES' });
  assert.equal(textRequest.body.messages[1].content, 'Solve 2x = 6');
  assert.equal('temperature' in textRequest.body, false);
  assert.equal('max_tokens' in textRequest.body, false);

  const imageRequest = buildRequest({
    ...BASE,
    presetId: 'openrouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'google/gemini-2.5-flash',
    apiKey: 'sk-or-test',
    image: IMAGE,
  });
  const content = imageRequest.body.messages[1].content;
  assert.equal(Array.isArray(content), true);
  assert.equal(content[0].type, 'text');
  assert.equal(content[1].type, 'image_url');
  assert.match(content[1].image_url.url, /^data:image\/png;base64,/);
});

test('required keys are enforced and optional keys may be omitted', () => {
  assert.throws(
    () => buildRequest({ ...BASE, presetId: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-test', apiKey: '' }),
    /Enter an API key/,
  );
  const custom = buildRequest({
    ...BASE,
    presetId: 'custom',
    baseUrl: 'http://localhost:9999/v1',
    model: 'local-vl',
    apiKey: '',
  });
  assert.equal('Authorization' in custom.headers, false);
  assert.equal(custom.url, 'http://localhost:9999/v1/chat/completions');
  assert.throws(
    () => buildRequest({ ...BASE, presetId: 'custom', baseUrl: '', model: 'local-vl', apiKey: '' }),
    /Enter an API base URL/,
  );
  assert.throws(
    () => buildRequest({ ...BASE, presetId: 'custom', baseUrl: 'http://localhost:9999/v1', model: '', apiKey: '' }),
    /Enter a model name/,
  );
});

test('Anthropic requests use the Messages API shape', () => {
  const request = buildRequest({
    ...BASE,
    presetId: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    model: 'claude-test',
    apiKey: 'sk-ant-test',
    image: IMAGE,
  });
  assert.equal(request.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(request.headers['x-api-key'], 'sk-ant-test');
  assert.equal(request.headers['anthropic-version'], '2023-06-01');
  assert.equal(request.body.system, 'SYSTEM RULES');
  assert.equal(request.body.max_tokens, 16000);
  assert.equal(request.body.messages[0].content[0].type, 'image');
  assert.equal(request.body.messages[0].content[0].source.type, 'base64');
  assert.equal(request.body.messages[0].content[0].source.media_type, 'image/png');
  assert.equal(request.body.messages[0].content[1].type, 'text');
  assert.match(request.body.messages[0].content[0].source.data, /^iVBOR/);
});

test('Gemini requests use generateContent with inline image data', () => {
  const request = buildRequest({
    ...BASE,
    presetId: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: 'gemini-test',
    apiKey: 'AIza-test',
    image: IMAGE,
  });
  assert.equal(request.url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent');
  assert.equal(request.headers['x-goog-api-key'], 'AIza-test');
  assert.equal(request.body.system_instruction.parts[0].text, 'SYSTEM RULES');
  assert.equal(request.body.contents[0].parts[0].text, 'Solve 2x = 6');
  assert.equal(request.body.contents[0].parts[1].inline_data.mime_type, 'image/png');
  assert.equal(request.body.generationConfig.responseMimeType, 'application/json');

  const testRequest = buildRequest({
    ...BASE,
    presetId: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: 'gemini-test',
    apiKey: 'AIza-test',
    jsonMode: false,
  });
  assert.equal('responseMimeType' in testRequest.body.generationConfig, false);
});

test('extractText reads each provider response and ignores thinking blocks', () => {
  assert.equal(extractText('openai', { choices: [{ message: { content: 'hello' } }] }), 'hello');
  assert.equal(
    extractText('openai', { choices: [{ message: { content: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }] } }] }),
    'ab',
  );
  assert.throws(
    () => extractText('openai', { choices: [{ message: { content: null, refusal: 'No.' } }] }),
    ProviderError,
  );
  assert.equal(
    extractText('anthropic', {
      content: [
        { type: 'thinking', thinking: 'hidden' },
        { type: 'text', text: 'part one' },
        { type: 'text', text: 'part two' },
      ],
    }),
    'part one\npart two',
  );
  assert.equal(
    extractText('gemini', {
      candidates: [{ content: { parts: [{ thought: true, text: 'hidden' }, { text: '{"status":"ok"}' }] } }],
    }),
    '{"status":"ok"}',
  );
  assert.equal(extractText('gemini', {}), '');
});

test('callModel returns model text on success', async () => {
  let captured;
  const fetchImpl = async (url, init) => {
    captured = { url, init };
    return jsonResponse({ choices: [{ message: { content: '{"status":"ok"}' } }] });
  };
  const text = await callModel(
    { ...BASE, presetId: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-test', apiKey: 'sk-test' },
    { fetchImpl },
  );
  assert.equal(text, '{"status":"ok"}');
  assert.equal(captured.url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(captured.init.method, 'POST');
  assert.equal(JSON.parse(captured.init.body).model, 'gpt-test');
});

test('callModel turns HTTP failures into friendly, key-safe errors', async () => {
  const params = {
    ...BASE,
    presetId: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-test',
    apiKey: 'sk-super-secret',
  };

  await assert.rejects(
    callModel(params, { fetchImpl: async () => jsonResponse({ error: { message: 'Incorrect API key provided: sk-super-secret' } }, 401) }),
    (error) => error instanceof ProviderError && /API key was rejected/.test(error.message) && !error.message.includes('sk-super-secret'),
  );
  await assert.rejects(
    callModel(params, { fetchImpl: async () => jsonResponse({ error: { message: 'Rate limit reached' } }, 429) }),
    /rate limit or credit limit/,
  );
  await assert.rejects(
    callModel(params, { fetchImpl: async () => jsonResponse({ error: { message: 'This model does not support image input' } }, 400) }),
    /rejected the image/,
  );
  await assert.rejects(
    callModel(params, { fetchImpl: async () => jsonResponse({ error: { message: 'The model `gpt-test` does not exist' } }, 404) }),
    /could not find that model or endpoint/,
  );
  await assert.rejects(
    callModel(params, { fetchImpl: async () => jsonResponse({ error: { message: 'Invalid request for sk-super-secret: bad parameter' } }, 400) }),
    (error) => error instanceof ProviderError && !error.message.includes('sk-super-secret') && /rejected the request/.test(error.message),
  );
  await assert.rejects(
    callModel(params, { fetchImpl: async () => jsonResponse({ error: { message: 'boom' } }, 503) }),
    /server problem/,
  );
});

test('callModel handles network errors and timeouts', async () => {
  const params = {
    ...BASE,
    presetId: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-test',
    apiKey: 'sk-test',
  };
  await assert.rejects(
    callModel(params, { fetchImpl: async () => { throw new TypeError('fetch failed'); } }),
    /Could not reach the AI provider/,
  );
  await assert.rejects(
    callModel(params, {
      timeoutMs: 15,
      fetchImpl: (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => {
            const error = new Error('aborted');
            error.name = 'AbortError';
            reject(error);
          });
        }),
    }),
    /took too long to respond/,
  );
});
