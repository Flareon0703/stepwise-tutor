'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  TutorService,
  validateGenerateInput,
  UNUSABLE_PLAN_MESSAGE,
  ECHOED_ANSWER_MESSAGE,
} = require('../electron/tutor.cjs');
const { LEVEL_LABELS } = require('../electron/prompts.cjs');

const RUNTIME_CONFIG = {
  presetId: 'custom',
  baseUrl: 'http://localhost:9999/v1',
  model: 'mock-vision',
  apiKey: 'test-key',
};

function makeStore(overrides = {}) {
  return {
    getRuntimeConfig: () => ({ ...RUNTIME_CONFIG }),
    resolveTestConfig: () => ({ ...RUNTIME_CONFIG }),
    ...overrides,
  };
}

function makePlanRaw(overrides = {}) {
  return {
    status: 'ok',
    title: 'Solve a linear equation',
    topic: 'Linear equations',
    problemSummary: 'Solve 3(x - 4) + 5 = 2x + 9 for x.',
    given: ['3(x - 4) + 5 = 2x + 9'],
    goal: 'Find x.',
    steps: [
      {
        title: 'Collect the x terms',
        instruction: 'Expand the bracket, then collect like terms.',
        question: 'After subtracting 2x from both sides, what equation do you get?',
        hint: 'Expand 3(x - 4) first.',
        answerKind: 'expression',
        choices: [],
        acceptedAnswers: ['x - 7 = 9', 'x-7=9'],
        explanation: 'Expanding gives 3x - 7 = 2x + 9, so x - 7 = 9.',
      },
      {
        title: 'Isolate x',
        instruction: 'Undo the subtraction on the left.',
        question: 'What number do you add to both sides?',
        hint: 'Look at x - 7.',
        answerKind: 'number',
        choices: [],
        acceptedAnswers: ['7', '7.0'],
        explanation: 'Add 7 to both sides to get x = 16.',
      },
      {
        title: 'Read off the value',
        instruction: 'Use the result from the last step.',
        question: 'What is the value of x?',
        hint: 'Look at the right side of x = ?',
        answerKind: 'number',
        choices: [],
        acceptedAnswers: ['16', 'x = 16'],
        explanation: 'x is 16. Check: 3(12) + 5 = 41 and 2(16) + 9 = 41.',
      },
    ],
    finalAnswer: 'x = 16',
    finalExplanation: '3(x - 4) + 5 = 2x + 9 becomes x - 7 = 9, so x = 16.',
    ...overrides,
  };
}

const QUESTION = { subject: 'maths', level: 'gcse', text: 'Solve 3(x - 4) + 5 = 2x + 9', image: null };

test('generate returns a sanitised plan and hides every answer', async () => {
  const calls = [];
  const fakeModel = async (params) => {
    calls.push(params);
    return JSON.stringify(makePlanRaw());
  };
  const tutor = new TutorService({ store: makeStore(), callModelImpl: fakeModel });
  const result = await tutor.generate(QUESTION);

  assert.equal(result.status, 'ok');
  assert.equal(typeof result.plan.planId, 'string');
  assert.equal(result.plan.steps.length, 3);
  assert.equal(result.plan.finalAnswer, undefined);
  assert.equal(result.plan.finalExplanation, undefined);
  for (const step of result.plan.steps) {
    assert.equal('acceptedAnswers' in step, false);
    assert.equal('explanation' in step, false);
    assert.equal(typeof step.question, 'string');
    assert.equal(typeof step.hint, 'string');
  }
  assert.equal(JSON.stringify(result).includes('x = 16'), false);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].presetId, 'custom');
  assert.equal(calls[0].model, 'mock-vision');
  assert.equal(calls[0].image, null);
  assert.equal(calls[0].jsonMode, true);
  assert.match(calls[0].userText, /Mathematics/);
  assert.match(calls[0].userText, /UK GCSE \/ National 5/);
  assert.match(calls[0].userText, /Solve 3\(x - 4\)/);
  assert.match(calls[0].system, /Never give the final answer/);
  assert.match(calls[0].system, /UK English/);
});

test('generate retries once when the model returns unusable output', async () => {
  const calls = [];
  const fakeModel = async (params) => {
    calls.push(params);
    if (calls.length === 1) return 'Sorry, here is a plan without JSON.';
    return '```json\n' + JSON.stringify(makePlanRaw()) + '\n```';
  };
  const tutor = new TutorService({ store: makeStore(), callModelImpl: fakeModel });
  const result = await tutor.generate(QUESTION);

  assert.equal(result.status, 'ok');
  assert.equal(calls.length, 2);
  assert.doesNotMatch(calls[0].userText, /previous reply was not accepted/);
  assert.match(calls[1].userText, /previous reply was not accepted/);
});

test('an echoed final answer is rejected and retried with a correction', async () => {
  const echoed = makePlanRaw({
    title: 'Factorise the expression',
    problemSummary: 'Factorise (x + 2)(x - 2).',
    given: ['Expression: (x + 2)(x - 2)'],
    goal: 'Write the expression in fully factorised form.',
    finalAnswer: '(x + 2)(x - 2)',
    finalExplanation: 'The expression is already factorised.',
  });
  const calls = [];
  const tutor = new TutorService({
    store: makeStore(),
    callModelImpl: async (params) => {
      calls.push(params.userText);
      if (calls.length === 1) return JSON.stringify(echoed);
      return JSON.stringify({
        status: 'unsupported',
        unsupportedReason: '(x + 2)(x - 2) is already factorised. Did you mean to expand it?',
      });
    },
  });

  const result = await tutor.generate({ ...QUESTION, text: 'factorise (x+2)(x−2)' });
  assert.equal(result.status, 'unsupported');
  assert.match(result.reason, /already factorised/);
  assert.equal(calls.length, 2);
  assert.doesNotMatch(calls[0], /finalAnswer repeated the original problem/);
  assert.match(calls[1], /finalAnswer repeated the original problem/);
});

test('generate fails clearly when the model still sends the problem as the answer', async () => {
  const echoed = makePlanRaw({ finalAnswer: 'Solve 3(x - 4) + 5 = 2x + 9' });
  let calls = 0;
  const tutor = new TutorService({
    store: makeStore(),
    callModelImpl: async () => {
      calls += 1;
      return JSON.stringify(echoed);
    },
  });
  await assert.rejects(tutor.generate(QUESTION), (error) => error.message === ECHOED_ANSWER_MESSAGE);
  assert.equal(calls, 2);
});

test('a valid plan is never flagged when the answer is not the question', async () => {
  const tutor = new TutorService({
    store: makeStore(),
    callModelImpl: async () => JSON.stringify(makePlanRaw()),
  });
  const result = await tutor.generate(QUESTION);
  assert.equal(result.status, 'ok');
});

test('generate reports a friendly error when both attempts are unusable', async () => {
  let calls = 0;
  const tutor = new TutorService({
    store: makeStore(),
    callModelImpl: async () => {
      calls += 1;
      return '{"status":"ok","steps":[]}';
    },
  });
  await assert.rejects(tutor.generate(QUESTION), (error) => error.message === UNUSABLE_PLAN_MESSAGE);
  assert.equal(calls, 2);
});

test('generate passes unsupported replies straight through without retrying', async () => {
  let calls = 0;
  const tutor = new TutorService({
    store: makeStore(),
    callModelImpl: async () => {
      calls += 1;
      return JSON.stringify({ status: 'unsupported', unsupportedReason: 'That is a history essay.' });
    },
  });
  const result = await tutor.generate({ ...QUESTION, text: 'Write an essay about Rome.' });
  assert.deepEqual(result, { status: 'unsupported', reason: 'That is a history essay.' });
  assert.equal(calls, 1);
});

test('provider errors are not retried and pass through unchanged', async () => {
  let calls = 0;
  const tutor = new TutorService({
    store: makeStore(),
    callModelImpl: async () => {
      calls += 1;
      throw new Error('The API key was rejected. Check or replace the key in Settings.');
    },
  });
  await assert.rejects(tutor.generate(QUESTION), /API key was rejected/);
  assert.equal(calls, 1);
});

test('input validation covers text, image, length and UK levels', async () => {
  let imageSeen = null;
  let lastUserText = '';
  const tutor = new TutorService({
    store: makeStore(),
    callModelImpl: async (params) => {
      imageSeen = params.image;
      lastUserText = params.userText;
      return JSON.stringify(makePlanRaw());
    },
  });

  await assert.rejects(tutor.generate({ subject: 'maths', level: 'gcse', text: '' }), /Add a problem first/);
  await assert.rejects(tutor.generate({ subject: 'maths', level: 'gcse', text: 'x' }), /a bit more of the problem/);
  await assert.rejects(tutor.generate({ subject: 'maths', level: 'gcse', text: 'x'.repeat(6001) }), /too long/);
  await assert.rejects(
    tutor.generate({ subject: 'maths', level: 'gcse', text: 'x=1', image: { dataUrl: 'data:text/plain;base64,aGVsbG8=' } }),
    /not a supported/,
  );

  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const result = await tutor.generate({ subject: 'physics', level: 'university', text: '', image: { dataUrl: image } });
  assert.equal(result.status, 'ok');
  assert.equal(imageSeen, image);
  assert.match(lastUserText, /Physics/);
  assert.match(lastUserText, /UK university \(introductory undergraduate\)/);

  // Unknown values and old level names fall back to GCSE.
  await tutor.generate({ subject: 'not-a-subject', level: 'not-a-level', text: 'Solve 2x = 6' });
  assert.equal(result.status, 'ok');
  assert.match(lastUserText, /Mathematics/);
  assert.match(lastUserText, /UK GCSE \/ National 5/);
});

test('every UK level passes validation and reaches the prompt', async () => {
  const seen = [];
  const tutor = new TutorService({
    store: makeStore(),
    callModelImpl: async (params) => {
      seen.push(params.userText);
      return JSON.stringify(makePlanRaw());
    },
  });

  for (const [level, label] of Object.entries(LEVEL_LABELS)) {
    assert.equal(validateGenerateInput({ subject: 'maths', level, text: 'Solve 2x = 6' }).level, level);
    await tutor.generate({ subject: 'maths', level, text: 'Solve 2x = 6' });
    assert.ok(seen.at(-1).includes(`Learner level: ${label}`), `prompt is missing the ${level} label`);
  }
  assert.equal(validateGenerateInput({ subject: 'maths', level: 'high', text: 'Solve 2x = 6' }).level, 'gcse');
});

test('steps are graded locally, can be revealed, and unlock the final answer only at the end', async () => {
  const tutor = new TutorService({
    store: makeStore(),
    callModelImpl: async () => JSON.stringify(makePlanRaw()),
  });
  const { plan } = await tutor.generate(QUESTION);

  assert.throws(() => tutor.finish({ planId: plan.planId }), /Finish every step/);
  assert.throws(() => tutor.checkStep({ planId: plan.planId, stepIndex: 0, answer: '   ' }), /Type an answer first/);
  assert.throws(() => tutor.checkStep({ planId: plan.planId, stepIndex: 9, answer: 'x' }), /does not exist/);
  assert.throws(() => tutor.checkStep({ planId: plan.planId, stepIndex: -1, answer: 'x' }), /does not exist/);

  const wrong = tutor.checkStep({ planId: plan.planId, stepIndex: 0, answer: 'x + 7 = 9' });
  assert.equal(wrong.correct, false);
  assert.equal(wrong.explanation, '');
  assert.match(wrong.message, /Not quite yet/);

  const right = tutor.checkStep({ planId: plan.planId, stepIndex: 0, answer: 'x - 7 = 9' });
  assert.equal(right.correct, true);
  assert.match(right.explanation, /3x - 7 = 2x \+ 9/);

  const revealed = tutor.revealStep({ planId: plan.planId, stepIndex: 1 });
  assert.match(revealed.explanation, /Add 7 to both sides/);

  const last = tutor.checkStep({ planId: plan.planId, stepIndex: 2, answer: 'x = 16' });
  assert.equal(last.correct, true);

  const final = tutor.finish({ planId: plan.planId });
  assert.equal(final.finalAnswer, 'x = 16');
  assert.match(final.finalExplanation, /x = 16/);

  tutor.discard({ planId: plan.planId });
  assert.throws(() => tutor.finish({ planId: plan.planId }), /no longer open/);
  assert.throws(() => tutor.checkStep({ planId: 'unknown', stepIndex: 0, answer: '1' }), /no longer open/);
});

test('a session cannot finish with an unsolved and unrevealed step', async () => {
  const tutor = new TutorService({
    store: makeStore(),
    callModelImpl: async () => JSON.stringify(makePlanRaw()),
  });
  const { plan } = await tutor.generate(QUESTION);
  tutor.checkStep({ planId: plan.planId, stepIndex: 0, answer: 'x - 7 = 9' });
  tutor.revealStep({ planId: plan.planId, stepIndex: 1 });
  assert.throws(() => tutor.finish({ planId: plan.planId }), /Finish every step/);
  tutor.revealStep({ planId: plan.planId, stepIndex: 2 });
  assert.equal(tutor.finish({ planId: plan.planId }).finalAnswer, 'x = 16');
});

test('testConnection uses the form values and a simple non-JSON probe', async () => {
  let seen = null;
  const tutor = new TutorService({
    store: makeStore({
      resolveTestConfig: (form) => ({
        presetId: 'custom',
        baseUrl: form.baseUrl,
        model: form.model,
        apiKey: form.apiKey || 'stored-key',
      }),
    }),
    callModelImpl: async (params) => {
      seen = params;
      return 'OK';
    },
  });
  const result = await tutor.testConnection({
    provider: 'custom',
    baseUrl: 'http://localhost:9999/v1',
    model: 'mock-vision',
    apiKey: 'new-key',
  });
  assert.match(result.message, /Connected to Custom endpoint with mock-vision/);
  assert.equal(seen.apiKey, 'new-key');
  assert.equal(seen.baseUrl, 'http://localhost:9999/v1');
  assert.equal(seen.userText, 'Reply with exactly: OK');
  assert.equal(seen.jsonMode, false);
  assert.equal(seen.image, null);
});
