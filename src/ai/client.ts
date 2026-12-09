import { z } from 'zod'
import { db, getKv, setKv, todayIso } from '../db/db'
import { fetchModels, rankModels } from './models'
import { AUTO_MODEL, AUTO_PICK_KV, authHeaders, connectionId, getConnection, providerDef, type AiConnection } from './providers'

export const DEFAULT_DAILY_QUOTA = 150
export const AI_TIMEOUT_MS = 90_000

export class AiError extends Error {
  constructor(message: string, readonly code: 'NOT_CONNECTED' | 'QUOTA' | 'AUTH' | 'CREDITS' | 'MODEL' | 'RATE_LIMIT' | 'UNAVAILABLE' | 'BAD_RESPONSE' | 'TIMEOUT' | 'REQUEST') {
    super(message)
    this.name = 'AiError'
  }
}

export interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }
export interface ChatJsonRequest<S extends z.ZodType> {
  feature: string
  schemaName: string
  schema: S
  messages: ChatMessage[]
  temperature?: number
  signal?: AbortSignal
}
export interface ChatJsonResult<T> {
  data: T
  model: string
  promptVersion?: string
  /** Models Auto tried and skipped before `model` answered, with the reason. */
  skipped?: { model: string; reason: string }[]
}

export { transport } from './transport'
import { transport } from './transport'

// ---------- circuit breaker (resets on success; opens for 60 s after 3 consecutive failures) ----------
const breaker = { failures: 0, openUntil: 0 }
const BREAKER_THRESHOLD = 3
const BREAKER_OPEN_MS = 60_000

// models whose endpoint rejected json_schema; we fall back to json_object for them this session
const noJsonSchema = new Set<string>()

/** Resets in-memory resilience state (tests, or after the user changes model). */
export const resetBreaker = () => { breaker.failures = 0; breaker.openUntil = 0; noJsonSchema.clear(); noTemperature.clear(); noReasoning.clear() }

export async function selectedModel(): Promise<string | null> {
  return getKv<string | null>('ai.model', null)
}
export async function dailyQuota(): Promise<number> {
  return getKv<number>('ai.dailyQuota', DEFAULT_DAILY_QUOTA)
}
export async function usageToday() {
  const rows = await db.aiUsage.where('date').equals(todayIso()).toArray()
  return {
    calls: rows.filter((r) => r.ok).length,
    tokens: rows.reduce((n, r) => n + r.promptTokens + r.completionTokens, 0),
    cost: rows.reduce((n, r) => n + r.cost, 0),
  }
}

/** Converts a Zod schema into a provider-friendly strict JSON schema (all props required, no extras). */
export function toStrictJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema, { unrepresentable: 'any' }) as Record<string, unknown>
  const DROP = new Set(['$schema', 'minLength', 'maxLength', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum',
    'minItems', 'maxItems', 'pattern', 'format', 'default'])
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk)
    if (!node || typeof node !== 'object') return node
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(node)) if (!DROP.has(k)) out[k] = walk(v)
    if (out.type === 'object' && out.properties && typeof out.properties === 'object') {
      out.required = Object.keys(out.properties as object)
      out.additionalProperties = false
    }
    return out
  }
  return walk(json) as Record<string, unknown>
}

function extractJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  try {
    return JSON.parse(trimmed)
  } catch {
    const start = trimmed.indexOf('{')
    const end = trimmed.lastIndexOf('}')
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1))
    throw new SyntaxError('No JSON object in response')
  }
}

interface RawCompletion {
  model?: string
  choices?: { message?: { content?: string | null } }[]
  usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number }
  error?: { message?: string; code?: number }
}

/** One request, independent of the wire protocol. */
interface Call {
  model: string
  messages: ChatMessage[]
  structured: boolean
  schemaName: string
  jsonSchema: Record<string, unknown>
  temperature?: number
  reasoningEffort?: ReasoningEffort
}

export type AnswerSpeed = 'fast' | 'default' | 'thorough'
type ReasoningEffort = 'low' | 'high'
export const SPEED_KV = 'ai.speed'
const EFFORT: Record<AnswerSpeed, ReasoningEffort | undefined> = { fast: 'low', default: undefined, thorough: 'high' }
// models that rejected `reasoning_effort` (non-reasoning models); omitted for them this session
const noReasoning = new Set<string>()

// models that rejected a custom temperature (e.g. some reasoning models); omitted for them this session
const noTemperature = new Set<string>()

function buildRequest(conn: AiConnection, call: Call): { url: string; body: Record<string, unknown> } {
  const def = providerDef(conn.provider)
  const temperature = noTemperature.has(call.model) || call.temperature === undefined ? {} : { temperature: call.temperature }
  if (def.protocol === 'anthropic') {
    // Structured output via a forced tool call whose input_schema is our JSON schema.
    const system = call.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n')
    return {
      url: `${conn.baseUrl}/v1/messages`,
      body: {
        model: call.model, max_tokens: 8192, ...temperature, system,
        messages: call.messages.filter((m) => m.role !== 'system').map((m) => ({ role: m.role, content: m.content })),
        tools: [{ name: call.schemaName, description: 'Return the result in exactly this structure.', input_schema: call.jsonSchema }],
        tool_choice: { type: 'tool', name: call.schemaName },
      },
    }
  }
  return {
    url: `${conn.baseUrl}/chat/completions`,
    body: {
      model: call.model, messages: call.messages, ...temperature,
      // less "thinking" = much faster answers from reasoning models (Gemini 3+, GPT-5, o-series, gpt-oss, grok mini)
      ...(call.reasoningEffort && def.reasoningEffort && !noReasoning.has(call.model) ? { reasoning_effort: call.reasoningEffort } : {}),
      ...(conn.provider === 'openrouter' ? { usage: { include: true } } : {}),
      response_format: call.structured
        ? { type: 'json_schema', json_schema: { name: call.schemaName, strict: true, schema: call.jsonSchema } }
        : { type: 'json_object' },
    },
  }
}

interface AnthropicResponse {
  model?: string
  content?: ({ type: 'tool_use'; input: unknown } | { type: 'text'; text: string })[]
  usage?: { input_tokens?: number; output_tokens?: number }
  error?: { type?: string; message?: string }
}

/** Normalises any provider's response into the OpenAI-style shape the rest of the client uses. */
function normalise(conn: AiConnection, json: unknown): RawCompletion {
  if (providerDef(conn.provider).protocol !== 'anthropic') return json as RawCompletion
  const a = json as AnthropicResponse
  if (a.error) return { error: { message: a.error.message } }
  const tool = a.content?.find((c) => c.type === 'tool_use') as { input: unknown } | undefined
  const text = a.content?.filter((c) => c.type === 'text').map((c) => (c as { text: string }).text).join('') ?? ''
  return {
    model: a.model,
    choices: [{ message: { content: tool ? JSON.stringify(tool.input) : text } }],
    usage: { prompt_tokens: a.usage?.input_tokens, completion_tokens: a.usage?.output_tokens },
  }
}

interface ProviderErr { message: string; code: string; type: string }

/** Pulls message / code / type out of OpenAI, Anthropic, Gemini (array-wrapped) and plain-text error bodies. */
function providerError(parsed: unknown, text: string, status: number, normalised?: string): ProviderErr {
  const root = Array.isArray(parsed) ? parsed[0] : parsed
  const e = (root as { error?: unknown } | null)?.error
  if (typeof e === 'string') return { message: e, code: '', type: '' }
  const o = (e ?? {}) as { message?: unknown; code?: unknown; type?: unknown; status?: unknown }
  return {
    message: String(o.message ?? normalised ?? (text.slice(0, 200) || `HTTP ${status}`)),
    code: String(o.code ?? ''),
    type: String(o.type ?? o.status ?? ''),
  }
}

// Note: OpenAI rate-limit messages mention "billing" (to raise limits), so that word alone must not mean "no credit".
const CREDIT_RE = /insufficient_quota|credit balance|insufficient (credits|balance|funds)|out of credits|exceeded your current quota|payment required|requires more credits|spend(ing)? limit|billing hard limit/i
const MODEL_RE = /model[^.]{0,80}(not found|does not exist|not exist|not available|not supported|unsupported|no access|do(es)? not have access|not allowed|is deprecated|decommissioned|invalid)|(no such|unknown|invalid) model|not have access to (the )?model|model_not_found|does not have access to model/i

export type ErrorKind = 'AUTH' | 'CREDITS' | 'MODEL' | 'RATE' | 'TRANSIENT' | 'OTHER'
export function classifyError(status: number, err: ProviderErr): ErrorKind {
  const all = `${err.code} ${err.type} ${err.message}`
  if (status === 429 && (err.code === 'rate_limit_exceeded' || /rate_limit/i.test(err.type))) return 'RATE'
  if (status === 402 || CREDIT_RE.test(all)) return 'CREDITS'
  if (status === 404 || err.code === 'model_not_found' || err.type === 'not_found_error' || MODEL_RE.test(all)) return 'MODEL'
  if (status === 401 || status === 403) return 'AUTH'
  if (status === 429) return 'RATE'
  if (status === 408 || status >= 500) return 'TRANSIENT'
  return 'OTHER'
}

async function postOnce(conn: AiConnection, call: Call, signal?: AbortSignal): Promise<RawCompletion> {
  const def = providerDef(conn.provider)
  const { url, body } = buildRequest(conn, call)
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(new DOMException('timeout', 'TimeoutError')), AI_TIMEOUT_MS)
  const onAbort = () => ctrl.abort(signal?.reason)
  signal?.addEventListener('abort', onAbort)
  try {
    let res: Response
    try {
      res = await transport.fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders(conn) },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      })
    } catch (e) {
      if (signal?.aborted) throw e
      if (ctrl.signal.aborted) throw new AiError('The AI took too long to answer.', 'TIMEOUT')
      throw new RetryableError(`could not reach ${def.name}${conn.provider === 'ollama' || conn.provider === 'custom' ? ' — is the server running and allowing this site (CORS)?' : ' — check your connection; if it persists this provider may block browser requests (CORS), so try OpenRouter'}`)
    }
    const text = await res.text()
    let parsed: unknown = {}
    try { parsed = JSON.parse(text) } catch { /* non-JSON error body */ }
    const json = normalise(conn, parsed)
    if (res.ok && !json.error) return json
    const err = providerError(parsed, text, res.status, json.error?.message)
    const status = res.ok ? (json.error?.code ?? 500) : res.status
    const said = `(${def.name} said: "${err.message.slice(0, 160)}")`
    const kind = classifyError(status, err)
    if (kind === 'CREDITS') throw new AiError(`Your ${def.name} account has no credit or quota left for this key ${said}. Add credit${def.billingUrl ? ` at ${def.billingUrl}` : ' in your provider account'}, or connect a different provider.${def.creditHint ? ` ${def.creditHint}` : ''}`, 'CREDITS')
    if (kind === 'MODEL') throw new AiError(`Model "${call.model}" isn't available to this ${def.name} key ${said}.`, 'MODEL')
    if (kind === 'AUTH') throw new AiError(`Your ${def.name} key was rejected ${said}. Check it in Settings → AI connection.`, 'AUTH')
    if (kind === 'RATE') throw new RetryableError(err.message, 'RATE')
    if (kind === 'TRANSIENT') throw new RetryableError(err.message)
    throw new RequestError(err.message, status)
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}
class RetryableError extends Error { constructor(m: string, readonly kind: 'RATE' | 'TRANSIENT' = 'TRANSIENT') { super(m) } }
class RequestError extends Error { constructor(m: string, readonly status: number) { super(m) } }

async function postWithRetry(conn: AiConnection, call: Call, signal?: AbortSignal): Promise<RawCompletion> {
  const MAX_RETRIES = 2
  for (let attempt = 0; ; attempt++) {
    try {
      return await postOnce(conn, call, signal)
    } catch (e) {
      if (e instanceof RequestError && (e.status === 400 || e.status === 422) && /reasoning/i.test(e.message) && call.reasoningEffort && !noReasoning.has(call.model)) {
        noReasoning.add(call.model)  // model doesn't support reasoning_effort: send the request without it
        continue
      }
      if (e instanceof RequestError && e.status === 400 && /temperature/i.test(e.message) && !noTemperature.has(call.model)) {
        noTemperature.add(call.model)  // e.g. reasoning models that only accept the default temperature
        continue
      }
      if (!(e instanceof RetryableError) || attempt >= MAX_RETRIES) {
        if (e instanceof RetryableError && e.kind === 'RATE') throw new AiError(`${providerDef(conn.provider).name} is rate-limiting "${call.model}" right now (${e.message.slice(0, 160)}).`, 'RATE_LIMIT')
        if (e instanceof RetryableError) throw new AiError(`${providerDef(conn.provider).name} is unavailable right now (${e.message}).`, 'UNAVAILABLE')
        throw e
      }
      const delay = 800 * 2 ** attempt + Math.floor(Math.random() * 300)
      await transport.sleep(delay)
    }
  }
}

async function recordUsage(feature: string, model: string, raw: RawCompletion | null, ok: boolean) {
  await db.aiUsage.add({
    date: todayIso(), feature, model, ok, at: transport.now(),
    promptTokens: raw?.usage?.prompt_tokens ?? 0,
    completionTokens: raw?.usage?.completion_tokens ?? 0,
    cost: raw?.usage?.cost ?? 0,
  })
}

/** Models to try for this request: the chosen one, or in Auto mode the remembered pick then the ranked list. */
async function candidateModels(conn: AiConnection, selected: string): Promise<string[]> {
  if (selected !== AUTO_MODEL) return [selected]
  const remembered = await getKv<{ conn: string; model: string } | null>(AUTO_PICK_KV, null)
  let ranked: string[] = []
  try { ranked = rankModels(await fetchModels(conn), conn.provider) } catch { /* list unavailable: use built-in suggestions */ }
  if (!ranked.length) ranked = providerDef(conn.provider).suggestions
  const first = remembered?.conn === connectionId(conn) ? [remembered.model] : []
  return [...new Set([...first, ...ranked])].slice(0, MAX_AUTO_TRIES)
}
const MAX_AUTO_TRIES = 4
/** Failures that are about this particular model, so another model may well work. */
const SKIPPABLE = new Set<AiError['code']>(['MODEL', 'RATE_LIMIT', 'CREDITS', 'REQUEST'])

/**
 * Sends a chat request that must return JSON matching `schema`, to whichever provider the user connected.
 * Order: quota → breaker → model choice (Auto falls through to the next model if one is unavailable,
 * rate-limited or out of quota) → structured output (json_schema / forced tool) → validate → one repair → clean failure.
 */
export async function chatJson<S extends z.ZodType>(req: ChatJsonRequest<S>): Promise<ChatJsonResult<z.infer<S>>> {
  const conn = await getConnection()
  if (!conn) throw new AiError('Connect an AI provider (Settings → AI connection) to use AI features.', 'NOT_CONNECTED')
  const selected = await selectedModel()
  if (!selected) throw new AiError('Choose an AI model in Settings → AI connection.', 'NOT_CONNECTED')

  const quota = await dailyQuota()
  if ((await usageToday()).calls >= quota) {
    throw new AiError(`Daily AI quota reached (${quota} calls). Raise it in Settings or continue with the seed bank.`, 'QUOTA')
  }
  if (breaker.openUntil > transport.now()) {
    throw new AiError('AI is temporarily paused after repeated failures. Using the offline seed bank for a minute.', 'UNAVAILABLE')
  }

  const auto = selected === AUTO_MODEL
  const candidates = await candidateModels(conn, selected)
  if (!candidates.length) throw new AiError(`Auto couldn't find a model for ${providerDef(conn.provider).name}. Type a model ID in Settings → AI connection.`, 'MODEL')
  const skipped: { model: string; reason: string }[] = []
  let lastError: unknown = null
  for (const model of candidates) {
    try {
      const result = await runWithModel(conn, model, req)
      breaker.failures = 0
      if (auto) await setKv(AUTO_PICK_KV, { conn: connectionId(conn), model })
      return skipped.length ? { ...result, skipped } : result
    } catch (e) {
      lastError = e
      if (!auto || !(e instanceof AiError) || !SKIPPABLE.has(e.code) || req.signal?.aborted) break
      skipped.push({ model, reason: reasonLabel(e.code) })
    }
  }

  const e = lastError
  if (e instanceof AiError && (e.code === 'UNAVAILABLE' || e.code === 'TIMEOUT' || e.code === 'BAD_RESPONSE')) {
    breaker.failures++
    if (breaker.failures >= BREAKER_THRESHOLD) breaker.openUntil = transport.now() + BREAKER_OPEN_MS
  }
  if (e instanceof AiError && skipped.length > 1) {
    const tried = skipped.map((s) => `${s.model} (${s.reason})`).join(', ')
    const allCredits = skipped.every((s) => s.reason === 'no credit')
    throw new AiError(allCredits ? e.message : `Auto tried ${tried} and none worked. Last error: ${e.message}`, e.code)
  }
  if (e instanceof AiError && !auto && (e.code === 'MODEL' || e.code === 'RATE_LIMIT')) {
    throw new AiError(`${e.message} Choose “Auto” in Settings → AI connection to let the app pick a model that works with your key.`, e.code)
  }
  throw e
}

const reasonLabel = (code: AiError['code']) =>
  code === 'MODEL' ? 'not available' : code === 'RATE_LIMIT' ? 'rate-limited' : code === 'CREDITS' ? 'no credit' : 'rejected the request'

async function runWithModel<S extends z.ZodType>(conn: AiConnection, model: string, req: ChatJsonRequest<S>): Promise<ChatJsonResult<z.infer<S>>> {
  const providerName = providerDef(conn.provider).name
  const jsonSchema = toStrictJsonSchema(req.schema)
  const schemaHint = `Return ONLY a JSON object matching this JSON Schema (no prose, no code fences):\n${JSON.stringify(jsonSchema)}`
  const isAnthropic = providerDef(conn.provider).protocol === 'anthropic'
  const reasoningEffort = EFFORT[await getKv<AnswerSpeed>(SPEED_KV, 'fast')]
  const call = (messages: ChatMessage[], structured: boolean): Call => ({
    model, messages, structured, schemaName: req.schemaName, jsonSchema, temperature: req.temperature ?? 0.4, reasoningEffort,
  })

  const key = `${conn.provider}:${model}`
  let messages = req.messages
  let structured = isAnthropic || !noJsonSchema.has(key)
  if (!structured) messages = withSchemaHint(messages, schemaHint)

  let raw: RawCompletion | null = null
  try {
    try {
      raw = await postWithRetry(conn, call(messages, structured), req.signal)
    } catch (e) {
      if (!isAnthropic && structured && e instanceof RequestError && e.status === 400 && /response_format|structured|json_schema|schema/i.test(e.message)) {
        noJsonSchema.add(key)
        structured = false
        messages = withSchemaHint(req.messages, schemaHint)
        raw = await postWithRetry(conn, call(messages, false), req.signal)
      } else if (e instanceof RequestError) {
        throw new AiError(`${providerName} rejected the request for "${model}": ${e.message}`, 'REQUEST')
      } else throw e
    }

    const usedModel = raw.model ?? model
    const first = parseAndValidate(raw, req.schema)
    await recordUsage(req.feature, usedModel, raw, true)
    if (first.ok) return { data: first.data, model: usedModel }

    // One repair attempt: show the model its own output and the validation errors.
    const repairMessages: ChatMessage[] = [
      ...messages,
      { role: 'assistant', content: raw.choices?.[0]?.message?.content ?? '' },
      { role: 'user', content: `Your JSON was invalid: ${first.error}. Return the corrected JSON object only.\n${schemaHint}` },
    ]
    const repaired = await postWithRetry(conn, call(repairMessages, structured), req.signal)
    const second = parseAndValidate(repaired, req.schema)
    await recordUsage(`${req.feature}:repair`, repaired.model ?? model, repaired, second.ok)
    if (second.ok) return { data: second.data, model: repaired.model ?? model }
    throw new AiError('The AI returned a malformed answer twice. Try again or switch model in Settings.', 'BAD_RESPONSE')
  } catch (e) {
    if (!raw && e instanceof AiError && (e.code === 'UNAVAILABLE' || e.code === 'TIMEOUT')) await recordUsage(req.feature, model, null, false)
    throw e
  }
}

function withSchemaHint(messages: ChatMessage[], hint: string): ChatMessage[] {
  const [first, ...rest] = messages
  if (first?.role === 'system') return [{ role: 'system', content: `${first.content}\n\n${hint}` }, ...rest]
  return [{ role: 'system', content: hint }, ...messages]
}

function parseAndValidate<S extends z.ZodType>(raw: RawCompletion, schema: S):
  { ok: true; data: z.infer<S> } | { ok: false; error: string } {
  const content = raw.choices?.[0]?.message?.content
  if (!content) return { ok: false, error: 'empty response' }
  let parsed: unknown
  try {
    parsed = extractJson(content)
  } catch {
    return { ok: false, error: 'response was not valid JSON' }
  }
  const result = schema.safeParse(parsed)
  if (result.success) return { ok: true, data: result.data }
  return { ok: false, error: result.error.issues.slice(0, 5).map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ') }
}

/** Sends one tiny structured request with the saved connection + model to prove the key, model and CORS all work. */
export async function testConnection(): Promise<{ ok: true; model: string; ms: number; skipped: { model: string; reason: string }[] } | { ok: false; message: string }> {
  const started = transport.now()
  try {
    const r = await chatJson({
      feature: 'connection-test',
      schemaName: 'ConnectionTest',
      schema: z.object({ ok: z.boolean(), language: z.string() }),
      messages: [{ role: 'user', content: 'Connection test. Reply with ok=true and language="Java".' }],
      temperature: 0,
    })
    return { ok: true, model: r.model, ms: transport.now() - started, skipped: r.skipped ?? [] }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) }
  }
}
