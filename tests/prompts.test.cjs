'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { LEVEL_LABELS, DEFAULT_LEVEL, buildSystemPrompt, buildUserPrompt } = require('../electron/prompts.cjs');

test('levels use UK education stages', () => {
  assert.deepEqual(Object.keys(LEVEL_LABELS), ['primary', 'ks3', 'gcse', 'alevel', 'university']);
  assert.match(LEVEL_LABELS.primary, /Key Stage 2/);
  assert.match(LEVEL_LABELS.primary, /ages 7-11/);
  assert.match(LEVEL_LABELS.ks3, /Key Stage 3/);
  assert.match(LEVEL_LABELS.ks3, /ages 11-14/);
  assert.match(LEVEL_LABELS.gcse, /GCSE \/ National 5/);
  assert.match(LEVEL_LABELS.gcse, /ages 14-16/);
  assert.match(LEVEL_LABELS.alevel, /A-Level \/ Scottish Higher or Advanced Higher/);
  assert.match(LEVEL_LABELS.alevel, /ages 16-18/);
  assert.match(LEVEL_LABELS.university, /UK university \(introductory undergraduate\)/);
  assert.equal(DEFAULT_LEVEL, 'gcse');
  for (const label of Object.values(LEVEL_LABELS)) assert.match(label, /^UK /);
});

test('user prompt sends the chosen UK level and falls back to GCSE', () => {
  for (const [level, label] of Object.entries(LEVEL_LABELS)) {
    const prompt = buildUserPrompt({ subject: 'maths', level, text: 'Solve 2x = 6' });
    assert.ok(prompt.includes(`Learner level: ${label}`), `missing label for ${level}`);
  }
  assert.match(buildUserPrompt({ subject: 'maths', level: 'high', text: 'Solve 2x = 6' }), /Learner level: UK GCSE \/ National 5/);
  assert.match(buildUserPrompt({ subject: 'maths', text: 'Solve 2x = 6' }), /Learner level: UK GCSE \/ National 5/);
});

test('prompts stop the AI repeating the question as the final answer', () => {
  const system = buildSystemPrompt();
  assert.match(system, /finalAnswer must be the result after doing the work/);
  assert.match(system, /Never use the original question/);
  assert.match(system, /already in the form it asks for/);
  assert.match(system, /Every step must make real progress/);

  const echo = buildUserPrompt({ subject: 'maths', level: 'gcse', text: 'factorise (x+2)(x-2)' }, 'echo');
  assert.match(echo, /finalAnswer repeated the original problem/);
  assert.match(echo, /already factorised/);
  const format = buildUserPrompt({ subject: 'maths', level: 'gcse', text: 'Solve 2x = 6' }, 'format');
  assert.match(format, /not valid JSON/);
});

test('system prompt sets UK spelling, levels and conventions', () => {
  const prompt = buildSystemPrompt();
  assert.match(prompt, /learner is in the UK/);
  assert.match(prompt, /UK English spelling/);
  assert.match(prompt, /Primary \(KS2\)/);
  assert.match(prompt, /GCSE \/ National 5/);
  assert.match(prompt, /A-Level \/ Scottish Highers or Advanced Highers/);
  assert.match(prompt, /metric units/);
  assert.match(prompt, /£/);
});
