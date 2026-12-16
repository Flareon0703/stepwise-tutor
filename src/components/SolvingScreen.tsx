import { useRef, useState } from 'react';
import { errorMessage } from '../lib/errors';
import { SUBJECT_LABELS } from '../lib/labels';
import type { FinalResult, ProblemSource, PublicPlan } from '../types';
import {
  IconAlert,
  IconArrowLeft,
  IconArrowRight,
  IconBulb,
  IconCheck,
  IconEye,
  IconInfo,
  IconLock,
  IconSpark,
} from './Icons';

interface SolvingScreenProps {
  plan: PublicPlan;
  source: ProblemSource;
  onExit: () => void;
  onNewProblem: () => void;
}

interface StepResult {
  outcome: 'correct' | 'revealed';
  explanation: string;
}

interface Feedback {
  kind: 'wrong' | 'error';
  message: string;
}

export function SolvingScreen({ plan, source, onExit, onNewProblem }: SolvingScreenProps) {
  const steps = plan.steps;
  const lastIndex = steps.length - 1;

  const [index, setIndex] = useState(0);
  const [maxVisited, setMaxVisited] = useState(0);
  const [results, setResults] = useState<Partial<Record<number, StepResult>>>({});
  const [answer, setAnswer] = useState('');
  const [selectedChoice, setSelectedChoice] = useState('');
  const [hintShown, setHintShown] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [checking, setChecking] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [actionError, setActionError] = useState('');
  const [finalData, setFinalData] = useState<FinalResult | null>(null);
  const [showResult, setShowResult] = useState(false);

  const answerRef = useRef<HTMLInputElement>(null);

  const step = steps[index];
  const result = results[index];
  const completedCount = steps.filter((_, i) => Boolean(results[i])).length;
  const revealedCount = steps.filter((_, i) => results[i]?.outcome === 'revealed').length;
  const busy = checking || revealing || finishing;

  const resetForStep = (next: number) => {
    setIndex(next);
    setAnswer('');
    setSelectedChoice('');
    setHintShown(false);
    setAttempts(0);
    setFeedback(null);
    setActionError('');
  };

  const openStep = (next: number) => {
    if (next < 0 || next > lastIndex || next > maxVisited) return;
    setShowResult(false);
    resetForStep(next);
  };

  const handleNext = () => {
    if (index >= lastIndex) return;
    const next = index + 1;
    setMaxVisited((current) => Math.max(current, next));
    resetForStep(next);
  };

  const focusAnswer = () => {
    window.setTimeout(() => {
      const input = answerRef.current;
      if (!input) return;
      input.focus();
      const end = input.value.length;
      input.setSelectionRange(end, end);
    }, 0);
  };

  const handleCheck = async () => {
    if (busy || result) return;

    const submitted = step.answerKind === 'choice' ? selectedChoice : answer.trim();
    if (!submitted) {
      setFeedback({
        kind: 'error',
        message: step.answerKind === 'choice' ? 'Choose an answer first.' : 'Type an answer first.',
      });
      if (step.answerKind !== 'choice') focusAnswer();
      return;
    }

    setChecking(true);
    setFeedback(null);
    setActionError('');
    try {
      const response = await window.stepwise.checkStep({
        planId: plan.planId,
        stepIndex: index,
        answer: submitted,
      });
      if (response.correct) {
        setResults((previous) => ({
          ...previous,
          [index]: { outcome: 'correct', explanation: response.explanation || 'That is the correct result for this step.' },
        }));
        setFeedback(null);
        setHintShown(false);
      } else {
        const nextAttempts = attempts + 1;
        setAttempts(nextAttempts);
        setFeedback({
          kind: 'wrong',
          message: response.message || 'Not quite yet. Check your working, or open a hint.',
        });
        if (nextAttempts >= 2) setHintShown(true);
        if (step.answerKind !== 'choice') focusAnswer();
      }
    } catch (error) {
      setFeedback({ kind: 'error', message: errorMessage(error) });
    } finally {
      setChecking(false);
    }
  };

  const handleReveal = async () => {
    if (busy || result) return;
    setRevealing(true);
    setFeedback(null);
    setActionError('');
    try {
      const response = await window.stepwise.revealStep({ planId: plan.planId, stepIndex: index });
      setResults((previous) => ({
        ...previous,
        [index]: {
          outcome: 'revealed',
          explanation: response.explanation || 'This step sets up the next part of the solution.',
        },
      }));
      setHintShown(false);
    } catch (error) {
      setActionError(errorMessage(error));
    } finally {
      setRevealing(false);
    }
  };

  const openFinal = async () => {
    if (finishing) return;
    setActionError('');
    if (finalData) {
      setShowResult(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setFinishing(true);
    try {
      const response = await window.stepwise.finish(plan.planId);
      setFinalData(response);
      setShowResult(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      setActionError(errorMessage(error));
    } finally {
      setFinishing(false);
    }
  };

  const handleReview = () => {
    if (!finalData) return;
    resetForStep(lastIndex);
    setShowResult(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExit = () => {
    if (completedCount > 0 && !finalData) {
      const leave = window.confirm('Leave this problem? Your progress will be lost.');
      if (!leave) return;
    }
    onExit();
  };

  const progressLabel = showResult ? 'All steps complete' : `Step ${index + 1} of ${steps.length}`;

  return (
    <div className="solve-wrap">
      <button type="button" className="back-link" onClick={handleExit}>
        <IconArrowLeft size={16} /> All problems
      </button>

      <div className="solve-grid">
        <aside className="side-stack">
          <section className="panel problem-panel" aria-label="Original problem">
            <div className="panel-head">
              <span className="panel-kicker">Your problem</span>
              <span className="subject-chip">{SUBJECT_LABELS[source.subject]}</span>
            </div>
            {source.mode === 'image' && source.imageDataUrl ? (
              <div className="source-image">
                <img src={source.imageDataUrl} alt="Problem you uploaded" />
              </div>
            ) : (
              <p className="source-text">{source.text || plan.problemSummary}</p>
            )}
            {plan.given.length > 0 && (
              <div className="given-block">
                <span className="mini-label">What we know</span>
                <ul className="given-list">
                  {plan.given.slice(0, 5).map((item, itemIndex) => (
                    <li key={itemIndex}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
            {plan.goal && (
              <div className="goal-block">
                <span className="mini-label">Goal</span>
                <p>{plan.goal}</p>
              </div>
            )}
          </section>

          <section className="panel roadmap-panel" aria-label="Step path">
            <div className="panel-head">
              <span className="panel-kicker">Your path</span>
              <span className="roadmap-count">{completedCount} of {steps.length} done</span>
            </div>
            <ol className="roadmap">
              {steps.map((item, itemIndex) => {
                const itemResult = results[itemIndex];
                const isCurrent = itemIndex === index && !showResult;
                const locked = itemIndex > maxVisited;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={[
                        'roadmap-item',
                        isCurrent ? 'is-current' : '',
                        itemResult ? 'is-done' : '',
                        itemResult?.outcome === 'revealed' ? 'is-revealed' : '',
                        locked ? 'is-locked' : '',
                      ].join(' ')}
                      disabled={locked}
                      aria-current={isCurrent ? 'step' : undefined}
                      onClick={() => openStep(itemIndex)}
                    >
                      <span className="roadmap-marker">
                        {itemResult ? (
                          itemResult.outcome === 'revealed' ? <IconEye size={14} /> : <IconCheck size={15} />
                        ) : (
                          itemIndex + 1
                        )}
                      </span>
                      <span className="roadmap-copy">
                        <span className="roadmap-kicker">
                          Step {itemIndex + 1}{itemResult?.outcome === 'revealed' ? ' · viewed' : ''}
                        </span>
                        <span className="roadmap-title">{item.title}</span>
                      </span>
                      {isCurrent && <span className="roadmap-now">Now</span>}
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        </aside>

        <section className="main-col">
          <div className="progress-head">
            <span className="progress-label">{progressLabel}</span>
            <span className="progress-count">{completedCount} of {steps.length} steps done</span>
          </div>
          <div className="progress-segments" aria-hidden="true">
            {steps.map((item, itemIndex) => (
              <span
                key={item.id}
                className={[
                  'progress-seg',
                  results[itemIndex] ? 'is-done' : '',
                  itemIndex === index && !results[itemIndex] && !showResult ? 'is-active' : '',
                ].join(' ')}
              />
            ))}
          </div>

          {actionError && (
            <div className="notice notice-error inline-notice" role="alert">
              <span className="notice-icon"><IconAlert size={19} /></span>
              <div className="notice-copy">
                <strong>Something did not go through</strong>
                <p>{actionError}</p>
              </div>
            </div>
          )}

          {showResult && finalData ? (
            <article className="result-card" aria-labelledby="result-title">
              <div className="result-burst" aria-hidden="true">
                <span className="burst-dot burst-dot-1" />
                <span className="burst-dot burst-dot-2" />
                <span className="burst-dot burst-dot-3" />
                <span className="burst-star"><IconSpark size={38} /></span>
              </div>
              <p className="result-eyebrow"><IconSpark size={15} /> Path complete</p>
              <h1 id="result-title">You worked it out.</h1>
              <p className="result-lede">
                You moved through all {steps.length} steps and unlocked the final answer.
                {revealedCount > 0
                  ? ` You viewed the method on ${revealedCount} ${revealedCount === 1 ? 'step' : 'steps'} — try ${revealedCount === 1 ? 'that one' : 'those'} again later to make it stick.`
                  : ' You reached every step yourself. That is how it sticks.'}
              </p>

              <div className="final-answer-box">
                <span className="final-label">Final answer</span>
                <div className="final-answer">{finalData.finalAnswer}</div>
              </div>

              <div className="final-why">
                <h2>Why it works</h2>
                <p>{finalData.finalExplanation}</p>
              </div>

              <div className="result-actions">
                <button type="button" className="btn btn-primary" onClick={onNewProblem}>
                  Try a new problem <IconArrowRight size={18} />
                </button>
                <button type="button" className="btn btn-secondary" onClick={handleReview}>
                  Review the steps
                </button>
              </div>
              <p className="result-foot"><IconLock size={13} /> The final answer unlocks after you finish the path.</p>
            </article>
          ) : (
            <article className="step-card" key={index} aria-labelledby="step-title">
              <div className="step-topline">
                <span className="step-counter">Step {index + 1} of {steps.length}</span>
                {plan.topic && <span className="topic-pill">{plan.topic}</span>}
              </div>
              <h1 className="step-title" id="step-title">{step.title}</h1>
              <p className="step-instruction">{step.instruction}</p>

              <div className="question-box">
                <span className="question-label">Your turn</span>
                <p>{step.question}</p>
              </div>

              {!result ? (
                <>
                  {step.answerKind === 'choice' && step.choices ? (
                    <div className="choices" role="group" aria-label="Answer choices">
                      {step.choices.map((choice, choiceIndex) => (
                        <button
                          key={choice}
                          type="button"
                          className={`choice ${selectedChoice === choice ? 'is-selected' : ''}`}
                          aria-pressed={selectedChoice === choice}
                          onClick={() => {
                            setSelectedChoice(choice);
                            setFeedback(null);
                          }}
                        >
                          <span className="choice-letter">{String.fromCharCode(65 + choiceIndex)}</span>
                          <span>{choice}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="answer-wrap">
                      <input
                        ref={answerRef}
                        className={`answer-input ${step.answerKind === 'text' ? 'is-text' : 'is-math'}`}
                        type="text"
                        value={answer}
                        onChange={(event) => {
                          setAnswer(event.target.value);
                          if (feedback) setFeedback(null);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            void handleCheck();
                          }
                        }}
                        placeholder={
                          step.answerKind === 'number'
                            ? 'Type the number or value…'
                            : step.answerKind === 'expression'
                              ? 'Type the expression or equation…'
                              : 'Type your answer…'
                        }
                        aria-label="Your answer"
                        autoComplete="off"
                        autoCapitalize="off"
                        spellCheck={false}
                        autoFocus
                      />
                      {step.answerKind !== 'text' && <span className="input-hint">Enter ↵ to check</span>}
                    </div>
                  )}

                  {feedback && (
                    <div
                      className={`feedback feedback-${feedback.kind}`}
                      role={feedback.kind === 'error' ? 'alert' : 'status'}
                    >
                      <span className="feedback-icon">
                        {feedback.kind === 'wrong' ? <IconInfo size={19} /> : <IconAlert size={19} />}
                      </span>
                      <div>
                        <strong>{feedback.kind === 'wrong' ? 'Not quite yet' : 'Could not check that'}</strong>
                        <p>{feedback.message}</p>
                      </div>
                    </div>
                  )}

                  {hintShown && (
                    <div className="hint-panel" role="status">
                      <span className="hint-icon"><IconBulb size={21} /></span>
                      <div>
                        <span className="hint-label">Hint</span>
                        <p>{step.hint}</p>
                      </div>
                    </div>
                  )}

                  <div className="step-controls">
                    <button
                      type="button"
                      className="btn btn-primary check-btn"
                      onClick={() => void handleCheck()}
                      disabled={busy}
                    >
                      {checking ? <><span className="spinner small" /> Checking…</> : 'Check my answer'}
                    </button>
                    <div className="helper-actions">
                      <button
                        type="button"
                        className="text-action"
                        onClick={() => setHintShown((visible) => !visible)}
                        aria-expanded={hintShown}
                        disabled={busy}
                      >
                        <IconBulb size={16} /> {hintShown ? 'Hide hint' : 'Need a hint?'}
                      </button>
                      <button
                        type="button"
                        className="text-action"
                        onClick={() => void handleReveal()}
                        disabled={busy}
                      >
                        <IconEye size={16} /> {revealing ? 'Opening…' : 'Show me how'}
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className={`result-note-panel ${result.outcome === 'correct' ? 'is-correct' : 'is-revealed'}`} role="status">
                    <div className="result-note-head">
                      <span className="result-note-icon">
                        {result.outcome === 'correct' ? <IconCheck size={18} /> : <IconEye size={18} />}
                      </span>
                      <strong>{result.outcome === 'correct' ? 'Correct — nicely done.' : 'Here is how that step works.'}</strong>
                    </div>
                    <p className="result-explanation">{result.explanation}</p>
                  </div>

                  <div className="step-next-row">
                    <span className="next-note">
                      {index < lastIndex
                        ? result.outcome === 'correct'
                          ? 'Step complete. Keep going.'
                          : 'Step viewed. Keep going.'
                        : 'That was the last step.'}
                    </span>
                    {index < lastIndex ? (
                      <button type="button" className="btn btn-primary" onClick={handleNext}>
                        Next step <IconArrowRight size={18} />
                      </button>
                    ) : (
                      <button type="button" className="btn btn-primary" onClick={() => void openFinal()} disabled={finishing}>
                        {finishing ? <><span className="spinner small" /> Opening…</> : finalData ? 'View final answer' : 'See final answer'}
                        <IconArrowRight size={18} />
                      </button>
                    )}
                  </div>
                </>
              )}
            </article>
          )}

          <p className="solve-footnote">
            <IconLock size={13} /> Answer checks run on this PC. The AI only sees the problem you submitted, not your attempts.
          </p>
        </section>
      </div>
    </div>
  );
}
