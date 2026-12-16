import type { Level, Subject } from '../types';

export const SUBJECT_LABELS: Record<Subject, string> = {
  maths: 'Maths',
  physics: 'Physics',
  chemistry: 'Chemistry',
  science: 'Other science',
};

export const LEVEL_LABELS: Record<Level, string> = {
  primary: 'Primary (KS2)',
  ks3: 'Secondary (KS3)',
  gcse: 'GCSE / National 5',
  alevel: 'A-Level / Highers',
  university: 'University',
};

export const LEVEL_OPTIONS = Object.keys(LEVEL_LABELS) as Level[];
export const DEFAULT_LEVEL: Level = 'gcse';
