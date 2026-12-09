import { getKv, setKv } from '../db/db'
import { transport } from './transport'
import { authHeaders, providerDef, type AiConnection, type ProviderId } from './providers'

export interface ModelInfo {
  id: string
  name: string
  promptPrice: number      // USD per token
  completionPrice: number
  contextLength: number
}

const MODELS_URL = 'https://openrouter.ai/api/v1/models'
const CACHE_KEY = 'ai.modelsCache'
const CACHE_MS = 24 * 3600 * 1000

/**
 * Preferred defaults, in order. The list changes often, so the app reads the live catalogue and only
 * suggests ids that exist today and support structured outputs. The user can pick any listed model.
 */
export const PREFERRED_MODELS = [
  'google/gemini-4-hydrogen',
  'openai/gpt-6.2-sol',
  'qwen/qwen4-max',
  'anthropic/claude-fable-5.2',
  'google/gemini-4-neon',
]

interface RawModel {
  id: string
  name?: string
  context_length?: number
  supported_parameters?: string[]
  pricing?: { prompt?: string; completion?: string }
}

export function parseModels(raw: { data?: RawModel[] }): ModelInfo[] {
  return (raw.data ?? [])
    .filter((m) => m.supported_parameters?.includes('structured_outputs'))
    .filter((m) => !m.id.endsWith(':batch'))
    .map((m) => ({
      id: m.id,
      name: m.name ?? m.id,
      promptPrice: Number(m.pricing?.prompt ?? 0),
      completionPrice: Number(m.pricing?.completion ?? 0),
      contextLength: m.context_length ?? 0,
    }))
    .sort((a, b) => a.id.localeCompare(b.id))
}

/** Non-chat models some providers list alongside chat models. */
const NON_CHAT = /embed|tts|whisper|dall-e|davinci|babbage|moderation|image|imagen|audio|transcrib|realtime|search|aqa|veo|guard|rerank|ocr/i

/** Parses an OpenAI-style or Anthropic `/models` response. */
interface RawProviderModel { id: string; display_name?: string; name?: string; context_length?: number }

export function parseProviderModels(raw: { data?: RawProviderModel[]; models?: { name: string }[] }): ModelInfo[] {
  const rows: RawProviderModel[] = raw.data ?? raw.models?.map((m) => ({ id: m.name })) ?? []
  const seen = new Set<string>()
  return rows
    .map((m): ModelInfo => {
      const id = m.id.replace(/^models\//, '')
      return { id, name: m.display_name ?? (m.name && m.name !== m.id ? m.name : id), promptPrice: 0, completionPrice: 0, contextLength: m.context_length ?? 0 }
    })
    .filter((m) => !NON_CHAT.test(m.id) && !seen.has(m.id) && (seen.add(m.id), true))
    .sort((a, b) => a.id.localeCompare(b.id))
}

/** Lists models for the connected provider (cached 24 h per provider + base URL). */
export async function fetchModels(conn: AiConnection | null = null, force = false): Promise<ModelInfo[]> {
  const provider: ProviderId = conn?.provider ?? 'openrouter'
  const baseUrl = conn?.baseUrl ?? providerDef('openrouter').baseUrl
  const cacheId = `${provider}|${baseUrl}`
  const cached = await getKv<{ at: number; id?: string; models: ModelInfo[] } | null>(CACHE_KEY, null)
  if (!force && cached && cached.id === cacheId && transport.now() - cached.at < CACHE_MS && cached.models.length) return cached.models
  const def = providerDef(provider)
  const url = provider === 'openrouter' ? MODELS_URL : def.protocol === 'anthropic' ? `${baseUrl}/v1/models?limit=100` : `${baseUrl}/models`
  let res: Response
  try {
    res = await transport.fetch(url, { headers: conn && provider !== 'openrouter' ? authHeaders(conn) : {} })
  } catch {
    if (cached?.id === cacheId) return cached.models
    throw new Error(`Could not reach ${def.name} to list models. You can still type a model id.`)
  }
  if (!res.ok) {
    if (cached?.id === cacheId) return cached.models
    throw new Error(`Could not load the ${def.name} model list (HTTP ${res.status}). You can still type a model id.`)
  }
  const json = await res.json()
  const models = provider === 'openrouter' ? parseModels(json as { data?: RawModel[] }) : parseProviderModels(json as Parameters<typeof parseProviderModels>[0])
  await setKv(CACHE_KEY, { at: transport.now(), id: cacheId, models })
  return models
}

/**
 * Per-provider model families, best first. A model only counts as "recommended" if its id matches one of
 * these exactly-shaped patterns, so fine-tunes, dated snapshots, previews and special-purpose variants
 * (e.g. `gpt-6.2-astra-healthcare`, `gpt-5-2025-08-07`, `ft:gpt-…`) are never auto-picked.
 * Within a family the newest version wins. The user can still choose any listed model manually.
 */
const FAMILIES: Partial<Record<ProviderId, RegExp[]>> = {
  openai: [/^gpt-\d+(\.\d+)?-mini$/, /^gpt-\d+(\.\d+)?$/, /^o\d+-mini$/, /^gpt-\d+(\.\d+)?-nano$/],
  anthropic: [/^claude-sonnet-[\d-]+$/, /^claude-[\d-]+-sonnet(-[\d]+)?$/, /^claude-haiku-[\d-]+$/, /^claude-opus-[\d-]+$/, /^claude-[\d-]+-haiku(-[\d]+)?$/],
  gemini: [/^gemini-\d+(\.\d+)?-flash$/, /^gemini-\d+(\.\d+)?-pro$/, /^gemini-\d+(\.\d+)?-flash-lite$/],
  groq: [/^openai\/gpt-oss-120b$/, /^llama-\d+(\.\d+)?-70b-versatile$/, /^openai\/gpt-oss-20b$/, /^(qwen|moonshotai|meta-llama)\/[\w.-]+$/],
  mistral: [/^mistral-medium-latest$/, /^mistral-large-latest$/, /^mistral-small-latest$/],
  deepseek: [/^deepseek-chat$/, /^deepseek-reasoner$/],
  xai: [/^grok-\d+(\.\d+)?-fast(-non-reasoning)?$/, /^grok-\d+(\.\d+)?-mini$/, /^grok-\d+(\.\d+)?$/],
}

/** Version numbers in an id, ignoring 8-digit dates, for "newest first" ordering. gpt-6.2 → [6, 2]. */
function versionOf(id: string): number[] {
  return (id.replace(/\d{8}/g, '').match(/\d+/g) ?? []).map(Number)
}
function newerFirst(a: string, b: string) {
  const va = versionOf(a), vb = versionOf(b)
  for (let i = 0; i < Math.max(va.length, vb.length); i++) {
    const d = (vb[i] ?? -1) - (va[i] ?? -1)
    if (d) return d
  }
  // an undated alias beats a dated snapshot of the same version
  return a.length - b.length
}

/** Models to try in Auto mode, best first. Empty if nothing in the list looks like a current general model. */
export function rankModels(models: ModelInfo[], provider: ProviderId = 'openrouter'): string[] {
  const ids = models.map((m) => m.id)
  if (provider === 'openrouter') {
    const preferred = PREFERRED_MODELS.filter((id) => ids.includes(id))
    // then the cheapest non-free models with a large context (free tiers are heavily rate limited)
    const paid = models.filter((m) => m.promptPrice > 0 && m.contextLength >= 64_000 && !preferred.includes(m.id))
    paid.sort((a, b) => a.promptPrice + a.completionPrice - (b.promptPrice + b.completionPrice))
    return [...preferred, ...paid.map((m) => m.id)]
  }
  const families = FAMILIES[provider]
  if (!families) return ids  // Ollama / custom: the server's own order
  const out: string[] = []
  for (const re of families) out.push(...ids.filter((id) => re.test(id) && !out.includes(id)).sort(newerFirst))
  return out
}

export function pickDefaultModel(models: ModelInfo[], provider: ProviderId = 'openrouter'): string | null {
  return rankModels(models, provider)[0] ?? models[0]?.id ?? null
}

export const formatPricePerMillion = (perToken: number) =>
  perToken === 0 ? 'free' : `$${(perToken * 1_000_000).toFixed(perToken * 1_000_000 < 1 ? 2 : 1)}/M`
