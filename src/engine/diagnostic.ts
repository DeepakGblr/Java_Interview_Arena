import type { LevelCode } from '../domain/types'
import { levelCode, levelNo } from '../domain/types'

/** Adaptive onboarding diagnostic (§9.3): a staircase over levels, ~20–25 minutes. */
export const DIAGNOSTIC = { questions: 14, minutes: 25, passRate: 0.6, minPerLevel: 2 }

export interface DiagAnswer { questionId: string; level: LevelCode; correct: boolean; subjectCode: string }

/** Correct → one level up, wrong → one level down (clamped to L1..L7). */
export const nextDiagnosticLevel = (current: LevelCode, correct: boolean): LevelCode =>
  levelCode(levelNo(current) + (correct ? 1 : -1))

/**
 * Assigned level = the highest level where the candidate answered ≥60% correctly with at least two questions,
 * provided no lower level that was tested scored below 50%. Falls back to one below the self-reported level.
 */
export function assignLevel(answers: DiagAnswer[], startLevel: LevelCode): LevelCode {
  const per = new Map<number, { c: number; n: number }>()
  for (const a of answers) {
    const k = levelNo(a.level)
    const e = per.get(k) ?? { c: 0, n: 0 }
    e.n++
    if (a.correct) e.c++
    per.set(k, e)
  }
  let best = 0
  for (let l = 1; l <= 7; l++) {
    const e = per.get(l)
    if (!e) continue
    if (e.n >= DIAGNOSTIC.minPerLevel && e.c / e.n >= DIAGNOSTIC.passRate) best = l
    else if (e.n >= DIAGNOSTIC.minPerLevel && e.c / e.n < 0.5 && l <= best) best = l - 1
  }
  if (best === 0) return levelCode(Math.max(1, levelNo(startLevel) - 1))
  return levelCode(best)
}

export function perLevelSummary(answers: DiagAnswer[]) {
  const out: Record<string, { correct: number; total: number }> = {}
  for (const a of answers) {
    out[a.level] ??= { correct: 0, total: 0 }
    out[a.level]!.total++
    if (a.correct) out[a.level]!.correct++
  }
  return out
}
