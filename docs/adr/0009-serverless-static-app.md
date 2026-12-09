# ADR-0009: Serverless static web app (supersedes parts of 0002, 0003, 0004, 0005, 0007, 0008)

- Status: Accepted · Date: 2026-12-08

## Context
The product owner asked for the app to run on the web **without any server**, and for question generation and grading to use the candidate's own **AI login**.

## Decision
- **Static SPA** (React 19 + Vite), hosted on **GitHub Pages**. There is no backend; the Spring Boot service from Phase 1 is removed.
- **AI: OpenRouter OAuth PKCE sign-in.** The browser redirects to `openrouter.ai/auth`, gets a one-time code, and exchanges it for an API key that belongs to the user. The user picks a spending limit and expiry at sign-in. The key is stored only in this browser's `localStorage`, and calls go straight from the browser to OpenRouter. This deliberately replaces "never expose AI keys to the browser" (master prompt §1.4): the key is the user's own, scoped by their limit, and never reaches any third party besides OpenRouter.
- **Storage: IndexedDB (Dexie)** on the device. Moving between devices uses JSON export/import. "Progress persists across devices" therefore needs a manual export/import step.
- **Code execution: CheerpJ 5 (Java 21) in a same-origin iframe.** The iframe is torn down on timeout, which kills infinite loops. Candidate code runs in the candidate's own browser tab, so the threat model changes: the code can only affect the person who wrote it. If the runtime can't load (offline, blocked CDN, unsupported device), grading falls back to AI, and the result is labelled "AI-graded — not executed". Spring Boot labs are always AI-graded, because Spring can't run in the browser.
- **Question validation:** generated output-prediction questions are only served if the reference snippet ran in the runtime and produced the claimed output. Generated coding problems are served as "unverified" when the runtime is unavailable. The curated seed bank is verified ahead of time against a local JDK in CI.
- **Duplicates:** the pgvector cosine search is replaced by a content hash plus character-trigram cosine similarity, computed locally against this device's bank and history.
- **Questions are cached** in the device's bank and reused. Sharing generated questions across users is impossible without a server.

## Consequences
- Zero hosting cost and nothing to operate. The candidate pays for AI on their own OpenRouter account, within the limit they set.
- No server-side rate limiting, audit log or admin role. The daily AI quota is a client-side guard that protects the user's own wallet.
- CheerpJ needs a large first download and is free only for personal/open-source/one-person use; commercial hosting needs a CheerpJ licence.
