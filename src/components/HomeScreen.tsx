import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, KeyboardEvent } from 'react';
import { EXAMPLES } from '../lib/examples';
import { errorMessage } from '../lib/errors';
import { prepareImage, type PreparedImage } from '../lib/image';
import { LEVEL_LABELS, SUBJECT_LABELS } from '../lib/labels';
import type { GenerateInput, Level, PublicSettings, Subject } from '../types';
import {
  IconAlert,
  IconArrowRight,
  IconChevronDown,
  IconClose,
  IconFileText,
  IconGear,
  IconImage,
  IconInfo,
  IconLock,
  IconRotate,
  IconShield,
  IconSpark,
  IconText,
  IconUpload,
} from './Icons';

export type GenerateOutcome =
  | { status: 'started' }
  | { status: 'unsupported' | 'error'; reason: string };

interface HomeScreenProps {
  settings: PublicSettings;
  onOpenSettings: () => void;
  onGenerate: (input: GenerateInput) => Promise<GenerateOutcome>;
}

interface Notice {
  kind: 'error' | 'unsupported';
  title: string;
  message: string;
}

const SUBJECT_OPTIONS: { id: Subject; label: string }[] = [
  { id: 'maths', label: 'Maths' },
  { id: 'physics', label: 'Physics' },
  { id: 'chemistry', label: 'Chemistry' },
  { id: 'science', label: 'Other science' },
];

const LEVEL_OPTIONS: Level[] = ['middle', 'high', 'intro'];

const GENERATING_TIPS = [
  'Reading the problem carefully — numbers, units, and what is being asked.',
  'Planning a path of small questions instead of handing over the answer.',
  'Writing hints that nudge you forward without giving the result away.',
  'Checking that each step builds on the one before it.',
];

function shortFileName(name: string): string {
  if (name.length <= 28) return name;
  const dot = name.lastIndexOf('.');
  const extension = dot > 0 ? name.slice(dot) : '';
  return `${name.slice(0, 26 - extension.length)}…${extension}`;
}

function GeneratingView({
  subject,
  level,
  hasImage,
}: {
  subject: Subject;
  level: Level;
  hasImage: boolean;
}) {
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTipIndex((current) => (current + 1) % GENERATING_TIPS.length);
    }, 3200);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="generating" aria-live="polite">
      <div className="generating-art" aria-hidden="true">
        <span className="gen-block gen-block-1" />
        <span className="gen-block gen-block-2" />
        <span className="gen-block gen-block-3" />
        <span className="gen-spark"><IconSpark size={26} /></span>
      </div>
      <p className="eyebrow centered"><span className="eyebrow-line" /> Building your path</p>
      <h1 className="generating-title">Good problems deserve<br /><em>good questions.</em></h1>
      <p className="generating-meta">
        {SUBJECT_LABELS[subject]} · {LEVEL_LABELS[level]} · {hasImage ? 'Image problem' : 'Text problem'}
      </p>
      <div className="generating-tip-wrap">
        <span className="tip-dot" />
        <p className="generating-tip" key={tipIndex}>{GENERATING_TIPS[tipIndex]}</p>
      </div>
      <p className="generating-note">
        The AI is reading your {hasImage ? 'image' : 'problem'} and planning steps that keep the answer hidden.
        This can take 10–30 seconds, depending on the model.
      </p>
    </div>
  );
}

export function HomeScreen({ settings, onOpenSettings, onGenerate }: HomeScreenProps) {
  const [mode, setMode] = useState<'text' | 'image'>('text');
  const [text, setText] = useState('');
  const [image, setImage] = useState<PreparedImage | null>(null);
  const [subject, setSubject] = useState<Subject>('maths');
  const [level, setLevel] = useState<Level>('high');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [loading, setLoading] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const textFileRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const loadImageFile = useCallback(async (file: File) => {
    setNotice(null);
    try {
      const prepared = await prepareImage(file);
      setImage(prepared);
      setMode('image');
    } catch (error) {
      setNotice({ kind: 'error', title: 'That image did not load', message: errorMessage(error) });
    }
  }, []);

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (loading) return;
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            void loadImageFile(file);
          }
          return;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [loading, loadImageFile]);

  const switchMode = (next: 'text' | 'image') => {
    setMode(next);
    setNotice(null);
  };

  const chooseExample = (label: string) => {
    const example = EXAMPLES.find((item) => item.label === label);
    if (!example) return;
    setSubject(example.subject);
    setText(example.text);
    setMode('text');
    setNotice(null);
    window.requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleImageInput = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void loadImageFile(file);
  };

  const handleTextFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const content = (await file.text()).replace(/\0/g, '').trim();
      if (!content) throw new Error('That file is empty.');
      if (content.length > 6000) throw new Error('That file is longer than 6,000 characters. Paste just the problem.');
      setText(content);
      setMode('text');
      setNotice(null);
      window.requestAnimationFrame(() => textareaRef.current?.focus());
    } catch (error) {
      setNotice({ kind: 'error', title: 'That file could not be read', message: errorMessage(error) });
    }
  };

  const handleDrop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void loadImageFile(file);
  };

  const handleGenerate = async () => {
    if (loading) return;
    if (!settings.ready) {
      onOpenSettings();
      return;
    }

    const activeImage = mode === 'image' ? image : null;
    const activeText = mode === 'text' ? text.trim() : '';

    if (mode === 'image' && !activeImage) {
      setNotice({
        kind: 'error',
        title: 'Add an image first',
        message: 'Upload a photo or screenshot of the problem, or switch to “Type a problem”.',
      });
      return;
    }
    if (mode === 'text' && activeText.length < 3) {
      setNotice({
        kind: 'error',
        title: 'Add the problem first',
        message: 'Type the maths or science problem you want to work through.',
      });
      return;
    }
    if (activeText.length > 6000) {
      setNotice({
        kind: 'error',
        title: 'That problem is a little too long',
        message: 'Shorten it to 6,000 characters or fewer and try again.',
      });
      return;
    }

    const input: GenerateInput = {
      subject,
      level,
      text: activeText,
      image: activeImage ? { dataUrl: activeImage.dataUrl, name: activeImage.name } : null,
    };

    setNotice(null);
    setLoading(true);
    try {
      const outcome = await onGenerate(input);
      if (outcome.status === 'started') return;
      setLoading(false);
      if (outcome.status === 'unsupported') {
        setNotice({ kind: 'unsupported', title: 'This is outside StepWise’s scope', message: outcome.reason });
      } else {
        setNotice({ kind: 'error', title: 'The steps did not come back', message: outcome.reason });
      }
    } catch (error) {
      setLoading(false);
      setNotice({ kind: 'error', title: 'The steps did not come back', message: errorMessage(error) });
    }
  };

  const onTextKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      void handleGenerate();
    }
  };

  if (loading) {
    return (
      <GeneratingView
        subject={subject}
        level={level}
        hasImage={mode === 'image' && Boolean(image)}
      />
    );
  }

  const providerName = settings.presets.find((preset) => preset.id === settings.provider)?.name ?? 'your provider';

  return (
    <div className="home">
      <div className="hero">
        <section className="hero-copy">
          <p className="eyebrow"><span className="eyebrow-line" /> Guided homework help</p>
          <h1>Learn the move,<br /><em>not just the answer.</em></h1>
          <p className="lede">
            StepWise turns a maths or science problem into small, interactive steps. You work each one out.
            The full answer stays hidden until you get there.
          </p>
          <div className="hero-points">
            <div className="hero-point">
              <span className="point-num">01</span>
              <div>
                <strong>Answers stay hidden</strong>
                <p>The AI plans questions and hints, not a ready-made solution.</p>
              </div>
            </div>
            <div className="hero-point">
              <span className="point-num">02</span>
              <div>
                <strong>You check your work</strong>
                <p>Answer each step. StepWise grades it on this PC and explains the why.</p>
              </div>
            </div>
            <div className="hero-point">
              <span className="point-num">03</span>
              <div>
                <strong>Stuck? Get a nudge</strong>
                <p>Open a hint, or see one step worked through before moving on.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="problem-card" aria-label="New problem">
          <span className="card-tag">Start here</span>
          <div className="card-head">
            <div>
              <h2>What are you solving?</h2>
              <p>Type it in or upload a photo. We’ll take it one step at a time.</p>
            </div>
            <span className="card-step" aria-hidden="true">Step 0</span>
          </div>

          <div className="mode-tabs" role="tablist" aria-label="Problem input type">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'text'}
              className={`mode-tab ${mode === 'text' ? 'is-active' : ''}`}
              onClick={() => switchMode('text')}
            >
              <IconText size={17} /> Type a problem
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'image'}
              className={`mode-tab ${mode === 'image' ? 'is-active' : ''}`}
              onClick={() => switchMode('image')}
            >
              <IconImage size={17} /> Upload an image
            </button>
          </div>

          {notice && (
            <div className={`notice notice-${notice.kind}`} role="alert">
              <span className="notice-icon">
                {notice.kind === 'unsupported' ? <IconInfo size={19} /> : <IconAlert size={19} />}
              </span>
              <div className="notice-copy">
                <strong>{notice.title}</strong>
                <p>{notice.message}</p>
              </div>
              <button
                type="button"
                className="notice-close"
                onClick={() => setNotice(null)}
                aria-label="Dismiss message"
              >
                <IconClose size={16} />
              </button>
            </div>
          )}

          <div className="field-grid">
            <div className="field">
              <span className="field-label">Subject</span>
              <div className="subject-row" role="group" aria-label="Subject">
                {SUBJECT_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={`subject-pill ${subject === option.id ? 'is-active' : ''}`}
                    aria-pressed={subject === option.id}
                    onClick={() => setSubject(option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="field level-field">
              <label className="field-label" htmlFor="level-select">Level</label>
              <div className="select-wrap">
                <select
                  id="level-select"
                  value={level}
                  onChange={(event) => setLevel(event.target.value as Level)}
                >
                  {LEVEL_OPTIONS.map((option) => (
                    <option key={option} value={option}>{LEVEL_LABELS[option]}</option>
                  ))}
                </select>
                <IconChevronDown size={16} />
              </div>
            </div>
          </div>

          {mode === 'text' ? (
            <>
              <div className="text-entry">
                <textarea
                  ref={textareaRef}
                  id="problem-text"
                  aria-label="Problem text"
                  value={text}
                  onChange={(event) => {
                    setText(event.target.value);
                    if (notice) setNotice(null);
                  }}
                  onKeyDown={onTextKeyDown}
                  rows={5}
                  maxLength={6500}
                  spellCheck={false}
                  placeholder="Type the maths or science problem here. Include units and what you need to find…"
                />
                <div className="text-entry-foot">
                  <button type="button" className="link-btn" onClick={() => textFileRef.current?.click()}>
                    <IconFileText size={15} /> Import a .txt file
                  </button>
                  <span className="char-count">
                    {text.length > 0 ? `${text.length} / 6,000` : 'Ctrl + Enter to start'}
                  </span>
                </div>
                <input
                  ref={textFileRef}
                  type="file"
                  accept=".txt,.md,text/plain"
                  hidden
                  onChange={(event) => void handleTextFile(event)}
                />
              </div>
              <div className="examples">
                <span className="examples-label">Try an example</span>
                {EXAMPLES.map((example) => (
                  <button
                    key={example.label}
                    type="button"
                    className="example-chip"
                    onClick={() => chooseExample(example.label)}
                  >
                    {example.label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                hidden
                onChange={handleImageInput}
              />
              {image ? (
                <div className="image-preview">
                  <img src={image.dataUrl} alt="Problem you uploaded" />
                  <div className="image-topbar">
                    <span className="file-chip"><IconImage size={14} /> {shortFileName(image.name)}</span>
                    <button
                      type="button"
                      className="preview-icon-btn"
                      onClick={() => setImage(null)}
                      aria-label="Remove image"
                    >
                      <IconClose size={17} />
                    </button>
                  </div>
                  <div className="image-bottombar">
                    <span>{image.width} × {image.height}px</span>
                    <button type="button" className="replace-btn" onClick={() => imageInputRef.current?.click()}>
                      <IconRotate size={14} /> Replace image
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className={`dropzone ${dragOver ? 'is-dragging' : ''}`}
                  onClick={() => imageInputRef.current?.click()}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={handleDrop}
                >
                  <span className="dropzone-icon"><IconUpload size={24} /></span>
                  <span className="dropzone-title">Drop a photo or screenshot here</span>
                  <span className="dropzone-sub">or <u>browse your files</u> · PNG, JPG, WEBP or GIF up to 20 MB</span>
                  <span className="dropzone-paste"><IconText size={13} /> You can also press Ctrl + V to paste a screenshot</span>
                </button>
              )}
              <p className="image-note">
                <IconShield size={14} /> A clear, cropped photo works best. The model you choose must accept image input.
              </p>
            </>
          )}

          <button
            type="button"
            className="btn btn-primary submit-btn"
            onClick={() => void handleGenerate()}
          >
            {settings.ready ? (
              <>Break it into steps <IconArrowRight size={18} /></>
            ) : (
              <>Connect a model to start <IconGear size={18} /></>
            )}
          </button>
          <p className="privacy-line">
            <IconLock size={13} />
            {settings.ready
              ? `${providerName} is connected. Only your chosen provider receives the problem.`
              : 'Add an API key for OpenRouter, OpenAI, Claude, Gemini, Groq, or a local model.'}
          </p>
        </section>
      </div>
    </div>
  );
}
