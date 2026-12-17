export type ProviderKind = 'openai' | 'anthropic' | 'gemini';

export interface ProviderPreset {
  id: string;
  name: string;
  kind: ProviderKind;
  baseUrl: string;
  defaultModel: string;
  keyOptional: boolean;
  tagline: string;
  placeholder: string;
}

export interface ProviderConfigState {
  baseUrl: string;
  model: string;
  hasKey: boolean;
  saved: boolean;
}

export interface PublicSettings {
  provider: string;
  baseUrl: string;
  model: string;
  ready: boolean;
  configs: Record<string, ProviderConfigState>;
  presets: ProviderPreset[];
  version: string;
}

export type Subject = 'maths' | 'physics' | 'chemistry' | 'science';
export type Level = 'primary' | 'ks3' | 'gcse' | 'alevel' | 'university';
export type AnswerKind = 'number' | 'expression' | 'text' | 'choice';

export interface PublicStep {
  id: number;
  title: string;
  instruction: string;
  question: string;
  hint: string;
  answerKind: AnswerKind;
  choices?: string[];
}

export interface PublicPlan {
  planId: string;
  title: string;
  topic: string;
  problemSummary: string;
  given: string[];
  goal: string;
  steps: PublicStep[];
}

export interface ProblemSource {
  text: string;
  imageName?: string;
  imageDataUrl?: string;
  mode: 'text' | 'image';
  subject: Subject;
  level: Level;
}

export interface GenerateInput {
  subject: Subject;
  level: Level;
  text: string;
  image?: { dataUrl: string; name?: string } | null;
}

export type GenerateResult =
  | { status: 'ok'; plan: PublicPlan }
  | { status: 'unsupported'; reason: string };

export interface CheckResult {
  correct: boolean;
  message: string;
  explanation: string;
}

export interface FinalResult {
  finalAnswer: string;
  finalExplanation: string;
}

export interface SettingsInput {
  provider: string;
  baseUrl: string;
  model: string;
  apiKey?: string;
}

export type UpdateStatus =
  | 'idle'
  | 'disabled'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'up-to-date'
  | 'error';

export interface UpdateState {
  status: UpdateStatus;
  currentVersion: string;
  version?: string;
  percent?: number;
  message?: string;
  reason?: 'dev' | 'portable' | 'unavailable';
}
