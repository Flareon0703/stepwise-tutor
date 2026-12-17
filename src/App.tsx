import { useCallback, useEffect, useState } from 'react';
import { HomeScreen, type GenerateOutcome } from './components/HomeScreen';
import { BrandMark, IconGear } from './components/Icons';
import { SettingsModal } from './components/SettingsModal';
import { SolvingScreen } from './components/SolvingScreen';
import { UpdateBanner } from './components/UpdateBanner';
import { errorMessage } from './lib/errors';
import type {
  GenerateInput,
  ProblemSource,
  PublicPlan,
  PublicSettings,
  UpdateState,
} from './types';

function shortModel(model: string): string {
  return model.length > 26 ? `${model.slice(0, 25)}…` : model;
}

export default function App() {
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [loadError, setLoadError] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [plan, setPlan] = useState<PublicPlan | null>(null);
  const [source, setSource] = useState<ProblemSource | null>(null);
  const [toast, setToast] = useState('');
  const [updateState, setUpdateState] = useState<UpdateState | null>(null);
  const [dismissedUpdate, setDismissedUpdate] = useState('');

  const loadSettings = useCallback(async () => {
    setLoadError('');
    try {
      setSettings(await window.stepwise.getSettings());
    } catch (error) {
      setLoadError(errorMessage(error));
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    let active = true;
    window.stepwise
      .getUpdateState()
      .then((state) => {
        if (active) setUpdateState(state);
      })
      .catch(() => undefined);
    const unsubscribe = window.stepwise.onUpdateState((state) => setUpdateState(state));
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const handleGenerate = useCallback(async (input: GenerateInput): Promise<GenerateOutcome> => {
    try {
      const result = await window.stepwise.generate(input);
      if (result.status === 'unsupported') {
        return { status: 'unsupported', reason: result.reason };
      }
      setSource({
        text: input.text.trim(),
        imageName: input.image?.name,
        imageDataUrl: input.image?.dataUrl,
        mode: input.image ? 'image' : 'text',
        subject: input.subject,
        level: input.level,
      });
      setPlan(result.plan);
      return { status: 'started' };
    } catch (error) {
      return { status: 'error', reason: errorMessage(error) };
    }
  }, []);

  const discardCurrent = useCallback(() => {
    if (plan) {
      void window.stepwise.discard(plan.planId).catch(() => undefined);
    }
    setPlan(null);
    setSource(null);
  }, [plan]);

  const checkForUpdates = useCallback(async () => {
    try {
      setUpdateState(await window.stepwise.checkForUpdates());
    } catch (error) {
      setToast(errorMessage(error));
    }
  }, []);

  const installUpdate = useCallback(async () => {
    try {
      await window.stepwise.installUpdate();
    } catch (error) {
      setToast(errorMessage(error));
    }
  }, []);

  const showUpdateBanner =
    updateState !== null &&
    (updateState.status === 'available' ||
      updateState.status === 'downloading' ||
      (updateState.status === 'downloaded' && updateState.version !== dismissedUpdate));

  const activePreset = settings?.presets.find((preset) => preset.id === settings.provider);
  const statusText = settings
    ? settings.ready
      ? `${activePreset?.name ?? 'Model'} · ${shortModel(settings.model)}`
      : 'Connect a model'
    : 'Loading…';

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-inner">
          <button type="button" className="brand" onClick={discardCurrent} aria-label="StepWise home">
            <BrandMark size={38} />
            <span className="brand-name">StepWise</span>
            <span className="brand-tag">Tutor</span>
          </button>
          <div className="header-actions">
            <button
              type="button"
              className={`model-chip ${settings?.ready ? 'is-ready' : ''}`}
              onClick={() => setSettingsOpen(true)}
              title={settings?.ready ? `${activePreset?.name ?? ''} · ${settings.model}` : 'Set up a model to start'}
            >
              <span className="model-dot" />
              <span className="model-chip-text">{statusText}</span>
            </button>
            <button
              type="button"
              className="icon-button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open model settings"
              title="Model settings"
            >
              <IconGear size={19} />
            </button>
          </div>
        </div>
      </header>

      {showUpdateBanner && updateState && (
        <UpdateBanner
          state={updateState}
          onInstall={() => void installUpdate()}
          onDismiss={() => setDismissedUpdate(updateState.version || '')}
        />
      )}

      <main className="app-main">
        {loadError ? (
          <div className="center-state">
            <div className="center-card">
              <span className="center-icon"><IconGear size={24} /></span>
              <h1>StepWise could not load its settings.</h1>
              <p>{loadError}</p>
              <button type="button" className="btn btn-primary" onClick={() => void loadSettings()}>
                Try again
              </button>
            </div>
          </div>
        ) : !settings ? (
          <div className="boot-screen" aria-live="polite">
            <BrandMark size={52} />
            <span>Opening your desk…</span>
          </div>
        ) : plan && source ? (
          <SolvingScreen
            key={plan.planId}
            plan={plan}
            source={source}
            onExit={discardCurrent}
            onNewProblem={discardCurrent}
          />
        ) : (
          <HomeScreen
            settings={settings}
            onOpenSettings={() => setSettingsOpen(true)}
            onGenerate={handleGenerate}
          />
        )}
      </main>

      {settingsOpen && settings && (
        <SettingsModal
          settings={settings}
          updateState={updateState}
          onCheckUpdates={() => void checkForUpdates()}
          onInstallUpdate={() => void installUpdate()}
          onClose={() => setSettingsOpen(false)}
          onSettingsChange={setSettings}
          onSaved={(next) => {
            setSettings(next);
            setSettingsOpen(false);
            setToast('Model settings saved.');
          }}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          <span className="toast-check">✓</span>
          {toast}
        </div>
      )}
    </div>
  );
}
