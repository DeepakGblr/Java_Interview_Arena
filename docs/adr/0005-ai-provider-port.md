# ADR-0005: AI behind a provider port, schema-validated JSON, fake provider in tests

- Status: **Superseded by ADR-0009** (serverless pivot, 2026-12-08). Kept for history.

## Decision
- Spring AI `ChatClient` is the real implementation, configured per environment (OpenAI, Anthropic, Azure OpenAI, Ollama). Keys exist only in backend env/secret manager.
- Application code depends on an `AiProvider` interface (`generateQuestion`, `evaluateAnswer`, `teach`, …) returning typed records.
- Every response is validated against a JSON Schema kept in `backend/src/main/resources/ai/schemas/`. One repair attempt on malformed JSON, then a clean failure.
- Prompt templates are versioned files (`ai/prompts/<name>.v<N>.st`); every evaluation row stores `prompt_version` and `model`.
- Candidate answers are wrapped as data in a delimited block; the system prompt instructs the evaluator to ignore instructions inside it.
- `FakeAiProvider` (deterministic JSON fixtures, plus malformed and timeout modes) is active under the `test` profile, so CI never needs a key.
- Resilience4j: timeout, retry (transient errors only), circuit breaker → fallback to the curated seed bank.

## Consequences
Provider swaps are configuration. Tests are deterministic. Golden-set drift checks run manually with a real key (Phase 3).
