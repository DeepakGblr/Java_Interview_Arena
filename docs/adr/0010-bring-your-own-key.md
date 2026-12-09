# ADR-0010: Bring your own key (any AI provider)

- Status: Accepted (supersedes the "OpenRouter only" part of ADR-0009)
- Date: 2026-12-08

## Context
The first serverless version talked only to OpenRouter (OAuth PKCE). Users asked to use the provider and key they already have (OpenAI, Anthropic, Gemini, a local model…). There is still no server, so the browser must call the provider directly.

## Decision
- A provider registry (`src/ai/providers.ts`) describes each provider: wire protocol, base URL, where to get a key, whether a key is needed, and whether the base URL is editable.
- Two wire protocols cover every provider:
  - **openai**: `POST {baseUrl}/chat/completions`, Bearer auth, `response_format: json_schema` (falls back to `json_object` + schema in the prompt). Used by OpenRouter, OpenAI, Gemini (OpenAI-compatible endpoint), Groq, Mistral, DeepSeek, xAI, Ollama and any compatible server.
  - **anthropic**: `POST {baseUrl}/v1/messages` with `x-api-key`, `anthropic-version` and `anthropic-dangerous-direct-browser-access: true`; structured output via a forced tool call whose `input_schema` is the Zod-derived JSON Schema.
- The rest of the pipeline is unchanged: quota → circuit breaker → structured output → Zod validation → one repair → clean failure. A model that rejects `temperature` is retried without it.
- The connection `{provider, apiKey, baseUrl, via}` is stored in IndexedDB (`kv['ai.conn']`), never exported in backups, and sent only to that provider's base URL. Plain `http://` is refused except for localhost. A legacy OpenRouter OAuth sign-in keeps working.
- OpenRouter keeps its OAuth sign-in as an option (no key copying, per-key spending limit).
- Model lists come from each provider's `/models` endpoint; if that fails (CORS, custom server) the user types a model ID.
- **Auto model (default).** Provider model lists include models a given key can't use (fine-tunes, restricted or special variants, dated snapshots). Auto ranks only current general-purpose families per provider, newest first, tries up to 4, and moves on when a model is unavailable (404 / no access), rate-limited (429), out of per-model quota, or rejects the request. A rejected key never triggers fallback. The working model is remembered per connection. Without a list, a short built-in suggestion list is used.
- **Answer speed.** A setting (Fast by default) sends `reasoning_effort: low` to providers that accept it (OpenAI, Gemini, Groq, xAI); a model that rejects the parameter is retried without it. Thinking models answer far faster at low effort.
- **Error classification.** Provider errors are parsed (OpenAI, Anthropic, Gemini shapes) into key rejected / no credit / model unavailable / rate limited / transient, and the provider's own message is shown. OpenAI rate-limit messages mention "billing", so that word alone is not treated as "no credit".

## Consequences
- Users pick any provider; costs are theirs and limited by their key's spending limit and the in-app daily call quota.
- A key in browser storage can be read by anything running in that browser profile. We recommend a dedicated, spending-limited key and **Disconnect** on shared computers.
- Providers that don't allow browser (CORS) requests can't be used directly; the error message says so. Proxies are out of scope (no server).
- Per-call cost is only known for OpenRouter; other providers show tokens only.
