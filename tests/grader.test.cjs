'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { checkAnswer, normalizeText } = require('../electron/grader.cjs');

function check(answer, acceptedAnswers, answerKind = 'expression') {
  return checkAnswer({ answer, acceptedAnswers, answerKind });
}

test('numbers accept fractions, decimals, percentages and equivalent forms', () => {
  assert.equal(check('0.5', ['1/2'], 'number'), true);
  assert.equal(check('50%', ['0.5'], 'number'), true);
  assert.equal(check('4.0', ['4'], 'number'), true);
  assert.equal(check('1,200', ['1200'], 'number'), true);
  assert.equal(check('3.15', ['3.14'], 'number'), false);
  assert.equal(check('', ['4'], 'number'), false);
});

test('assignments are accepted with or without the variable', () => {
  assert.equal(check('x = 5', ['5'], 'number'), true);
  assert.equal(check('5', ['x = 5'], 'number'), true);
  assert.equal(check('x = 1/2', ['0.5'], 'number'), true);
  assert.equal(check('x = 4', ['x = 3'], 'expression'), false);
});

test('equivalent expressions and equations are accepted', () => {
  assert.equal(check('x^2 + 2x + 1', ['(x + 1)^2'], 'expression'), true);
  assert.equal(check('2(x + 3)', ['2x + 6'], 'expression'), true);
  assert.equal(check('2(x + 1)', ['2x + 1'], 'expression'), false);
  assert.equal(check('2x = 6', ['x = 3'], 'expression'), true);
  assert.equal(check('2x + 4 = 10', ['x = 3'], 'expression'), true);
  assert.equal(check('x + 4 = 10', ['x = 3'], 'expression'), false);
  assert.equal(check('x^2 = 9', ['x = 3'], 'expression'), false);
});

test('LaTeX, unicode maths and superscripts are normalised', () => {
  assert.equal(normalizeText('\\frac{3}{4}'), '((3)/(4))');
  assert.equal(check('\\frac{3}{4}', ['0.75'], 'number'), true);
  assert.equal(check('x² + 2x + 1', ['(x+1)^2'], 'expression'), true);
  assert.equal(check('10⁻³', ['0.001'], 'number'), true);
  assert.equal(check('2 × 3', ['6'], 'number'), true);
  assert.equal(check('9.8 N', ['9.8N'], 'expression'), true);
  assert.equal(check('9.8 kg', ['9.8 N'], 'expression'), false);
});

test('text answers allow short phrase variants', () => {
  assert.equal(check('Subtract 5 from both sides', ['subtract 5'], 'text'), true);
  assert.equal(check('divide both sides by 3', ['Divide both sides by 3'], 'text'), true);
  assert.equal(check('add 3', ['subtract 5'], 'text'), false);
  assert.equal(check('No', ['yes'], 'text'), false);
});

test('choice answers match the chosen text', () => {
  assert.equal(check('Momentum stays the same', ['Momentum stays the same', 'It is unchanged'], 'choice'), true);
  assert.equal(check('Momentum doubles', ['Momentum stays the same'], 'choice'), false);
});

test('unsafe or malformed expressions are rejected without throwing', () => {
  assert.equal(check('2; process.exit()', ['2'], 'number'), false);
  assert.equal(check('import("fs")', ['2'], 'number'), false);
  assert.equal(check('x =', ['x'], 'expression'), false);
  assert.equal(check('((((', ['1'], 'number'), false);
  assert.equal(check('9'.repeat(200), ['9'], 'number'), false);
  assert.equal(check('answer', [], 'text'), false);
});
