import { db, getKv, setKv } from '../db/db'
import { getAuth } from './auth'

/**
 * Bring-your-own-key (ADR-0010). Two wire protocols cover every provider:
 *  - 'openai':    POST {baseUrl}/chat/completions with Bearer auth (OpenAI, OpenRouter, Gemini's OpenAI
 *                 endpoint, Groq, Mistral, DeepSeek, xAI, Ollama, any compatible server)
 *  - 'anthropic': POST {baseUrl}/v1/messages with x-api-key; structured output via a forced tool call.
 */
export type ProviderId = 'openrouter' | 'openai' | 'anthropic' | 'gemini' | 'groq' | 'mistral' | 'deepseek' | 'xai' | 'ollama' | 'custom'

export interface ProviderDef {
  id: ProviderId
  name: string
  protocol: 'openai' | 'anthropic'
  baseUrl: string
  keyUrl?: string            // where users create a key
  keyHint?: string           // placeholder, e.g. "sk-…"
  needsKey: boolean
  editableBaseUrl?: boolean
  /** Model ids Auto tries when the provider's model list cannot be fetched. */
  suggestions: string[]
  billingUrl?: string
  /** Extra advice shown when the provider says the account has no credit. */
  creditHint?: string
  /** Accepts OpenAI's `reasoning_effort` (used for the answer-speed setting). */
  reasoningEffort?: boolean
  note?: string
}

export const PROVIDERS: ProviderDef[] = [
  { id: 'openrouter', name: 'OpenRouter', protocol: 'openai', baseUrl: 'https://openrouter.ai/api/v1', keyUrl: 'https://openrouter.ai/settings/keys', keyHint: 'sk-or-…', needsKey: true, suggestions: [], billingUrl: 'https://openrouter.ai/settings/credits',
    note: 'One key for hundreds of models. Sign in (no key copying) or paste a key.' },
  { id: 'openai', name: 'OpenAI', protocol: 'openai', baseUrl: 'https://api.openai.com/v1', keyUrl: 'https://platform.openai.com/api-keys', keyHint: 'sk-…', needsKey: true, suggestions: ['gpt-5-mini', 'gpt-4.1-mini', 'gpt-4o-mini'], billingUrl: 'https://platform.openai.com/settings/organization/billing' , reasoningEffort: true },
  { id: 'anthropic', name: 'Anthropic (Claude)', protocol: 'anthropic', baseUrl: 'https://api.anthropic.com', keyUrl: 'https://console.anthropic.com/settings/keys', keyHint: 'sk-ant-…', needsKey: true, suggestions: ['claude-sonnet-4-5', 'claude-haiku-4-5'], billingUrl: 'https://console.anthropic.com/settings/billing',
    note: 'Needs API credit in the Claude Console. A Claude Pro/Max subscription does not cover API keys on its own.',
    creditHint: 'A Claude Pro/Max/Ultra subscription is billed separately from the API: buy Console credits, or on Max/Ultra/Team claim your monthly API credit by linking your Console organization (claude.ai → Settings → Billing → API credits → Link organization).' },
  { id: 'gemini', name: 'Google Gemini', protocol: 'openai', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', keyUrl: 'https://aistudio.google.com/apikey', keyHint: 'AIza…', needsKey: true, suggestions: ['gemini-2.5-flash', 'gemini-2.5-flash-lite'], billingUrl: 'https://aistudio.google.com/usage',
    note: 'Uses Gemini\'s OpenAI-compatible endpoint. Free-tier keys are available in Google AI Studio.', reasoningEffort: true },
  { id: 'groq', name: 'Groq', protocol: 'openai', baseUrl: 'https://api.groq.com/openai/v1', keyUrl: 'https://console.groq.com/keys', keyHint: 'gsk_…', needsKey: true, suggestions: ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile'] , reasoningEffort: true },
  { id: 'mistral', name: 'Mistral', protocol: 'openai', baseUrl: 'https://api.mistral.ai/v1', keyUrl: 'https://console.mistral.ai/api-keys', needsKey: true, suggestions: ['mistral-medium-latest', 'mistral-small-latest'] },
  { id: 'deepseek', name: 'DeepSeek', protocol: 'openai', baseUrl: 'https://api.deepseek.com/v1', keyUrl: 'https://platform.deepseek.com/api_keys', keyHint: 'sk-…', needsKey: true, suggestions: ['deepseek-chat'], billingUrl: 'https://platform.deepseek.com/top_up' },
  { id: 'xai', name: 'xAI (Grok)', protocol: 'openai', baseUrl: 'https://api.x.ai/v1', keyUrl: 'https://console.x.ai', keyHint: 'xai-…', needsKey: true, suggestions: ['grok-4-fast', 'grok-3-mini'] , reasoningEffort: true },
  { id: 'ollama', name: 'Ollama (local)', protocol: 'openai', baseUrl: 'http://localhost:11434/v1', needsKey: false, editableBaseUrl: true, suggestions: [],
    note: 'Runs models on your own machine. Start Ollama with OLLAMA_ORIGINS set to this site\'s origin so the browser may call it.' },
  { id: 'custom', name: 'Other OpenAI-compatible', protocol: 'openai', baseUrl: '', needsKey: false, editableBaseUrl: true, suggestions: [],
    note: 'Any server exposing /chat/completions (LM Studio, vLLM, Together, Fireworks, Azure OpenAI v1, a company gateway…). It must allow browser (CORS) requests.' },
]

export const providerDef = (id: ProviderId) => PROVIDERS.find((p) => p.id === id)!

export interface AiConnection {
  provider: ProviderId
  apiKey: string            // '' when not needed
  baseUrl: string
  via: 'oauth' | 'key'
  savedAt: number
}

export const CONN_KV = 'ai.conn'
/** `ai.model` value meaning "pick the best available model for me, and fall back if it fails". */
export const AUTO_MODEL = 'auto'
/** Which model Auto settled on for which connection: { conn: connectionId, model }. */
export const AUTO_PICK_KV = 'ai.autoModel'
export const connectionId = (c: AiConnection) => `${c.provider}|${c.baseUrl}|${c.savedAt}`

/** Current connection. Falls back to a legacy OpenRouter OAuth sign-in stored before BYOK existed. */
export async function getConnection(): Promise<AiConnection | null> {
  const conn = await getKv<AiConnection | null>(CONN_KV, null)
  if (conn) return conn
  const legacy = await getAuth()
  if (legacy) return { provider: 'openrouter', apiKey: legacy.key, baseUrl: providerDef('openrouter').baseUrl, via: 'oauth', savedAt: legacy.obtainedAt }
  return null
}

export async function saveConnection(c: Omit<AiConnection, 'savedAt'>, model?: string | null) {
  await setKv(CONN_KV, { ...c, baseUrl: c.baseUrl.replace(/\/+$/, ''), savedAt: Date.now() })
  if (model !== undefined) await setKv('ai.model', model)
}

/** Forgets the key and model on this device (also clears a legacy OAuth sign-in). */
export async function disconnect() {
  await db.kv.bulkDelete([CONN_KV, 'ai.auth', 'ai.model', 'ai.modelsCache', AUTO_PICK_KV])
}

export function validateConnection(c: Pick<AiConnection, 'provider' | 'apiKey' | 'baseUrl'>): string | null {
  const def = providerDef(c.provider)
  if (def.needsKey && c.apiKey.trim().length < 8) return `Enter your ${def.name} API key.`
  let url: URL
  try { url = new URL(c.baseUrl) } catch { return 'Enter a valid base URL, e.g. https://api.example.com/v1' }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.protocol !== 'https:' && !local) return 'The base URL must use https:// (plain http is only allowed for localhost).'
  return null
}

/** Headers for a request to this provider. Keys only ever go to the provider's own base URL. */
export function authHeaders(c: AiConnection): Record<string, string> {
  const def = providerDef(c.provider)
  if (def.protocol === 'anthropic') {
    return { 'x-api-key': c.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }
  }
  const h: Record<string, string> = {}
  if (c.apiKey) h.Authorization = `Bearer ${c.apiKey}`
  if (c.provider === 'openrouter') {
    h['HTTP-Referer'] = typeof location !== 'undefined' ? location.origin : 'https://localhost'
    h['X-Title'] = 'Java Interview Arena'
  }
  return h
}

export const maskKey = (k: string) => (k.length <= 10 ? '••••' : `${k.slice(0, 6)}…${k.slice(-4)}`)
