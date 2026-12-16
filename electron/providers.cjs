'use strict';

const PRESETS = require('../shared/providers.json');
const DEFAULT_PROVIDER_ID = 'openrouter';

class ProviderError extends Error {
  constructor(message, { status = 0, code = '' } = {}) {
    super(message);
    this.name = 'ProviderError';
    this.status = status;
    this.code = code;
  }
}

function getPreset(id) {
  return PRESETS.find((preset) => preset.id === id);
}

function defaultPreset() {
  return getPreset(DEFAULT_PROVIDER_ID);
}

function requirePreset(id) {
  const preset = getPreset(id);
  if (!preset) throw new Error('Choose a valid AI provider in Settings.');
  return preset;
}

function cleanBaseUrl(presetId, rawUrl) {
  const preset = requirePreset(presetId);
  let url = String(rawUrl ?? '').trim().replace(/\/+$/, '');
  if (preset.kind === 'openai') {
    url = url.replace(/\/chat\/completions$/i, '');
  } else if (preset.kind === 'anthropic') {
    url = url.replace(/\/messages$/i, '');
  } else if (preset.kind === 'gemini') {
    url = url.replace(/\/models\/[^/]+:generateContent$/i, '').replace(/\/models$/i, '');
  }
  return url.replace(/\/+$/, '');
}

function validateBaseUrl(rawUrl) {
  const url = String(rawUrl ?? '').trim().replace(/\/+$/, '');
  if (!url) throw new Error('Enter an API base URL in Settings.');
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('Enter a valid API base URL that starts with http:// or https://.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('The API base URL must start with http:// or https://.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Remove the username and password from the API base URL.');
  }
  return url;
}

function validateModel(rawModel) {
  const model = String(rawModel ?? '').trim();
  if (!model) throw new Error('Enter a model name in Settings.');
  if (model.length > 200) throw new Error('The model name is too long.');
  return model;
}

function parseImage(image) {
  if (!image) return null;
  const raw = typeof image === 'string' ? image : image.dataUrl;
  const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\r\n]+)$/i.exec(String(raw || '').trim());
  if (!match) {
    throw new Error('The attached image is not a supported PNG, JPG, WEBP or GIF file.');
  }
  const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const base64 = match[2].replace(/\s+/g, '');
  if (base64.length > 12_000_000) {
    throw new Error('The attached image is too large. Use an image under 8 MB.');
  }
  const bytes = Buffer.from(base64, 'base64').byteLength;
  if (bytes < 20 || bytes > 8 * 1024 * 1024) {
    throw new Error('The attached image must be under 8 MB.');
  }
  return { dataUrl: `data:${mime};base64,${base64}`, mime, base64 };
}

function buildRequest({ presetId, baseUrl, model, apiKey, system, userText, image = null, jsonMode = true }) {
  const preset = requirePreset(presetId);
  const base = validateBaseUrl(cleanBaseUrl(preset.id, baseUrl || preset.baseUrl));
  const modelName = validateModel(model || preset.defaultModel);
  const key = String(apiKey ?? '').trim();
  if (!preset.keyOptional && !key) {
    throw new Error(`Enter an API key for ${preset.name} in Settings.`);
  }
  const parsedImage = parseImage(image);
  const kind = preset.kind;

  if (kind === 'openai') {
    const headers = { 'Content-Type': 'application/json' };
    if (key) headers.Authorization = `Bearer ${key}`;
    const userContent = parsedImage
      ? [
          { type: 'text', text: userText },
          { type: 'image_url', image_url: { url: parsedImage.dataUrl } },
        ]
      : userText;
    return {
      kind,
      url: `${base}/chat/completions`,
      headers,
      body: {
        model: modelName,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: userContent },
        ],
        stream: false,
      },
    };
  }

  if (kind === 'anthropic') {
    const content = [];
    if (parsedImage) {
      content.push({
        type: 'image',
        source: { type: 'base64', media_type: parsedImage.mime, data: parsedImage.base64 },
      });
    }
    content.push({ type: 'text', text: userText });
    return {
      kind,
      url: `${base}/messages`,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      },
      body: {
        model: modelName,
        max_tokens: 16000,
        system,
        messages: [{ role: 'user', content }],
      },
    };
  }

  if (kind === 'gemini') {
    const parts = [{ text: userText }];
    if (parsedImage) {
      parts.push({ inline_data: { mime_type: parsedImage.mime, data: parsedImage.base64 } });
    }
    const generationConfig = { temperature: 0.25, maxOutputTokens: 16384 };
    if (jsonMode) generationConfig.responseMimeType = 'application/json';
    return {
      kind,
      url: `${base}/models/${encodeURIComponent(modelName)}:generateContent`,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      body: {
        system_instruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts }],
        generationConfig,
      },
    };
  }

  throw new ProviderError('This provider type is not supported.');
}

function extractText(kind, data) {
  if (kind === 'openai') {
    const choice = data?.choices?.[0];
    const message = choice?.message;
    if (message?.refusal) {
      throw new ProviderError('The model refused this request. Try rephrasing the problem or choose another model.');
    }
    let content = message?.content;
    if (Array.isArray(content)) {
      content = content
        .map((part) => (typeof part === 'string' ? part : typeof part?.text === 'string' ? part.text : ''))
        .join('');
    }
    if (typeof content !== 'string') {
      content = typeof choice?.text === 'string' ? choice.text : '';
    }
    return content;
  }

  if (kind === 'anthropic') {
    if (!Array.isArray(data?.content)) return '';
    return data.content
      .filter((block) => block?.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text)
      .join('\n');
  }

  if (kind === 'gemini') {
    const parts = data?.candidates?.[0]?.content?.parts;
    if (!Array.isArray(parts)) return '';
    return parts
      .filter((part) => !part?.thought && typeof part?.text === 'string')
      .map((part) => part.text)
      .join('');
  }

  return '';
}

function truncate(value, limit = 240) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

function providerDetail(data, apiKey) {
  const error = data?.error;
  let detail = '';
  if (typeof error === 'string') detail = error;
  else if (error && typeof error === 'object') detail = error.message || error.detail || '';
  else detail = data?.message || data?.detail || '';
  detail = truncate(detail, 300);
  if (apiKey) detail = detail.split(apiKey).join('[key]');
  return detail;
}

function friendlyHttpError(status, data, apiKey) {
  const detail = providerDetail(data, apiKey);
  const lower = detail.toLowerCase();

  if (status === 401 || status === 403) {
    return new ProviderError('The API key was rejected. Check or replace the key in Settings.', { status, code: 'auth' });
  }
  if (status === 404) {
    return new ProviderError('The provider could not find that model or endpoint. Check the model name and API base URL in Settings.', {
      status,
      code: 'not_found',
    });
  }
  if (status === 429) {
    return new ProviderError('The provider says the rate limit or credit limit was reached. Wait a moment, or check your provider account.', {
      status,
      code: 'rate_limit',
    });
  }
  if (status === 413) {
    return new ProviderError('The request is too large for the provider. Try a smaller image.', { status, code: 'too_large' });
  }
  if (status >= 500) {
    return new ProviderError('The AI provider had a server problem. Try again in a moment.', { status, code: 'server' });
  }
  if (/image|vision|multimodal|mime|media type|inline_data|image_url/.test(lower)) {
    return new ProviderError('The provider rejected the image. Check that your model accepts image input, or type the problem as text.', {
      status,
      code: 'image_rejected',
    });
  }
  if (status === 400 || status === 422) {
    if (/model/.test(lower) && /not found|does not exist|unknown|invalid|not supported|not available/.test(lower)) {
      return new ProviderError('That model is not available to your account. Check the model name in Settings.', { status, code: 'model_rejected' });
    }
    if (detail) {
      return new ProviderError(`The provider rejected the request: ${detail}`, { status, code: 'bad_request' });
    }
    return new ProviderError('The provider rejected the request. Check your model name and settings.', { status, code: 'bad_request' });
  }
  if (detail) return new ProviderError(`The provider returned an error: ${detail}`, { status, code: 'provider_error' });
  return new ProviderError(`The provider returned an error (HTTP ${status}).`, { status, code: 'provider_error' });
}

async function callModel(params, { fetchImpl = globalThis.fetch, timeoutMs = 120000 } = {}) {
  const request = buildRequest(params);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetchImpl(request.url, {
      method: 'POST',
      headers: request.headers,
      body: JSON.stringify(request.body),
      signal: controller.signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError' || controller.signal.aborted) {
      throw new ProviderError('The model took too long to respond. Check your connection, then try again.', { code: 'timeout' });
    }
    throw new ProviderError('Could not reach the AI provider. Check your internet connection and the API base URL in Settings.', {
      code: 'network',
    });
  } finally {
    clearTimeout(timer);
  }

  let raw = '';
  try {
    raw = await response.text();
  } catch {
    raw = '';
  }

  let data = null;
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    throw friendlyHttpError(response.status, data, params.apiKey);
  }
  if (!data) {
    throw new ProviderError('The provider returned an unexpected response. Check that the API base URL points to the right API.', {
      status: response.status,
      code: 'bad_response',
    });
  }

  const text = extractText(request.kind, data);
  if (!text.trim()) {
    const detail = providerDetail(data, params.apiKey);
    throw new ProviderError(
      detail ? `The model returned no text: ${detail}` : 'The model returned no text. It may have stopped early or blocked the request. Try again.',
      { code: 'empty' },
    );
  }
  return text;
}

module.exports = {
  PRESETS,
  DEFAULT_PROVIDER_ID,
  ProviderError,
  defaultPreset,
  getPreset,
  requirePreset,
  cleanBaseUrl,
  validateBaseUrl,
  validateModel,
  parseImage,
  buildRequest,
  extractText,
  friendlyHttpError,
  providerDetail,
  callModel,
};
