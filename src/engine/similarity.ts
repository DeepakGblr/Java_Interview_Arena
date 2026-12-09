/** Character-trigram cosine similarity: the local replacement for pgvector duplicate detection (ADR-0009). */
export const normaliseText = (s: string) =>
  s.toLowerCase().replace(/```[\s\S]*?```/g, (m) => m.replace(/\s+/g, ' ')).replace(/[^a-z0-9]+/g, ' ').trim()

export function trigrams(s: string): Map<string, number> {
  const t = ` ${normaliseText(s)} `
  const m = new Map<string, number>()
  for (let i = 0; i < t.length - 2; i++) {
    const g = t.slice(i, i + 3)
    m.set(g, (m.get(g) ?? 0) + 1)
  }
  return m
}

export function cosine(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0
  let na = 0
  let nb = 0
  for (const [k, v] of a) {
    na += v * v
    const w = b.get(k)
    if (w) dot += v * w
  }
  for (const v of b.values()) nb += v * v
  return na && nb ? dot / Math.sqrt(na * nb) : 0
}

export const DUPLICATE_THRESHOLD = 0.82

export function findDuplicate<T extends { title: string; body: string }>(candidate: { title: string; body: string }, corpus: T[], threshold = DUPLICATE_THRESHOLD): T | null {
  const c = trigrams(`${candidate.title} ${candidate.body}`)
  let best: T | null = null
  let bestSim = 0
  for (const q of corpus) {
    const s = cosine(c, trigrams(`${q.title} ${q.body}`))
    if (s > bestSim) { bestSim = s; best = q }
  }
  return bestSim >= threshold ? best : null
}

export async function contentHash(text: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normaliseText(text)))
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
