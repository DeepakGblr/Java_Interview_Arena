import type { Attempt } from '../domain/types'

export const MASTERY_HALF_LIFE_DAYS = 30
const DAY = 86_400_000

/**
 * Topic mastery (0–100): recency-weighted average of evaluated scores, adjusted for difficulty and
 * assistance (§9.1). Harder questions weigh more; hints and revealed solutions weigh less. A small prior
 * at 0 keeps one lucky answer from showing 100%.
 */
export function attemptWeight(a: Pick<Attempt, 'createdAt' | 'difficulty' | 'hintsUsed' | 'revealed'>, now: number): number {
  const ageDays = Math.max(0, (now - a.createdAt) / DAY)
  const recency = 0.5 ** (ageDays / MASTERY_HALF_LIFE_DAYS)
  const difficulty = 0.6 + 0.2 * Math.min(5, Math.max(1, a.difficulty))
  const assistance = a.revealed ? 0.4 : Math.max(0.4, 1 - 0.15 * a.hintsUsed)
  return recency * difficulty * assistance
}

const PRIOR_WEIGHT = 0.6

export function computeMastery(attempts: Pick<Attempt, 'createdAt' | 'difficulty' | 'hintsUsed' | 'revealed' | 'score'>[], now = Date.now()): number {
  if (attempts.length === 0) return 0
  let num = 0
  let den = PRIOR_WEIGHT
  for (const a of attempts) {
    const w = attemptWeight(a, now)
    num += w * a.score * 10
    den += w
  }
  return Math.round((num / den) * 10) / 10
}

export const MASTERY_BAR = 70
