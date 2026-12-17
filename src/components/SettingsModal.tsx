import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { errorMessage } from '../lib/errors';
import type { PublicSettings, UpdateState } from '../types';
import { UpdatesPanel } from './UpdatesPanel';
import {
  IconAlert,
  IconCheck,
  IconClose,
  IconEye,
  IconEyeOff,
  IconInfo,
  IconShield,
  IconTrash,
} from './Icons';

interface SettingsModalProps {
  settings: PublicSettings;
  updateState: UpdateState | null;
  onCheckUpdates: () => void;
  onInstallUpdate: () => void;
  onClose: () => void;
  onSettingsChange: (settings: PublicSettings) => void;
  onSaved: (settings: PublicSettings) => void;
}

interface Banner {
  kind: 'ok' | 'error' | 'info';
  message: string;
}

export function SettingsModal({
  settings,
  updateState,
  onCheckUpdates,
  onInstallUpdate,
  onClose,
  onSettingsChange,
  onSaved,
}: SettingsModalProps) {
  const initialPreset = settings.presets.find((preset) => preset.id === settings.provider) ?? settings.presets[0];
  const initialConfig = settings.configs[initialPreset.id];

  const [providerId, setProviderId] = useState(initialPreset.id);
  const [baseUrl, setBaseUrl] = useState(initialConfig?.baseUrl || initialPreset.baseUrl);
  const [model, setModel] = useState(initialConfig?.model || initialPreset.defaultModel);
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [hasSavedKey, setHasSavedKey] = useState(Boolean(initialConfig?.hasKey));
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [banner, setBanner] = useState<Banner | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const busy = testing || saving || clearing;

  const preset = settings.presets.find((item) => item.id === providerId) ?? settings.presets[0];

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onClose]);

  const selectProvider = (id: string) => {
    if (busy) return;
    const nextPreset = settings.presets.find((item) => item.id === id);
    if (!nextPreset) return;
    const config = settings.configs[id];
    setProviderId(id);
    setBaseUrl(config?.baseUrl || nextPreset.baseUrl);
    setModel(config?.model || nextPreset.defaultModel);
    setHasSavedKey(Boolean(config?.hasKey));
    setApiKey('');
    setShowKey(false);
    setBanner(null);
  };

  const validateFields = (): boolean => {
    if (!baseUrl.trim()) {
      setBanner({ kind: 'error', message: 'Enter the API base URL.' });
      return false;
    }
    if (!model.trim()) {
      setBanner({ kind: 'error', message: 'Enter a model name.' });
      return false;
    }
    if (!preset.keyOptional && !hasSavedKey && !apiKey.trim()) {
      setBanner({ kind: 'error', message: `Enter an API key for ${preset.name}.` });
      return false;
    }
    return true;
  };

  const handleTest = async () => {
    if (busy) return;
    if (!validateFields()) return;
    setTesting(true);
    setBanner(null);
    try {
      const result = await window.stepwise.testConnection({
        provider: providerId,
        baseUrl: baseUrl.trim(),
        model: model.trim(),
        apiKey: apiKey.trim(),
      });
      setBanner({ kind: 'ok', message: `${result.message} Save changes to use it.` });
    } catch (error) {
      setBanner({ kind: 'error', message: errorMessage(error) });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    if (!validateFields()) return;
    setSaving(true);
    setBanner(null);
    try {
      const updated = await window.stepwise.saveSettings({
        provider: providerId,
        baseUrl: baseUrl.trim(),
        model: model.trim(),
        apiKey: apiKey.trim(),
      });
      onSaved(updated);
    } catch (error) {
      setBanner({ kind: 'error', message: errorMessage(error) });
      setSaving(false);
    }
  };

  const handleClearKey = async () => {
    if (busy) return;
    setClearing(true);
    setBanner(null);
    try {
      const updated = await window.stepwise.clearKey(providerId);
      onSettingsChange(updated);
      setHasSavedKey(false);
      setApiKey('');
      setBanner({ kind: 'info', message: 'The saved key was removed from this PC.' });
    } catch (error) {
      setBanner({ kind: 'error', message: errorMessage(error) });
    } finally {
      setClearing(false);
    }
  };

  const closeIfIdle = () => {
    if (!busy) onClose();
  };

  return (
    <div
      className="modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeIfIdle();
      }}
    >
      <div
        className="settings-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        tabIndex={-1}
        ref={dialogRef}
      >
        <div className="settings-head">
          <div>
            <p className="eyebrow compact"><span className="eyebrow-line" /> Your connection</p>
            <h2 id="settings-title">Model settings</h2>
            <p className="settings-sub">
              Use your own API key. StepWise has no server and no built-in key.
            </p>
          </div>
          <button
            type="button"
            className="icon-button dialog-close"
            onClick={closeIfIdle}
            aria-label="Close settings"
            disabled={busy}
          >
            <IconClose size={19} />
          </button>
        </div>

        <form className="settings-form" onSubmit={(event) => void handleSave(event)} noValidate>
          <div className="settings-scroll">
          <div className="form-block">
            <span className="field-label">Provider</span>
            <div className="provider-grid" role="group" aria-label="Provider">
              {settings.presets.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`provider-option ${providerId === item.id ? 'is-active' : ''}`}
                  aria-pressed={providerId === item.id}
                  disabled={busy}
                  onClick={() => selectProvider(item.id)}
                >
                  <span className="provider-dot" />
                  {item.name}
                </button>
              ))}
            </div>
            <p className="provider-tagline">{preset.tagline}</p>
          </div>

          <div className="form-field">
            <label className="field-label" htmlFor="base-url">API base URL</label>
            <input
              id="base-url"
              className="text-input mono"
              type="url"
              value={baseUrl}
              onChange={(event) => {
                setBaseUrl(event.target.value);
                if (banner) setBanner(null);
              }}
              placeholder={preset.id === 'custom' ? 'https://api.example.com/v1' : preset.baseUrl}
              spellCheck={false}
              autoComplete="off"
              disabled={busy}
            />
            <p className="field-hint">
              {preset.id === 'custom'
                ? 'Base URL of an OpenAI-compatible chat-completions API, usually ending in /v1.'
                : 'Use the defaults unless your provider gave you a different endpoint.'}
            </p>
          </div>

          <div className="form-field">
            <label className="field-label" htmlFor="model-name">Model</label>
            <input
              id="model-name"
              className="text-input mono"
              type="text"
              value={model}
              onChange={(event) => {
                setModel(event.target.value);
                if (banner) setBanner(null);
              }}
              placeholder={preset.id === 'custom' ? 'The exact model ID from your provider' : preset.defaultModel}
              spellCheck={false}
              autoComplete="off"
              disabled={busy}
            />
            <p className="field-hint">
              {preset.id === 'custom'
                ? 'Your endpoint must accept OpenAI-style chat completions, with image_url input for photos.'
                : 'Use a model that accepts image input if you want to upload photos.'}
            </p>
          </div>

          <div className="form-field">
            <div className="key-label-row">
              <label className="field-label" htmlFor="api-key">API key</label>
              {hasSavedKey ? (
                <span className="key-status saved"><IconCheck size={12} /> Saved on this PC</span>
              ) : preset.keyOptional ? (
                <span className="key-status">Key optional</span>
              ) : null}
            </div>
            <div className="key-input-wrap">
              <input
                id="api-key"
                className="text-input key-input mono"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(event) => {
                  setApiKey(event.target.value);
                  if (banner) setBanner(null);
                }}
                placeholder={hasSavedKey ? 'Leave blank to keep the saved key' : preset.placeholder}
                spellCheck={false}
                autoComplete="off"
                disabled={busy}
              />
              <button
                type="button"
                className="key-toggle"
                onClick={() => setShowKey((visible) => !visible)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                title={showKey ? 'Hide API key' : 'Show API key'}
              >
                {showKey ? <IconEyeOff size={18} /> : <IconEye size={18} />}
              </button>
            </div>
            <p className="field-hint">
              {hasSavedKey
                ? 'A key is saved for this provider. Leave it blank to keep it, or type a new one to replace it.'
                : preset.keyOptional
                  ? 'Leave blank if your endpoint does not need a key.'
                  : `Paste the key from your ${preset.name} dashboard.`}
            </p>
          </div>

          <div className="key-safety">
            <IconShield size={18} />
            <p>
              Keys are encrypted with Windows Data Protection and stored on this PC. A key is only sent to
              the provider you choose.
            </p>
          </div>

          <UpdatesPanel
            version={settings.version}
            state={updateState}
            onCheck={onCheckUpdates}
            onInstall={onInstallUpdate}
          />

          </div>

          {banner && (
            <div
              className={`form-banner form-banner-${banner.kind}`}
              role={banner.kind === 'error' ? 'alert' : 'status'}
            >
              {banner.kind === 'ok' ? <IconCheck size={17} /> : banner.kind === 'error' ? <IconAlert size={17} /> : <IconInfo size={17} />}
              <span>{banner.message}</span>
            </div>
          )}

          <div className="modal-actions">
            <div className="modal-actions-left">
              {hasSavedKey && (
                <button type="button" className="remove-key-btn" onClick={() => void handleClearKey()} disabled={busy}>
                  <IconTrash size={15} /> {clearing ? 'Removing…' : 'Remove saved key'}
                </button>
              )}
            </div>
            <div className="modal-actions-right">
              <button type="button" className="btn btn-secondary btn-compact" onClick={() => void handleTest()} disabled={busy}>
                {testing ? <><span className="spinner dark" /> Testing…</> : 'Test connection'}
              </button>
              <button type="submit" className="btn btn-primary btn-compact" disabled={busy}>
                {saving ? <><span className="spinner" /> Saving…</> : 'Save changes'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
