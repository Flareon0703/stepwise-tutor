'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  PlanFormatError,
  extractJson,
  normalizePlan,
  toPublicPlan,
  finalAnswerEchoesProblem,
} = require('../electron/plan.cjs');

function makeRaw(overrides = {}) {
  return {
    status: 'ok',
    title: 'Solve a linear equation',
    topic: 'Linear equations',
    problemSummary: 'Solve 3(x - 4) + 5 = 2x + 9 for x.',
    given: ['3(x - 4) + 5 = 2x + 9'],
    goal: 'Find the value of x.',
    steps: [
      {
        title: 'Collect the x terms',
        instruction: 'Expand the bracket and simplify the left side.',
        question: 'After subtracting 2x from both sides, what equation do you get?',
        hint: 'Expand 3(x - 4) first.',
        answerKind: 'expression',
        choices: [],
        acceptedAnswers: ['x - 7 = 9', 'x-7=9'],
        explanation: 'Expanding gives 3x - 7 = 2x + 9, so x - 7 = 9.',
      },
      {
        title: 'Isolate x',
        instruction: 'Undo the subtraction on the left side.',
        question: 'What number do you add to both sides?',
        hint: 'Look at x - 7.',
        answerKind: 'number',
        choices: [],
        acceptedAnswers: ['7', '7.0'],
        explanation: 'Adding 7 to both sides gives x = 16.',
      },
    ],
    finalAnswer: 'x = 16',
    finalExplanation: 'x - 7 = 9, so x = 16.',
    ...overrides,
  };
}

test('extractJson handles plain, fenced and surrounded JSON', () => {
  assert.deepEqual(extractJson('{"a":1}'), { a: 1 });
  assert.deepEqual(extractJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(extractJson('Here is the plan:\n{"a":"brace } inside","b":2}\nThanks!'), { a: 'brace } inside', b: 2 });
  assert.throws(() => extractJson('no json here'), PlanFormatError);
  assert.throws(() => extractJson('{"a":'), PlanFormatError);
  assert.throws(() => extractJson(''), PlanFormatError);
});

test('normalizePlan accepts a valid plan and fills defaults', () => {
  const result = normalizePlan(makeRaw());
  assert.equal(result.status, 'ok');
  assert.equal(result.plan.steps.length, 2);
  assert.deepEqual(result.plan.steps[0].acceptedAnswers, ['x - 7 = 9', 'x-7=9']);
  assert.equal(result.plan.steps[1].id, 2);
  assert.equal(result.plan.finalAnswer, 'x = 16');
});

test('finalAnswerEchoesProblem catches answers copied from the question', () => {
  assert.equal(finalAnswerEchoesProblem('factorise (x+2)(x−2)', '(x + 2)(x - 2)'), true);
  assert.equal(finalAnswerEchoesProblem('Factorise: (x + 2)(x - 2)', '(x+2)(x-2)'), true);
  assert.equal(finalAnswerEchoesProblem('Expand and simplify (x+1)(x-1)', '(x + 1)(x - 1)'), true);
  assert.equal(finalAnswerEchoesProblem('Solve 2x = 10', '2x = 10'), true);
  assert.equal(finalAnswerEchoesProblem('Factorise 6x + 9', '3(2x + 3)', ['Expression: 6x + 9']), false);
  assert.equal(finalAnswerEchoesProblem('Factorise 6x + 9', '3(2x + 3)', ['6x + 9']), false);
  assert.equal(finalAnswerEchoesProblem('Round 3.14159 to 2 decimal places', '3.14'), false);
  assert.equal(finalAnswerEchoesProblem('Solve 3(x - 4) + 5 = 2x + 9', 'x = 16'), false);
  assert.equal(finalAnswerEchoesProblem('Expand (x+2)(x-2)', 'x² - 4'), false);
  assert.equal(finalAnswerEchoesProblem('factorise (x+2)(x−2)', 'Answer: (x + 2)(x - 2)'), true);
  assert.equal(finalAnswerEchoesProblem('factorise (x+2)(x−2)', 'Final answer: (x + 2)(x - 2)'), true);
  assert.equal(finalAnswerEchoesProblem('factorise (x+2)(x−2)', 'Result: (x + 2)(x - 2)'), true);
  assert.equal(finalAnswerEchoesProblem('factorise (x+2)(x−2)', 'Already factorised: (x + 2)(x - 2)'), true);
  assert.equal(finalAnswerEchoesProblem('factorise (x+2)(x−2)', 'y = (x + 2)(x - 2)'), true);
  assert.equal(finalAnswerEchoesProblem('Make x the subject of y = 2x + 1', 'x = (y - 1)/2'), false);
  assert.equal(finalAnswerEchoesProblem('Expand (x+2)(x-2)', 'y = x² - 4'), false);
  assert.equal(finalAnswerEchoesProblem('What is 2 + 2?', '4'), false);
  assert.equal(finalAnswerEchoesProblem('', ''), false);
  assert.equal(finalAnswerEchoesProblem('Find x', '   '), false);
  // A given fact that is not the final answer must not be flagged.
  assert.equal(finalAnswerEchoesProblem('A car travels 120 km in 2 h. Find its speed.', '60 km/h', ['Distance: 120 km', 'Time: 2 h']), false);
  // The original problem cannot come back as the final answer, even inside a given list.
  assert.equal(finalAnswerEchoesProblem('', '(x + 2)(x - 2)', ['Expression: (x + 2)(x - 2)']), true);
});

test('normalizePlan returns an unsupported marker', () => {
  const result = normalizePlan({ status: 'unsupported', unsupportedReason: 'This is an essay task.' });
  assert.deepEqual(result, { status: 'unsupported', reason: 'This is an essay task.' });
  assert.equal(normalizePlan({ status: 'unsupported' }).status, 'unsupported');
});

test('normalizePlan resolves choice answers by text or letter', () => {
  const raw = makeRaw();
  raw.steps.push({
    title: 'Check the sign',
    instruction: 'Decide what happens to the value.',
    question: 'What happens to x when both sides gain 7?',
    hint: 'Adding makes it larger.',
    answerKind: 'choice',
    choices: ['It increases', 'It decreases'],
    acceptedAnswers: ['A'],
    explanation: 'x goes up by 7.',
  });
  const result = normalizePlan(raw);
  assert.equal(result.status, 'ok');
  assert.deepEqual(result.plan.steps[2].choices, ['It increases', 'It decreases']);
  assert.deepEqual(result.plan.steps[2].acceptedAnswers, ['It increases']);

  const raw2 = makeRaw();
  raw2.steps[0].answerKind = 'choice';
  raw2.steps[0].choices = ['x - 7 = 9', 'x + 7 = 9'];
  raw2.steps[0].acceptedAnswers = ['x - 7=9'];
  const result2 = normalizePlan(raw2);
  assert.deepEqual(result2.plan.steps[0].acceptedAnswers, ['x - 7 = 9']);
});

test('normalizePlan rejects malformed plans', () => {
  const missingAnswers = makeRaw();
  missingAnswers.steps[1].acceptedAnswers = [];
  assert.throws(() => normalizePlan(missingAnswers), PlanFormatError);

  const oneStep = makeRaw();
  oneStep.steps = [oneStep.steps[0]];
  assert.throws(() => normalizePlan(oneStep), PlanFormatError);

  const tooMany = makeRaw();
  tooMany.steps = Array.from({ length: 11 }, () => ({ ...oneStep.steps[0] }));
  assert.throws(() => normalizePlan(tooMany), PlanFormatError);

  const noFinal = makeRaw({ finalAnswer: '' });
  assert.throws(() => normalizePlan(noFinal), PlanFormatError);

  const badChoice = makeRaw();
  badChoice.steps[0].answerKind = 'choice';
  badChoice.steps[0].choices = ['A', 'B'];
  badChoice.steps[0].acceptedAnswers = ['Z'];
  assert.throws(() => normalizePlan(badChoice), PlanFormatError);

  const noQuestion = makeRaw();
  noQuestion.steps[0].question = '';
  assert.throws(() => normalizePlan(noQuestion), PlanFormatError);
});

test('toPublicPlan removes every answer and explanation field', () => {
  const { plan } = normalizePlan(makeRaw());
  const publicPlan = toPublicPlan(plan);
  const serialised = JSON.stringify(publicPlan);

  assert.equal(publicPlan.finalAnswer, undefined);
  assert.equal(publicPlan.finalExplanation, undefined);
  assert.equal(publicPlan.steps[0].acceptedAnswers, undefined);
  assert.equal(publicPlan.steps[0].explanation, undefined);
  assert.equal(serialised.includes('acceptedAnswers'), false);
  assert.equal(serialised.includes('finalAnswer'), false);
  assert.equal(serialised.includes('"explanation"'), false);
  assert.equal(publicPlan.steps[0].question, plan.steps[0].question);
  assert.equal(publicPlan.steps[0].hint, plan.steps[0].hint);
});
