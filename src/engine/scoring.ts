import type { Verdict } from '../domain/types'

export const HINT_PENALTY = 1          // points per hint (§5.3 "Hint costs score")
export const PASS_SCORE = 6             // below this Teaching Mode is offered (§7)

export const clampScore = (n: number) => Math.max(0, Math.min(10, Math.round(n * 10) / 10))

export function verdictFor(score: number, meetsBar = true): Verdict {
  let v: Verdict = score >= 8.5 ? 'STRONG_HIRE' : score >= 7 ? 'HIRE' : score >= 5.5 ? 'LEAN_HIRE' : score >= 3.5 ? 'LEAN_NO' : 'NO_HIRE'
  if (!meetsBar && (v === 'STRONG_HIRE' || v === 'HIRE')) v = 'LEAN_HIRE'
  return v
}

/** Single-correct: all or nothing. Multi-correct: (right picks − wrong picks) / #correct, floored at 0. */
export function mcqScore(selected: number[], correct: number[]): number {
  const sel = new Set(selected)
  if (correct.length === 1) return sel.size === 1 && sel.has(correct[0]!) ? 10 : 0
  const right = correct.filter((c) => sel.has(c)).length
  const wrong = [...sel].filter((s) => !correct.includes(s)).length
  return clampScore(Math.max(0, (right - wrong) / correct.length) * 10)
}

export const applyHintPenalty = (score: number, hintsUsed: number) => clampScore(score - hintsUsed * HINT_PENALTY)

export const VERDICT_LABEL: Record<Verdict, string> = {
  STRONG_HIRE: 'Strong hire', HIRE: 'Hire', LEAN_HIRE: 'Lean hire', LEAN_NO: 'Lean no', NO_HIRE: 'No hire',
}
