# ADR-0008: Frontend API client

- Status: **Superseded by ADR-0009** (serverless pivot, 2026-12-08). Kept for history.

## Context
The master prompt asks for a typed client generated from OpenAPI. In Phase 1 the API surface is three read-only endpoints.

## Decision
- Phase 1: a small hand-written `apiClient` with **Zod** schemas that validate every response at runtime (so contract drift fails loudly in the UI and in tests).
- From Phase 2: CI starts the backend, fetches `/v3/api-docs`, runs `openapi-typescript` into `src/api/generated.ts`, and fails if the committed file differs. Zod schemas remain for runtime validation of critical payloads (AI feedback).

## Consequences
No generator tooling needed before the API exists; drift is still caught.
