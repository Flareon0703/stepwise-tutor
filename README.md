# StepWise

**A Windows desktop tutor for maths and science calculations.** StepWise turns a problem into small, interactive steps. It does not hand over the answer. You work each step out, get feedback on this PC, and unlock the final answer only when you finish the path.

[Download the latest release](https://github.com/Flareon0703/stepwise-tutor/releases/latest) · [Report an issue](https://github.com/Flareon0703/stepwise-tutor/issues)

![StepWise home screen](docs/home.png)

## What it does

- **No answer dumps.** The AI returns a plan with questions, hints, hidden accepted answers, and explanations. Step titles, instructions, questions, and hints must not reveal the result.
- **You work through each step.** Type a number, expression, equation, short phrase, or pick from choices. StepWise checks your answer locally and explains the step once it is correct.
- **Hints when you need them.** Open a hint for a nudge. If you are still stuck, **Show me how** walks through one step. You can also move on and try that step again later.
- **Text or image input.** Paste a problem, import a `.txt` file, or upload a photo or screenshot (drag and drop and `Ctrl + V` work too).
- **UK school levels.** Choose Primary (KS2), Secondary (KS3), GCSE / National 5, A-Level / Highers, or University. The tutor uses UK English spelling, metric units, and `£` for money.
- **Bring your own AI key.** Use OpenRouter, OpenAI, Anthropic, Google Gemini, Groq, a local Ollama model, or any OpenAI-compatible endpoint.
- **Automatic updates.** The installed app checks GitHub Releases for a newer version, downloads it in the background, and shows a **Restart and install** banner when it is ready.
- **Private by design.** There is no StepWise server. Requests go from this PC to the provider you choose. Saved API keys are encrypted with Windows Data Protection.

Maths and quantitative science calculations are in scope: algebra, arithmetic, geometry, trigonometry, calculus, statistics, physics, chemistry, and similar calculation-based problems. Essays, history facts, coding, translation, and other non-calculation requests are rejected by the tutor prompt with a friendly message.

![A StepWise step](docs/step.png)

## Download and install

Go to the [Releases page](https://github.com/Flareon0703/stepwise-tutor/releases/latest). Each release includes two Windows x64 builds:

| File | Use it when |
| --- | --- |
| `StepWise-Setup-1.0.2.exe` | You want a normal installer with Start Menu and desktop shortcuts. This version updates itself. |
| `StepWise-1.0.2-portable.exe` | You want to run StepWise without installing it. This version does not update itself. |

Only the **Setup** build updates itself. The portable build cannot install updates, so download a newer portable `.exe` from Releases when you want to update it.

StepWise needs Windows 10 or Windows 11 (64-bit). The build is not code-signed, so Windows SmartScreen may show a warning the first time. Choose **More info → Run anyway** only if you downloaded the file from this repository's Releases page.

## Updates

- The installed app checks GitHub Releases shortly after launch and again every 6 hours. You can also open **Model settings** and click **Check for updates**.
- A new version downloads in the background. When it is ready, a banner offers **Restart and install**. If you click **Later**, the update installs the next time you quit StepWise.
- Updates come only from this repository's GitHub Releases (`latest.yml` and the Setup `.exe`). There is no StepWise update server.
- The portable app does not update itself. Use the Setup installer, or download a newer portable file from Releases.

## Set up a model

You need an API key from a provider, or a local vision model running in Ollama. Click **Connect a model** in StepWise and choose a provider:

| Provider | API base URL | Default model | Key |
| --- | --- | --- | --- |
| OpenRouter | `https://openrouter.ai/api/v1` | `google/gemini-2.5-flash` | Required |
| OpenAI | `https://api.openai.com/v1` | `gpt-5.4-mini` | Required |
| Anthropic | `https://api.anthropic.com/v1` | `claude-haiku-5-5` | Required |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta` | `gemini-3.8-flash` | Required |
| Groq | `https://api.groq.com/openai/v1` | `qwen/qwen3.8-27b` | Required |
| Ollama (local) | `http://localhost:11434/v1` | `gemma3:4b` | Optional |
| Custom endpoint | Your endpoint, usually ending in `/v1` | Your model ID | Optional |

Provider catalogues change often. The model field is editable, so you can type any model your account can use. For **Custom endpoint**, the API must accept OpenAI-style `POST /chat/completions` requests. For image upload, choose a model with vision input. A text-only model will return an error when you attach an image.

1. Open **Model settings** with the gear button or **Connect a model**.
2. Pick a provider and paste your key. Leave the defaults in place unless your provider gave you different details.
3. Click **Test connection**, then **Save changes**.
4. Type or upload a problem and click **Break it into steps**.

For local Ollama, pull a vision model first (for example `ollama pull gemma3:4b`), then save the Ollama preset. No key is needed.

![StepWise result screen](docs/result.png)

## How the answer stays hidden

1. The main Electron process sends your problem and the tutor prompt to your provider.
2. The model returns JSON with 2–8 steps. Each step has a question, a hint, accepted answers, and an explanation. The plan also has the final answer and a full walkthrough.
3. The main process validates the plan and keeps the answers in memory. It sends only the safe parts to the screen: titles, instructions, questions, hints, and choices. Accepted answers, step explanations, and the final answer are not sent to the window.
4. When you check a step, the main process grades it locally. Math expressions are compared by numeric and algebraic equivalence, and the provider is not called again. Your step explanation is returned only when you solve or reveal that step.
5. **See final answer** works only after every step is solved or revealed.

StepWise also rejects a plan when the final answer is only the question or a given fact written again. It asks the model once more with a correction. If the answer still repeats the problem, StepWise shows an error instead of a fake result.

The model is instructed not to reveal answers in step questions or hints. Models can still make mistakes, so treat an answer as a study aid rather than a guaranteed correct solution.

## Privacy and security

- **No telemetry, accounts, or StepWise servers.**
- **API keys** are encrypted with Electron `safeStorage` (Windows DPAPI) and saved in `%APPDATA%\StepWise\settings.json`. A key is only sent to the provider you selected, as part of the request.
- **Your problem** is sent to your provider when you generate steps or test the connection. Your typed step answers stay on this PC. Your provider's own privacy policy applies to the problem data it receives.
- **Renderer isolation.** The UI runs with context isolation, sandboxing, no Node.js access, a strict Content Security Policy, and no remote navigation. All network calls happen in the main process.
- **Not tamper-proof.** This is a study tool, not an exam lock. A technically skilled user could inspect the app's files or memory.

## Development

Requirements: Windows 10/11 x64 and Node.js 22.12 or newer.

```bash
npm install
npm run dev       # Vite dev server + Electron
npm test          # Node test runner: grader, plan, provider, store, tutor, updater logic
npm run build     # Typecheck + production renderer build
npm run dist      # Windows installer + portable .exe in release/
npm run icon      # Regenerate build/icon.ico and build/icon.png from public/icon.svg
```

The first Electron launch may download the runtime binary. Packaging downloads NSIS and the other Electron Builder tools.

Every GitHub release that should update installed copies must include three extra files from `release/`: `latest.yml`, `StepWise-Setup-<version>.exe`, and `StepWise-Setup-<version>.exe.blockmap`. The release tag must be `v<version>` and the release must be the latest published (not draft or pre-release) release. If `latest.yml` is missing, automatic updates stop working until it is uploaded.

### Project layout

```text
electron/
  main.cjs        Electron window, CSP, IPC handlers
  preload.cjs     Narrow context-isolated API exposed as window.stepwise
  providers.cjs   OpenAI-compatible, Anthropic, and Gemini request builders + errors
  store.cjs       Encrypted settings and per-provider configuration
  prompts.cjs     Tutor system prompt and user prompt
  plan.cjs        JSON extraction, plan validation, answer stripping
  grader.cjs      Local numeric, algebraic, text, and choice grading
  tutor.cjs       Generation, retries, step sessions, final answer gating
  updater.cjs     Auto-update checks, background downloads, install state
src/              React + TypeScript interface
shared/           Provider presets shared by main and UI
tests/            Node tests for the main-process logic
build/            Windows icon resources
docs/             Screenshots used in this README
```

### Adding a provider preset

Add an entry to `shared/providers.json`. Use `"kind": "openai"` for any OpenAI-compatible chat-completions API, `"anthropic"` for the Messages API, or `"gemini"` for `generateContent`. Both the settings UI and the main process read this file.

## Limitations

- Only maths and quantitative science calculations are supported. The model is asked to refuse other requests, but a model can occasionally misclassify one.
- Image reading and plan quality depend on the model you choose. Small or blurry photos, complex diagrams, and unfamiliar notation can produce poor plans.
- Grading uses accepted answers written by the model plus local math equivalence. An unusual but valid form may be marked wrong if the model did not list it; use **Show me how** in that case.
- Multi-part problems are split into one path of steps. Very long or multi-question problems work best when you submit one question at a time.
- Windows builds are x64 only and are not code-signed.
- Automatic updates work only in the installed Setup build. They need a newer GitHub release that includes `latest.yml`.
