'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  PRESETS,
  cleanBaseUrl,
  defaultPreset,
  getPreset,
  validateBaseUrl,
  validateModel,
} = require('./providers.cjs');

class SettingsStore {
  constructor({ filePath, safeStorage }) {
    this.filePath = filePath;
    this.safeStorage = safeStorage;
    this.data = this.load();
  }

  load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      if (raw && typeof raw === 'object') {
        return {
          activeProvider: typeof raw.activeProvider === 'string' ? raw.activeProvider : '',
          configs: raw.configs && typeof raw.configs === 'object' ? raw.configs : {},
          keys: raw.keys && typeof raw.keys === 'object' ? raw.keys : {},
        };
      }
    } catch {
      // A missing or unreadable settings file starts from clean defaults.
    }
    return { activeProvider: '', configs: {}, keys: {} };
  }

  persist() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const temporary = `${this.filePath}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(temporary, this.filePath);
  }

  activePreset() {
    return getPreset(this.data.activeProvider) || defaultPreset();
  }

  providerConfig(providerId) {
    const preset = getPreset(providerId);
    if (!preset) return null;
    const saved = this.data.configs[providerId];
    return {
      baseUrl: saved?.baseUrl || preset.baseUrl,
      model: saved?.model || preset.defaultModel,
      hasKey: Boolean(this.data.keys[providerId]),
      saved: Boolean(saved),
    };
  }

  getPublic() {
    const active = this.activePreset();
    const activeConfig = this.providerConfig(active.id);
    const configs = {};
    for (const preset of PRESETS) {
      configs[preset.id] = this.providerConfig(preset.id);
    }
    return {
      provider: active.id,
      baseUrl: activeConfig.baseUrl,
      model: activeConfig.model,
      ready: Boolean(activeConfig.baseUrl && activeConfig.model && (activeConfig.hasKey || active.keyOptional)),
      configs,
      presets: PRESETS,
    };
  }

  encryptKey(key) {
    if (!this.safeStorage?.isEncryptionAvailable?.()) {
      throw new Error('Windows could not encrypt your API key on this PC. The key was not saved.');
    }
    return this.safeStorage.encryptString(key).toString('base64');
  }

  decryptKey(providerId) {
    const encrypted = this.data.keys[providerId];
    if (!encrypted) return '';
    if (!this.safeStorage?.isEncryptionAvailable?.()) {
      throw new Error('Windows could not unlock your saved API key. Open Settings and enter the key again.');
    }
    try {
      return this.safeStorage.decryptString(Buffer.from(encrypted, 'base64'));
    } catch {
      throw new Error('The saved API key could not be read. Open Settings and enter the key again.');
    }
  }

  getRuntimeConfig() {
    const preset = this.activePreset();
    const config = this.providerConfig(preset.id);
    const baseUrl = validateBaseUrl(cleanBaseUrl(preset.id, config.baseUrl));
    const model = validateModel(config.model);
    const apiKey = this.decryptKey(preset.id);
    if (!preset.keyOptional && !apiKey) {
      throw new Error(`Connect a model first. Add an API key for ${preset.name} in Settings.`);
    }
    return { presetId: preset.id, baseUrl, model, apiKey };
  }

  getKey(providerId, suppliedKey = '') {
    const supplied = String(suppliedKey ?? '').trim();
    if (supplied) return supplied;
    return this.decryptKey(providerId);
  }

  resolveTestConfig(input) {
    if (!input || typeof input !== 'object') throw new Error('Enter your model details first.');
    const preset = getPreset(input.provider);
    if (!preset) throw new Error('Choose a valid AI provider in Settings.');
    const baseUrl = validateBaseUrl(cleanBaseUrl(preset.id, input.baseUrl || preset.baseUrl));
    const model = validateModel(input.model || preset.defaultModel);
    const suppliedKey = String(input.apiKey ?? '').trim();
    const apiKey = this.getKey(preset.id, suppliedKey);
    if (!preset.keyOptional && !apiKey) {
      throw new Error(`Enter an API key for ${preset.name}.`);
    }
    return { presetId: preset.id, baseUrl, model, apiKey };
  }

  save(input) {
    if (!input || typeof input !== 'object') throw new Error('Enter your model details first.');
    const preset = getPreset(input.provider);
    if (!preset) throw new Error('Choose a valid AI provider in Settings.');

    const baseUrl = validateBaseUrl(cleanBaseUrl(preset.id, input.baseUrl || preset.baseUrl));
    const model = validateModel(input.model || preset.defaultModel);
    const newKey = String(input.apiKey ?? '').trim();
    if (newKey.length > 4096) throw new Error('That API key is too long.');

    if (newKey) {
      this.data.keys[preset.id] = this.encryptKey(newKey);
    } else if (!preset.keyOptional && !this.data.keys[preset.id]) {
      throw new Error(`Enter an API key for ${preset.name}.`);
    }

    this.data.configs[preset.id] = { baseUrl, model };
    this.data.activeProvider = preset.id;
    this.persist();
    return this.getPublic();
  }

  clearKey(providerId) {
    const preset = getPreset(providerId);
    if (!preset) throw new Error('Choose a valid AI provider in Settings.');
    delete this.data.keys[providerId];
    this.persist();
    return this.getPublic();
  }
}

module.exports = { SettingsStore };
