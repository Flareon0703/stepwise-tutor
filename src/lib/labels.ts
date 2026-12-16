import type { Level, Subject } from '../types';

export const SUBJECT_LABELS: Record<Subject, string> = {
  maths: 'Maths',
  physics: 'Physics',
  chemistry: 'Chemistry',
  science: 'Other science',
};

export const LEVEL_LABELS: Record<Level, string> = {
  middle: 'Middle school',
  high: 'High school',
  intro: 'Intro college',
};
