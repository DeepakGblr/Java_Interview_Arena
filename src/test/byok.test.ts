import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { z } from 'zod'
import { db, getKv, setKv } from '../db/db'
import { chatJson, classifyError, resetBreaker, testConnection, transport, usageToday } from '../ai/client'
import { fetchModels, parseProviderModels, pickDefaultModel, rankModels } from '../ai/models'
import { authHeaders, CONN_KV, disconnect, getConnection, maskKey, providerDef, saveConnection, validateConnection, type AiConnection } from '../ai/providers'
import { exportAll } from '../db/backup'

interface Captured { url: string; headers: Record<string, string>; body: Record<string, unknown> | null }
let calls: Captured[] = []
const realFetch = transport.fetch
const Schema = z.object({ ok: z.boolean(), language: z.string() })

function respond(handler: (c: Captured) => Response | Promise<Response>) {
  transport.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const c: Captured = {
      url: String(input),
      headers: Object.fromEntries(Object.entries((init?.headers as Record<string, string>) ?? {}).map(([k, v]) => [k.toLowerCase(), v])),
      body: init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : null,
    }
    calls.push(c)
    return handler(c)
  }) as typeof fetch
}
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
const openAiOk = (content: unknown) => json({ choices: [{ message: { role: 'assistant', content: JSON.stringify(content) } }], usage: { prompt_tokens: 10, completion_tokens: 5 } })

async function connect(c: Omit<AiConnection, 'savedAt' | 'via'>, model: string) {
  await saveConnection({ ...c, via: 'key' }, model)
}
const ask = () => chatJson({ feature: 't', schemaName: 'ConnectionTest', schema: Schema, messages: [{ role: 'system', content: 'be strict' }, { role: 'user', content: 'hi' }] })

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  resetBreaker()
  calls = []
  transport.sleep = async () => {}
})
afterEach(() => { transport.fetch = realFetch })

describe('BYOK connection storage', () => {
  it('saves, reads and forgets a connection; strips trailing slashes', async () => {
    await saveConnection({ provider: 'custom', apiKey: '', baseUrl: 'https://llm.example.com/v1///', via: 'key' }, 'my-model')
    const c = await getConnection()
    expect(c?.baseUrl).toBe('https://llm.example.com/v1')
    expect(await getKv('ai.model', null)).toBe('my-model')
    await disconnect()
    expect(await getConnection()).toBeNull()
    expect(await getKv('ai.model', null)).toBeNull()
  })

  it('migrates a legacy OpenRouter OAuth sign-in', async () => {
    await setKv('ai.auth', { key: 'sk-or-v1-legacy', obtainedAt: 1, limitUsd: 5, expiration: '30-days' })
    expect(await getConnection()).toMatchObject({ provider: 'openrouter', apiKey: 'sk-or-v1-legacy', via: 'oauth' })
  })

  it('validates keys and base URLs', () => {
    expect(validateConnection({ provider: 'openai', apiKey: '', baseUrl: providerDef('openai').baseUrl })).toMatch(/API key/)
    expect(validateConnection({ provider: 'openai', apiKey: 'sk-12345678', baseUrl: providerDef('openai').baseUrl })).toBeNull()
    expect(validateConnection({ provider: 'custom', apiKey: '', baseUrl: 'not a url' })).toMatch(/valid base URL/)
    expect(validateConnection({ provider: 'custom', apiKey: '', baseUrl: 'http://evil.example.com/v1' })).toMatch(/https/)
    expect(validateConnection({ provider: 'ollama', apiKey: '', baseUrl: 'http://localhost:11434/v1' })).toBeNull()
  })

  it('never exports keys in backups', async () => {
    await connect({ provider: 'openai', apiKey: 'sk-secret-123456', baseUrl: providerDef('openai').baseUrl }, 'gpt-x')
    expect(JSON.stringify(await exportAll())).not.toContain('sk-secret-123456')
  })

  it('masks keys for display', () => {
    expect(maskKey('sk-ant-api03-abcdefghijkl')).toBe('sk-ant…ijkl')
    expect(maskKey('short')).toBe('••••')
  })
})

describe('provider adapters', () => {
  it('OpenAI: Bearer auth, json_schema, no OpenRouter-only headers or params', async () => {
    await connect({ provider: 'openai', apiKey: 'sk-test-123456', baseUrl: providerDef('openai').baseUrl }, 'gpt-x')
    respond(() => openAiOk({ ok: true, language: 'Java' }))
    const r = await ask()
    expect(r.data).toEqual({ ok: true, language: 'Java' })
    const c = calls[0]!
    expect(c.url).toBe('https://api.openai.com/v1/chat/completions')
    expect(c.headers.authorization).toBe('Bearer sk-test-123456')
    expect(c.headers['http-referer']).toBeUndefined()
    expect(c.body?.usage).toBeUndefined()
    expect((c.body?.response_format as { type: string }).type).toBe('json_schema')
  })

  it('OpenRouter adds attribution headers and usage accounting', async () => {
    await connect({ provider: 'openrouter', apiKey: 'sk-or-v1-x', baseUrl: providerDef('openrouter').baseUrl }, 'a/b')
    respond(() => openAiOk({ ok: true, language: 'Java' }))
    await ask()
    expect(calls[0]!.headers['x-title']).toBe('Java Interview Arena')
    expect(calls[0]!.body?.usage).toEqual({ include: true })
  })

  it('Anthropic: browser-access headers, system prompt, forced tool call parsed back', async () => {
    await connect({ provider: 'anthropic', apiKey: 'sk-ant-test-1234', baseUrl: providerDef('anthropic').baseUrl }, 'claude-x')
    respond(() => json({ content: [{ type: 'tool_use', name: 'ConnectionTest', input: { ok: true, language: 'Java' } }], usage: { input_tokens: 30, output_tokens: 9 } }))
    const r = await ask()
    expect(r.data.language).toBe('Java')
    const c = calls[0]!
    expect(c.url).toBe('https://api.anthropic.com/v1/messages')
    expect(c.headers['x-api-key']).toBe('sk-ant-test-1234')
    expect(c.headers['anthropic-dangerous-direct-browser-access']).toBe('true')
    expect(c.headers.authorization).toBeUndefined()
    expect(c.body?.system).toContain('be strict')
    expect((c.body?.messages as { role: string }[]).every((m) => m.role !== 'system')).toBe(true)
    expect(c.body?.tool_choice).toMatchObject({ type: 'tool', name: 'ConnectionTest' })
    expect((await usageToday()).tokens).toBe(39)
  })

  it('custom base URL (Ollama) works without a key', async () => {
    await connect({ provider: 'ollama', apiKey: '', baseUrl: 'http://localhost:11434/v1' }, 'qwen3')
    respond(() => openAiOk({ ok: true, language: 'Java' }))
    await ask()
    expect(calls[0]!.url).toBe('http://localhost:11434/v1/chat/completions')
    expect(calls[0]!.headers.authorization).toBeUndefined()
  })

  it('retries without temperature when a model rejects it', async () => {
    await connect({ provider: 'openai', apiKey: 'sk-test-123456', baseUrl: providerDef('openai').baseUrl }, 'o-reasoner')
    respond((c) => (c.body && 'temperature' in c.body ? json({ error: { message: "Unsupported parameter: 'temperature'" } }, 400) : openAiOk({ ok: true, language: 'Java' })))
    const r = await ask()
    expect(r.data.ok).toBe(true)
    expect(calls.at(-1)!.body).not.toHaveProperty('temperature')
  })

  it('explains auth and CORS/network failures by provider name', async () => {
    await connect({ provider: 'groq', apiKey: 'gsk_test_1234', baseUrl: providerDef('groq').baseUrl }, 'm')
    respond(() => json({ error: { message: 'Invalid API Key' } }, 401))
    await expect(ask()).rejects.toThrow(/Groq/)
    resetBreaker()
    respond(() => { throw new TypeError('Failed to fetch') })
    await expect(ask()).rejects.toThrow(/CORS|reach/i)
  })

  it('testConnection reports success and failure without throwing', async () => {
    await connect({ provider: 'mistral', apiKey: 'mistral-key-1', baseUrl: providerDef('mistral').baseUrl }, 'mistral-medium-latest')
    respond(() => openAiOk({ ok: true, language: 'Java' }))
    expect(await testConnection()).toMatchObject({ ok: true, model: 'mistral-medium-latest' })
    respond(() => json({ error: { message: 'nope' } }, 403))
    expect(await testConnection()).toMatchObject({ ok: false })
  })

  it('auth headers only carry the key for the matching protocol', () => {
    const a = authHeaders({ provider: 'anthropic', apiKey: 'k', baseUrl: '', via: 'key', savedAt: 0 })
    expect(a).not.toHaveProperty('Authorization')
    const o = authHeaders({ provider: 'deepseek', apiKey: 'k', baseUrl: '', via: 'key', savedAt: 0 })
    expect(o).toEqual({ Authorization: 'Bearer k' })
  })
})

describe('provider model lists', () => {
  it('parses OpenAI-style and Gemini-style lists, dropping non-chat models', () => {
    const m = parseProviderModels({ data: [{ id: 'gpt-x-mini' }, { id: 'text-embedding-3-large' }, { id: 'whisper-1' }, { id: 'models/gemini-9-flash', display_name: 'Gemini 9 Flash' }, { id: 'gpt-x-mini' }] })
    expect(m.map((x) => x.id)).toEqual(['gemini-9-flash', 'gpt-x-mini'])
    expect(m[0]!.name).toBe('Gemini 9 Flash')
  })

  it('fetches Anthropic models with its headers and caches per provider', async () => {
    const conn: AiConnection = { provider: 'anthropic', apiKey: 'sk-ant-1234', baseUrl: 'https://api.anthropic.com', via: 'key', savedAt: 0 }
    respond(() => json({ data: [{ id: 'claude-haiku-9', display_name: 'Haiku 9' }, { id: 'claude-sonnet-9', display_name: 'Sonnet 9' }] }))
    const models = await fetchModels(conn, true)
    expect(calls[0]!.url).toBe('https://api.anthropic.com/v1/models?limit=100')
    expect(calls[0]!.headers['x-api-key']).toBe('sk-ant-1234')
    expect(pickDefaultModel(models, 'anthropic')).toBe('claude-sonnet-9')
    await fetchModels(conn)
    expect(calls).toHaveLength(1)
    expect(await getKv(CONN_KV, null)).toBeNull() // listing models never saves a connection by itself
  })

  it('picks sensible defaults per provider', () => {
    const ids = (...xs: string[]) => xs.map((id) => ({ id, name: id, promptPrice: 0, completionPrice: 0, contextLength: 0 }))
    expect(pickDefaultModel(ids('gpt-9', 'gpt-9-mini', 'gpt-9-nano'), 'openai')).toBe('gpt-9-mini')
    expect(pickDefaultModel(ids('gemini-9-pro', 'gemini-9-flash', 'gemini-9-flash-lite'), 'gemini')).toBe('gemini-9-flash')
    expect(pickDefaultModel(ids('deepseek-chat', 'deepseek-reasoner'), 'deepseek')).toBe('deepseek-chat')
    expect(pickDefaultModel(ids('anything'), 'custom')).toBe('anything')
    expect(pickDefaultModel([], 'custom')).toBeNull()
  })
})

describe('Auto model (BYOK)', () => {
  const OPENAI_LIST = { data: ['gpt-6.2-astra-healthcare', 'gpt-9-mini', 'gpt-9', 'gpt-8-mini', 'ft:gpt-9-mini:acme::x', 'gpt-9-2026-01-01', 'gpt-10-nano', 'text-embedding-9'].map((id) => ({ id })) }
  const err = (status: number, message: string, code = '', type = '') => json({ error: { message, code, type } }, status)
  const RATE_MSG = 'Rate limit reached for gpt-9 in organization org-x on tokens per min (TPM). You can increase your rate limit by adding a payment method at https://platform.openai.com/account/billing.'
  const autoConnect = () => saveConnection({ provider: 'openai', apiKey: 'sk-proj-test-1234', baseUrl: providerDef('openai').baseUrl, via: 'key' }, 'auto')
  const modelOf = (c: Captured) => c.body?.model as string

  it('ranks only current general models, newest first, never fine-tunes or odd variants', () => {
    const models = parseProviderModels(OPENAI_LIST)
    expect(rankModels(models, 'openai')).toEqual(['gpt-9-mini', 'gpt-8-mini', 'gpt-9', 'gpt-10-nano'])
    const claude = parseProviderModels({ data: ['claude-3-5-sonnet-20241022', 'claude-sonnet-4-20250514', 'claude-sonnet-4-5-20250929', 'claude-haiku-4-5-20251001'].map((id) => ({ id })) })
    expect(rankModels(claude, 'anthropic').slice(0, 2)).toEqual(['claude-sonnet-4-5-20250929', 'claude-sonnet-4-20250514'])
  })

  it('skips a model the key cannot use and a rate-limited one, then remembers the one that works', async () => {
    await autoConnect()
    respond((c) => {
      if (c.url.endsWith('/models')) return json(OPENAI_LIST)
      if (modelOf(c) === 'gpt-9-mini') return err(404, 'The model `gpt-9-mini` does not exist or you do not have access to it.', 'model_not_found')
      if (modelOf(c) === 'gpt-8-mini') return err(429, RATE_MSG, 'rate_limit_exceeded', 'tokens')
      return openAiOk({ ok: true, language: 'Java' })
    })
    const r = await ask()
    expect(r.model).toBe('gpt-9')
    expect(r.skipped).toEqual([{ model: 'gpt-9-mini', reason: 'not available' }, { model: 'gpt-8-mini', reason: 'rate-limited' }])
    expect(await getKv<{ model: string } | null>('ai.autoModel', null)).toMatchObject({ model: 'gpt-9' })
    calls = []
    await ask()
    expect(calls.filter((c) => c.url.endsWith('/chat/completions')).map(modelOf)).toEqual(['gpt-9'])
  })

  it('a rate-limit message that mentions billing is not reported as "out of credits"', async () => {
    await saveConnection({ provider: 'openai', apiKey: 'sk-proj-test-1234', baseUrl: providerDef('openai').baseUrl, via: 'key' }, 'gpt-9')
    respond(() => err(429, RATE_MSG, 'rate_limit_exceeded', 'tokens'))
    const e = await ask().then(() => { throw new Error('expected failure') }, (x: unknown) => x as Error & { code: string })
    expect(e.code).toBe('RATE_LIMIT')
    expect(e.message).toMatch(/rate-limiting "gpt-9".*Auto/)
  })

  it('a manual model that is unavailable fails once and suggests Auto', async () => {
    await saveConnection({ provider: 'openai', apiKey: 'sk-proj-test-1234', baseUrl: providerDef('openai').baseUrl, via: 'key' }, 'gpt-6.2-astra-healthcare')
    respond(() => err(403, 'Project `proj_x` does not have access to model `gpt-6.2-astra-healthcare`', 'model_not_found'))
    await expect(ask()).rejects.toThrow(/isn't available to this OpenAI key.*Auto/)
    expect(calls).toHaveLength(1)
  })

  it('a real "no credit" account error stays clear and links to billing', async () => {
    await autoConnect()
    respond((c) => (c.url.endsWith('/models') ? json(OPENAI_LIST) : err(429, 'You exceeded your current quota, please check your plan and billing details.', 'insufficient_quota', 'insufficient_quota')))
    const e = await ask().then(() => { throw new Error('expected failure') }, (x: unknown) => x as Error & { code: string })
    expect(e.code).toBe('CREDITS')
    expect(e.message).toContain('https://platform.openai.com/settings/organization/billing')
    expect(calls.filter((c) => c.url.endsWith('/chat/completions')).length).toBeLessThanOrEqual(4)
  })

  it('uses built-in suggestions when the model list is unavailable, and forgets the pick on a new connection', async () => {
    await autoConnect()
    respond((c) => (c.url.endsWith('/models') ? err(500, 'boom') : openAiOk({ ok: true, language: 'Java' })))
    expect((await ask()).model).toBe(providerDef('openai').suggestions[0])
    await saveConnection({ provider: 'openai', apiKey: 'sk-proj-other-123', baseUrl: providerDef('openai').baseUrl, via: 'key' }, 'auto')
    respond((c) => (c.url.endsWith('/models') ? json(OPENAI_LIST) : openAiOk({ ok: true, language: 'Java' })))
    expect((await ask()).model).toBe('gpt-9-mini')
  })

  it('does not fall back on a rejected key', async () => {
    await autoConnect()
    respond((c) => (c.url.endsWith('/models') ? json(OPENAI_LIST) : err(401, 'Incorrect API key provided', 'invalid_api_key')))
    await expect(ask()).rejects.toThrow(/key was rejected/)
    expect(calls.filter((c) => c.url.endsWith('/chat/completions'))).toHaveLength(1)
  })

  it('classifies provider errors', () => {
    const e = (message: string, code = '', type = '') => ({ message, code, type })
    expect(classifyError(403, e('Project `p` does not have access to model `m`'))).toBe('MODEL')
    expect(classifyError(403, e('Forbidden'))).toBe('AUTH')
    expect(classifyError(400, e('Your credit balance is too low to access the Anthropic API.'))).toBe('CREDITS')
    expect(classifyError(400, e('model: claude-x', '', 'not_found_error'))).toBe('MODEL')
    expect(classifyError(429, e('Rate limit reached… https://platform.openai.com/account/billing', 'rate_limit_exceeded'))).toBe('RATE')
    expect(classifyError(503, e('overloaded'))).toBe('TRANSIENT')
  })
})

describe('answer speed and provider hints', () => {
  const gemini = () => saveConnection({ provider: 'gemini', apiKey: 'AIza-test-1234', baseUrl: providerDef('gemini').baseUrl, via: 'key' }, 'gemini-9-flash')

  it('asks thinking models for low reasoning effort by default (fast answers)', async () => {
    await gemini()
    respond(() => openAiOk({ ok: true, language: 'Java' }))
    await ask()
    expect(calls[0]!.body?.reasoning_effort).toBe('low')
  })

  it('model default / thorough settings change or omit the effort', async () => {
    await gemini()
    respond(() => openAiOk({ ok: true, language: 'Java' }))
    await setKv('ai.speed', 'default')
    await ask()
    expect(calls[0]!.body).not.toHaveProperty('reasoning_effort')
    await setKv('ai.speed', 'thorough')
    await ask()
    expect(calls[1]!.body?.reasoning_effort).toBe('high')
  })

  it('drops reasoning_effort for a model that rejects it', async () => {
    await saveConnection({ provider: 'openai', apiKey: 'sk-test-123456', baseUrl: providerDef('openai').baseUrl, via: 'key' }, 'gpt-4.1-mini')
    respond((c) => (c.body && 'reasoning_effort' in c.body
      ? json({ error: { message: 'Unrecognized request argument supplied: reasoning_effort' } }, 400)
      : openAiOk({ ok: true, language: 'Java' })))
    expect((await ask()).data.ok).toBe(true)
    expect(calls).toHaveLength(2)
  })

  it('never sends reasoning_effort to providers that do not take it', async () => {
    await saveConnection({ provider: 'anthropic', apiKey: 'sk-ant-test-1234', baseUrl: providerDef('anthropic').baseUrl, via: 'key' }, 'claude-x')
    respond(() => json({ content: [{ type: 'tool_use', name: 'ConnectionTest', input: { ok: true, language: 'Java' } }] }))
    await ask()
    expect(calls[0]!.body).not.toHaveProperty('reasoning_effort')
  })

  it('explains that a Claude subscription does not fund an API key', async () => {
    await saveConnection({ provider: 'anthropic', apiKey: 'sk-ant-test-1234', baseUrl: providerDef('anthropic').baseUrl, via: 'key' }, 'claude-x')
    respond(() => json({ type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.' } }, 400))
    await expect(ask()).rejects.toThrow(/subscription is billed separately from the API.*Link organization/)
  })
})
