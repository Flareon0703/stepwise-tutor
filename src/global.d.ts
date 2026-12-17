import type {
  CheckResult,
  FinalResult,
  GenerateInput,
  GenerateResult,
  PublicSettings,
  SettingsInput,
  UpdateState,
} from './types';

interface StepWiseApi {
  getSettings(): Promise<PublicSettings>;
  saveSettings(input: SettingsInput): Promise<PublicSettings>;
  clearKey(provider: string): Promise<PublicSettings>;
  testConnection(input: SettingsInput): Promise<{ message: string }>;
  generate(input: GenerateInput): Promise<GenerateResult>;
  checkStep(input: { planId: string; stepIndex: number; answer: string }): Promise<CheckResult>;
  revealStep(input: { planId: string; stepIndex: number }): Promise<{ explanation: string }>;
  finish(planId: string): Promise<FinalResult>;
  discard(planId: string): Promise<{ discarded: boolean }>;
  getUpdateState(): Promise<UpdateState>;
  checkForUpdates(): Promise<UpdateState>;
  installUpdate(): Promise<{ installing: boolean }>;
  onUpdateState(callback: (state: UpdateState) => void): () => void;
}

declare global {
  interface Window {
    stepwise: StepWiseApi;
  }
}

export {};
