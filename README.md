# Java Interview Arena

AI-powered interview prep for Java / Spring Boot backend engineers (1–7 YOE). It gives you an honest read of your level, practice for every round of a real interview loop (DSA, machine coding, system design, Spring, production debugging, behavioural), strict level-relative feedback, and readiness per company track.

**Runs entirely in your browser — no server.** Bring your own AI key (OpenAI, Anthropic, Gemini, Groq, Mistral, DeepSeek, xAI, OpenRouter, Ollama or any OpenAI-compatible server) for AI questions and grading. Your Java code compiles and runs on a JVM inside the page (CheerpJ). Your progress stays on your device.

| | |
|---|---|
| Stack | React 19 · TypeScript 6 · Vite 8 · Tailwind 4 · Dexie (IndexedDB) · Zod 4 · Monaco · CheerpJ 5 (Java 21) |
| AI | Bring your own key for any provider (OpenAI-compatible or Anthropic protocol), or OpenRouter OAuth; every response schema-validated |
| Hosting | GitHub Pages (static) — workflow included |
| Docs | [Architecture](docs/architecture.md) · [ADRs](docs/adr/) · [Final report](docs/phase-reports/final-report.md) |

## What's inside

- **Onboarding**: goal, YOE, target track and date, then a 14-question adaptive diagnostic that sets your level and roadmap.
- **Roadmap**: weak topics → fundamentals → MCQs → output → coding → scenarios → reassessment, compressed to your interview date; test-out; promotion checklist and level assessment.
- **Practice**: MCQ, output prediction, conceptual, scenario, behavioural. Next / Harder / Easier / New variation / Deeper follow-up / hints / explain / reveal / "I don't know"; Teaching Mode; spaced repetition (SM-2).
- **Coding Playground**: DSA problems with hidden tests, run and submit in the browser, AI complexity and quality review.
- **Machine Coding, Spring Boot and Debugging labs**: multi-file projects, buggy Spring code, production incidents with logs and thread dumps.
- **System Design**: write your HLD with a live Mermaid diagram, answer AI follow-ups, get scored.
- **Mock Interviews**: full loops for Service, Product, Fintech and Senior tracks, or single rounds; the interviewer probes with follow-ups; report with PDF and share link.
- **Career Tools**: resume analyser (PDF/DOCX parsed locally), JD matcher → gap analysis → targeted practice, STAR story bank.
- **Analytics and History**: charts, topic heatmap, readiness per track, every attempt with feedback and re-attempt.
- **280 curated questions** (≥20 per subject, all 9 types) work offline. Output answers and coding solutions are verified on a real JDK in CI.

## Run locally

```bash
npm ci
npm run dev            # http://localhost:5173
```

AI connections work on `localhost` (any port) and on HTTPS hosts.

## Use AI (bring your own key)

1. Open **Settings → AI connection** and pick a provider: OpenRouter, OpenAI, Anthropic (Claude), Google Gemini, Groq, Mistral, DeepSeek, xAI (Grok), Ollama (local) or any other OpenAI-compatible server.
2. Paste your API key (each provider has a "Get an API key" link) and click **Connect**. For Ollama or a custom server, also set the base URL.
   - OpenRouter users can instead click **Sign in with OpenRouter**: it issues a key for this app with the spending limit and expiry you choose.
3. The model is set to **Auto**: the app picks a current general model your key can use (newest "mini"-class first, never fine-tunes or special variants). If a model is unavailable to your key or rate-limited, Auto moves to the next one and remembers what worked. You can still pick a model from the list or type any model ID. Click **Test connection** to see which model answered.
4. **Answer speed** (default *Fast*) asks thinking models such as Gemini 3+ and GPT-5 to think less, which makes them much quicker. Choose *Thorough* for deeper grading.
5. Set a daily call limit. **Disconnect** forgets the key on this device.

**Claude users:** a Claude Pro/Max subscription does not pay for API keys. Add credit in the Claude Console, or on Max/Ultra/Team claim the included monthly API credit by linking your Console organization (claude.ai → Settings → Billing).

The key is stored only in this browser, is never included in backups, and is sent only to the provider you chose. Use a key with a spending limit for this app. Ollama needs `OLLAMA_ORIGINS` set to this site's origin; any custom server must allow browser (CORS) requests.

Without signing in, the curated bank, deterministic grading, the diagnostic, the roadmap, analytics and self-assessment still work.

## Java in the browser

The first coding action downloads the CheerpJ 5 runtime (tens of MB, then cached). Use **Settings → Java runtime → Run self-test** to confirm it works on your device. If it can't load, coding answers are graded by AI and clearly labelled "AI-graded — not executed". Spring Boot labs are always AI-graded. CheerpJ is free for personal and open-source use; commercial deployments need a CheerpJ licence.

## Deploy to GitHub Pages

1. Push this repo to GitHub (branch `main`).
2. In **Settings → Pages**, set **Source: GitHub Actions**.
3. The `Deploy to GitHub Pages` workflow builds, tests and publishes to `https://<user>.github.io/<repo>/`.

The build uses relative paths and hash routes, so it works under any sub-path, with no rewrites needed.

## Tests

```bash
npm run typecheck && npm run lint
npm test                      # 168 unit + component tests, no AI key needed (fake providers)
npm run test:coverage         # ≥80% lines on engine/services/ai/db (currently ~90%)
npx playwright install chromium && npm run build && npm run test:e2e   # desktop + mobile, axe checks
OPENROUTER_API_KEY=sk-or-… npm run eval:golden                       # evaluator drift vs golden set (costs credits)
```

Seed verification (`src/test/seed-verify.test.ts`) runs whenever `javac` is on your PATH (CI installs JDK 21).

## Your data

Everything lives in IndexedDB on your device. **Settings → Your data** exports and imports a JSON backup (your AI key is never included) or deletes everything. Nothing is sent anywhere except to the AI provider you connected, when you use an AI feature.

## Editing the syllabus

Edit `tools/gen_syllabus.py`, then run `npm run syllabus`. CI fails if `src/data/syllabus.json` drifts from the generator.
