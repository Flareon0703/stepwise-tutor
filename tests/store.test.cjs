'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { SettingsStore } = require('../electron/store.cjs');

function makeSafeStorage(available = true) {
  return {
    isEncryptionAvailable: () => available,
    encryptString: (value) => Buffer.from(`enc:${value}`, 'utf8'),
    decryptString: (buffer) => buffer.toString('utf8').replace(/^enc:/, ''),
  };
}

function withStore(fn, available = true) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stepwise-store-'));
  const filePath = path.join(dir, 'nested', 'settings.json');
  try {
    return fn({ filePath, dir, safeStorage: makeSafeStorage(available) });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('a new store starts unconfigured with the OpenRouter defaults', () => {
  withStore(({ filePath, safeStorage }) => {
    const store = new SettingsStore({ filePath, safeStorage });
    const settings = store.getPublic();
    assert.equal(settings.provider, 'openrouter');
    assert.equal(settings.ready, false);
    assert.equal(settings.baseUrl, 'https://openrouter.ai/api/v1');
    assert.equal(settings.model, 'google/gemini-2.5-flash');
    assert.equal(settings.presets.length, 7);
    assert.throws(() => store.getRuntimeConfig(), /Connect a model first/);
  });
});

test('saving stores the key encrypted, never in plain text', () => {
  withStore(({ filePath, safeStorage }) => {
    const store = new SettingsStore({ filePath, safeStorage });
    const saved = store.save({
      provider: 'openai',
      baseUrl: 'https://api.openai.com/v1/',
      model: 'gpt-test',
      apiKey: '  sk-plain-text-key  ',
    });
    assert.equal(saved.provider, 'openai');
    assert.equal(saved.ready, true);
    assert.equal(saved.baseUrl, 'https://api.openai.com/v1');
    assert.equal(saved.configs.openai.hasKey, true);
    assert.equal(saved.configs.openai.saved, true);

    const disk = fs.readFileSync(filePath, 'utf8');
    assert.equal(disk.includes('sk-plain-text-key'), false);
    assert.equal(JSON.parse(disk).keys.openai, Buffer.from('enc:sk-plain-text-key', 'utf8').toString('base64'));

    const runtime = store.getRuntimeConfig();
    assert.equal(runtime.apiKey, 'sk-plain-text-key');
    assert.equal(runtime.model, 'gpt-test');

    const reloaded = new SettingsStore({ filePath, safeStorage });
    assert.equal(reloaded.getRuntimeConfig().apiKey, 'sk-plain-text-key');
  });
});

test('blank key keeps the saved key and a new key replaces it', () => {
  withStore(({ filePath, safeStorage }) => {
    const store = new SettingsStore({ filePath, safeStorage });
    store.save({ provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-test', apiKey: 'first-key' });
    const kept = store.save({ provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-test-2', apiKey: '' });
    assert.equal(kept.model, 'gpt-test-2');
    assert.equal(store.getRuntimeConfig().apiKey, 'first-key');

    store.save({ provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-test-2', apiKey: 'second-key' });
    assert.equal(store.getRuntimeConfig().apiKey, 'second-key');

    const cleared = store.clearKey('openai');
    assert.equal(cleared.configs.openai.hasKey, false);
    assert.equal(cleared.ready, false);
    assert.throws(() => store.getRuntimeConfig(), /Connect a model first/);
  });
});

test('validation rejects missing keys, bad URLs and empty custom fields', () => {
  withStore(({ filePath, safeStorage }) => {
    const store = new SettingsStore({ filePath, safeStorage });
    assert.throws(
      () => store.save({ provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-test', apiKey: '' }),
      /Enter an API key/,
    );
    assert.throws(
      () => store.save({ provider: 'openai', baseUrl: 'javascript:alert(1)', model: 'gpt-test', apiKey: 'key' }),
      /http/,
    );
    assert.throws(
      () => store.save({ provider: 'custom', baseUrl: '', model: 'my-model', apiKey: '' }),
      /Enter an API base URL/,
    );
    assert.throws(
      () => store.save({ provider: 'custom', baseUrl: 'http://localhost:9000/v1', model: '', apiKey: '' }),
      /Enter a model name/,
    );
    assert.throws(() => store.save({ provider: 'unknown', baseUrl: 'https://x.test', model: 'm', apiKey: 'k' }), /valid AI provider/);
  });
});

test('optional-key providers save and resolve without a key', () => {
  withStore(({ filePath, safeStorage }) => {
    const store = new SettingsStore({ filePath, safeStorage });
    const saved = store.save({ provider: 'ollama', baseUrl: 'http://localhost:11434/v1', model: 'gemma3:4b', apiKey: '' });
    assert.equal(saved.provider, 'ollama');
    assert.equal(saved.ready, true);
    assert.equal(saved.configs.ollama.hasKey, false);
    assert.deepEqual(store.getRuntimeConfig(), {
      presetId: 'ollama',
      baseUrl: 'http://localhost:11434/v1',
      model: 'gemma3:4b',
      apiKey: '',
    });

    const testConfig = store.resolveTestConfig({
      provider: 'custom',
      baseUrl: 'http://localhost:9000/v1/chat/completions',
      model: 'local-vl',
      apiKey: '',
    });
    assert.equal(testConfig.baseUrl, 'http://localhost:9000/v1');
    assert.equal(testConfig.apiKey, '');
  });
});

test('provider configs are remembered when switching', () => {
  withStore(({ filePath, safeStorage }) => {
    const store = new SettingsStore({ filePath, safeStorage });
    store.save({ provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-test', apiKey: 'openai-key' });
    store.save({ provider: 'custom', baseUrl: 'http://localhost:9000/v1', model: 'local-vl', apiKey: 'custom-key' });
    const settings = store.getPublic();
    assert.equal(settings.provider, 'custom');
    assert.deepEqual(
      { baseUrl: settings.configs.openai.baseUrl, model: settings.configs.openai.model, hasKey: settings.configs.openai.hasKey },
      { baseUrl: 'https://api.openai.com/v1', model: 'gpt-test', hasKey: true },
    );
    assert.equal(settings.configs.custom.baseUrl, 'http://localhost:9000/v1');
    assert.equal(settings.ready, true);
  });
});

test('saving fails clearly when Windows encryption is unavailable', () => {
  withStore(({ filePath, safeStorage }) => {
    const store = new SettingsStore({ filePath, safeStorage });
    assert.throws(
      () => store.save({ provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-test', apiKey: 'key' }),
      /could not encrypt/,
    );
    assert.equal(fs.existsSync(filePath), false);
  }, false);
});
