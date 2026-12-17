'use strict';

class PlanFormatError extends Error {
  constructor(message) {
    super(message);
    this.name = 'PlanFormatError';
  }
}

const ANSWER_KINDS = new Set(['number', 'expression', 'text', 'choice']);

function extractJson(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new PlanFormatError('The model returned an empty reply.');
  }
  let text = rawText.replace(/^\uFEFF/, '').trim();

  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  if (fenced) text = fenced[1].trim();

  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf('{');
    if (start < 0) throw new PlanFormatError('The model reply did not contain JSON.');
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < text.length; i += 1) {
      const char = text[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === '"') inString = false;
        continue;
      }
      if (char === '"') inString = true;
      else if (char === '{') depth += 1;
      else if (char === '}') {
        depth -= 1;
        if (depth === 0) {
          try {
            return JSON.parse(text.slice(start, i + 1));
          } catch {
            throw new PlanFormatError('The model reply contained invalid JSON.');
          }
        }
      }
    }
    throw new PlanFormatError('The model reply contained incomplete JSON.');
  }
}

function asText(value, fallback = '') {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return fallback;
}

function asTextList(value) {
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === 'string' || typeof item === 'number' ? String(item).trim() : ''))
      .filter(Boolean);
  }
  if (typeof value === 'string' && value.trim()) return [value.trim()];
  return [];
}

function compact(value) {
  return asText(value).toLowerCase().replace(/\s+/g, '');
}

const { normalizeText } = require('./grader.cjs');

const INSTRUCTION_WORDS = new Set([
  'a', 'already', 'an', 'and', 'answer', 'are', 'as', 'below', 'by', 'calculate', 'can', 'change',
  'check', 'complete', 'completely', 'compute', 'convert', 'correctly', 'could', 'determine',
  'differentiate', 'divide', 'down', 'equation', 'evaluate', 'expand', 'expanded', 'expression',
  'factorise', 'factorised', 'factorize', 'factorized', 'final', 'find', 'following', 'for', 'form',
  'fraction', 'fully', 'further', 'give', 'help', 'in', 'integrate', 'into', 'is', 'it', 'its', 'kindly',
  'me', 'multiply', 'of', 'out', 'please', 'problem', 'prove', 'question', 'result', 'round', 'show',
  'simplified', 'simplify', 'so', 'solve', 'state', 'that', 'the', 'then', 'these', 'this', 'to', 'value',
  'what', "what's", 'whats', 'work', 'write', 'you',
]);

// Reduce a maths statement to its bare symbols so a restated problem can be spotted.
function bareMaths(value) {
  return normalizeText(value)
    .split(/\s+/)
    .filter((word) => {
      const key = word.replace(/[^a-z0-9']/g, '');
      return key.length === 0 || !INSTRUCTION_WORDS.has(key);
    })
    .join('')
    .replace(/[.,;:!?]+$/g, '');
}

function answerForms(finalAnswer) {
  const whole = bareMaths(finalAnswer);
  const forms = new Set(whole ? [whole] : []);
  // "y = (x + 2)(x - 2)" is still an echo when the right side is the question.
  const assignment = /^[a-z](?:\([a-z]\))?=(.+)$/.exec(whole);
  if (assignment) forms.add(assignment[1]);
  return [...forms].filter((form) => form && /[0-9a-z]/i.test(form));
}

// True when the final answer is only the question (or a given fact) written again.
function finalAnswerEchoesProblem(problemText, finalAnswer, given = []) {
  const answers = answerForms(finalAnswer);
  if (answers.length === 0) return false;
  const sources = [problemText, ...(Array.isArray(given) ? given : [])];
  return sources.some((source) => {
    const form = bareMaths(source);
    if (!form) return false;
    return answers.some((answer) => answer === form);
  });
}

function resolveChoiceAnswers(acceptedAnswers, choices) {
  const resolved = [];
  for (const answer of acceptedAnswers) {
    const normalized = compact(answer);
    const direct = choices.find((choice) => compact(choice) === normalized);
    if (direct) {
      resolved.push(direct);
      continue;
    }
    const letterMatch = /^([a-z])(?:[).:\-])?$/.exec(normalized);
    if (letterMatch) {
      const index = letterMatch[1].charCodeAt(0) - 97;
      if (index >= 0 && index < choices.length) resolved.push(choices[index]);
      continue;
    }
    if (normalized.length >= 2) {
      const contained = choices.find((choice) => {
        const c = compact(choice);
        return c === normalized || c.includes(normalized) || normalized.includes(c);
      });
      if (contained) resolved.push(contained);
    }
  }
  return [...new Set(resolved)];
}

function normalizeStep(raw, index) {
  if (!raw || typeof raw !== 'object') throw new PlanFormatError(`Step ${index + 1} is not an object.`);

  const question = asText(raw.question);
  const instruction = asText(raw.instruction) || question;
  if (!question) throw new PlanFormatError(`Step ${index + 1} is missing a question.`);
  if (!instruction) throw new PlanFormatError(`Step ${index + 1} is missing an instruction.`);

  const rawKind = asText(raw.answerKind).toLowerCase();
  let choices = asTextList(raw.choices);
  choices = [...new Set(choices)];

  let acceptedAnswers = asTextList(raw.acceptedAnswers);
  let answerKind = ANSWER_KINDS.has(rawKind) ? rawKind : '';
  if (!answerKind) {
    if (choices.length >= 2 && acceptedAnswers.length) answerKind = 'choice';
    else if (acceptedAnswers.length && acceptedAnswers.every((a) => Number.isFinite(Number(a)))) answerKind = 'number';
    else answerKind = 'expression';
  }

  if (answerKind === 'choice') {
    if (choices.length < 2 || choices.length > 6) {
      throw new PlanFormatError(`Step ${index + 1} needs 2 to 6 choices.`);
    }
    acceptedAnswers = resolveChoiceAnswers(acceptedAnswers, choices);
    if (!acceptedAnswers.length) {
      throw new PlanFormatError(`Step ${index + 1} has no accepted answer that matches its choices.`);
    }
  } else {
    choices = [];
    acceptedAnswers = acceptedAnswers.slice(0, 12);
    if (!acceptedAnswers.length) throw new PlanFormatError(`Step ${index + 1} is missing accepted answers.`);
  }

  const title = asText(raw.title) || `Step ${index + 1}`;
  const hint = asText(raw.hint) || 'Break the step into smaller parts and check what you already know.';
  const explanation = asText(raw.explanation) || 'That is the correct result for this step.';

  return {
    id: index + 1,
    title,
    instruction,
    question,
    hint,
    answerKind,
    choices: answerKind === 'choice' ? choices : undefined,
    acceptedAnswers,
    explanation,
  };
}

/**
 * Returns either { status: 'unsupported', reason } or { status: 'ok', plan }.
 * Throws PlanFormatError when a supposedly valid plan is malformed.
 */
function normalizePlan(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new PlanFormatError('The model reply was not a JSON object.');
  }

  const status = asText(raw.status).toLowerCase();
  if (status === 'unsupported' || status === 'out_of_scope') {
    return {
      status: 'unsupported',
      reason:
        asText(raw.unsupportedReason) ||
        asText(raw.reason) ||
        'StepWise only works with maths and science calculations.',
    };
  }

  if (!Array.isArray(raw.steps) || raw.steps.length === 0) {
    throw new PlanFormatError('The plan has no steps.');
  }
  if (raw.steps.length < 2) throw new PlanFormatError('The plan needs at least two steps.');
  if (raw.steps.length > 10) throw new PlanFormatError('The plan has too many steps.');

  const steps = raw.steps.map(normalizeStep);
  const finalAnswer = asText(raw.finalAnswer);
  if (!finalAnswer) throw new PlanFormatError('The plan is missing the final answer.');

  const given = asTextList(raw.given).slice(0, 10);
  const plan = {
    title: asText(raw.title) || 'Guided problem',
    topic: asText(raw.topic) || 'Maths & science',
    problemSummary: asText(raw.problemSummary) || '',
    given,
    goal: asText(raw.goal) || '',
    steps,
    finalAnswer,
    finalExplanation: asText(raw.finalExplanation) || 'Review the steps above to see how each part fits together.',
  };
  return { status: 'ok', plan };
}

function toPublicPlan(plan) {
  return {
    title: plan.title,
    topic: plan.topic,
    problemSummary: plan.problemSummary,
    given: [...plan.given],
    goal: plan.goal,
    steps: plan.steps.map((step) => ({
      id: step.id,
      title: step.title,
      instruction: step.instruction,
      question: step.question,
      hint: step.hint,
      answerKind: step.answerKind,
      choices: step.choices ? [...step.choices] : undefined,
    })),
  };
}

module.exports = {
  PlanFormatError,
  extractJson,
  normalizePlan,
  toPublicPlan,
  resolveChoiceAnswers,
  finalAnswerEchoesProblem,
};
