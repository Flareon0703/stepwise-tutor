'use strict';

const crypto = require('node:crypto');
const { callModel, getPreset, parseImage } = require('./providers.cjs');
const { LEVEL_LABELS, DEFAULT_LEVEL, buildSystemPrompt, buildUserPrompt } = require('./prompts.cjs');
const {
  PlanFormatError,
  extractJson,
  normalizePlan,
  toPublicPlan,
  finalAnswerEchoesProblem,
} = require('./plan.cjs');
const { checkAnswer } = require('./grader.cjs');

const SUBJECTS = new Set(['maths', 'physics', 'chemistry', 'science']);
const LEVELS = new Set(Object.keys(LEVEL_LABELS));
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_SESSIONS = 30;
const UNUSABLE_PLAN_MESSAGE =
  'The model returned an unusable plan. Try again, or choose a stronger vision model in Settings.';
const ECHOED_ANSWER_MESSAGE =
  'The AI repeated the question as the final answer, so these steps were not shown. Try again, or reword the problem.';

function validateGenerateInput(input) {
  if (!input || typeof input !== 'object') throw new Error('Add a problem first.');

  const subject = SUBJECTS.has(input.subject) ? input.subject : 'maths';
  const level = LEVELS.has(input.level) ? input.level : DEFAULT_LEVEL;
  const text = String(input.text ?? '').replace(/\0/g, '').trim();
  if (text.length > 6000) throw new Error('That problem is too long. Shorten it to 6,000 characters.');

  let image = null;
  if (input.image) {
    const dataUrl = typeof input.image === 'string' ? input.image : input.image.dataUrl;
    image = parseImage({ dataUrl }).dataUrl;
  }

  if (!text && !image) throw new Error('Add a problem first. Type it or attach an image.');
  if (!image && text.length < 3) throw new Error('Add a bit more of the problem so the tutor can understand it.');

  return { subject, level, text, image };
}

class TutorService {
  constructor({ store, callModelImpl = callModel }) {
    this.store = store;
    this.callModelImpl = callModelImpl;
    this.sessions = new Map();
  }

  pruneSessions() {
    const now = Date.now();
    for (const [planId, session] of this.sessions) {
      if (now - session.createdAt > SESSION_TTL_MS) this.sessions.delete(planId);
    }
    while (this.sessions.size > MAX_SESSIONS) {
      const oldest = this.sessions.keys().next().value;
      this.sessions.delete(oldest);
    }
  }

  getSession(planId) {
    if (typeof planId !== 'string' || !planId) throw new Error('This problem is no longer open.');
    const session = this.sessions.get(planId);
    if (!session) throw new Error('This problem is no longer open. Start a new problem.');
    return session;
  }

  stepIndex(session, rawIndex) {
    const index = Number(rawIndex);
    if (!Number.isInteger(index) || index < 0 || index >= session.plan.steps.length) {
      throw new Error('That step does not exist.');
    }
    return index;
  }

  async generate(input) {
    const clean = validateGenerateInput(input);
    const config = this.store.getRuntimeConfig();
    const system = buildSystemPrompt();

    let retry = '';
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const rawText = await this.callModelImpl({
        presetId: config.presetId,
        baseUrl: config.baseUrl,
        model: config.model,
        apiKey: config.apiKey,
        system,
        userText: buildUserPrompt(clean, retry),
        image: clean.image,
        jsonMode: true,
      });

      let result;
      try {
        result = normalizePlan(extractJson(rawText));
      } catch (error) {
        if (error instanceof PlanFormatError && attempt === 0) {
          retry = 'format';
          continue;
        }
        if (error instanceof PlanFormatError) throw new Error(UNUSABLE_PLAN_MESSAGE);
        throw error;
      }

      if (result.status === 'unsupported') {
        return { status: 'unsupported', reason: result.reason };
      }

      // Reject a plan whose "final answer" is just the question written again.
      if (finalAnswerEchoesProblem(clean.text, result.plan.finalAnswer, result.plan.given)) {
        if (attempt === 0) {
          retry = 'echo';
          continue;
        }
        throw new Error(ECHOED_ANSWER_MESSAGE);
      }

      this.pruneSessions();
      const planId = crypto.randomUUID();
      this.sessions.set(planId, {
        plan: result.plan,
        solved: new Set(),
        revealed: new Set(),
        createdAt: Date.now(),
      });
      return { status: 'ok', plan: { planId, ...toPublicPlan(result.plan) } };
    }

    throw new Error(UNUSABLE_PLAN_MESSAGE);
  }

  checkStep({ planId, stepIndex, answer } = {}) {
    const session = this.getSession(planId);
    const index = this.stepIndex(session, stepIndex);
    if (typeof answer !== 'string' || !answer.trim()) throw new Error('Type an answer first.');

    const step = session.plan.steps[index];
    const correct = checkAnswer({
      answer,
      acceptedAnswers: step.acceptedAnswers,
      answerKind: step.answerKind,
    });

    if (correct) {
      session.solved.add(index);
      session.revealed.delete(index);
      return { correct: true, message: 'Correct.', explanation: step.explanation };
    }

    return {
      correct: false,
      explanation: '',
      message:
        step.answerKind === 'text'
          ? 'Not quite yet. Try a different wording, or open a hint.'
          : 'Not quite yet. Check your working, or open a hint.',
    };
  }

  revealStep({ planId, stepIndex } = {}) {
    const session = this.getSession(planId);
    const index = this.stepIndex(session, stepIndex);
    const step = session.plan.steps[index];
    session.revealed.add(index);
    return { explanation: step.explanation };
  }

  finish({ planId } = {}) {
    const session = this.getSession(planId);
    const complete = session.plan.steps.every((_, index) => session.solved.has(index) || session.revealed.has(index));
    if (!complete) throw new Error('Finish every step before opening the final answer.');
    return {
      finalAnswer: session.plan.finalAnswer,
      finalExplanation: session.plan.finalExplanation,
    };
  }

  discard({ planId } = {}) {
    if (typeof planId === 'string') this.sessions.delete(planId);
    return { discarded: true };
  }

  async testConnection(form) {
    const target = this.store.resolveTestConfig(form || {});
    const preset = getPreset(target.presetId);
    await this.callModelImpl({
      presetId: target.presetId,
      baseUrl: target.baseUrl,
      model: target.model,
      apiKey: target.apiKey,
      system: 'You are a connection tester. Follow the instruction exactly and do not add anything else.',
      userText: 'Reply with exactly: OK',
      image: null,
      jsonMode: false,
    });
    return { message: `Connected to ${preset.name} with ${target.model}.` };
  }
}

module.exports = { TutorService, validateGenerateInput, UNUSABLE_PLAN_MESSAGE, ECHOED_ANSWER_MESSAGE };
