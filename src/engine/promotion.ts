import type { AssessmentRow, MasteryRow } from '../db/db'
import type { Attempt, LevelCode, QuestionType } from '../domain/types'
import { LEVELS, levelNo } from '../domain/types'
import { coreTopicsAt } from '../data/syllabus'
import { MASTERY_BAR } from './mastery'

/** Default promotion rule (§9.2). Configurable by passing a different config. */
export const PROMOTION_RULE = {
  masteryBar: MASTERY_BAR,     // ≥70% mastery …
  coreShare: 0.8,              // … in ≥80% of the core topics for Lx
  minTypes: 4,                 // attempts across ≥4 question types …
  requiredTypes: ['CODING', 'SCENARIO'] as QuestionType[],  // … including coding and scenario
  minAttempts: 30,             // ≥30 evaluated attempts at Lx …
  minDays: 3,                  // … over ≥3 separate days
  assessmentPass: 70,          // passed one Level Assessment with ≥70%
}
export type PromotionRule = typeof PROMOTION_RULE

export interface Criterion { id: string; label: string; met: boolean; detail: string }
export interface PromotionStatus { level: LevelCode; nextLevel: LevelCode | null; eligible: boolean; criteria: Criterion[] }

const dayKey = (t: number) => new Date(t).toDateString()

export function promotionStatus(
  level: LevelCode,
  attempts: Attempt[],
  mastery: Map<string, MasteryRow>,
  assessments: AssessmentRow[],
  rule: PromotionRule = PROMOTION_RULE,
): PromotionStatus {
  const nextLevel = levelNo(level) < 7 ? LEVELS[levelNo(level)]! : null
  const core = coreTopicsAt(level)
  const strong = core.filter((t) => (mastery.get(t.code)?.mastery ?? 0) >= rule.masteryBar)
  const neededCore = Math.ceil(core.length * rule.coreShare)

  const atLevel = attempts.filter((a) => a.level === level && a.sessionKind !== 'DIAGNOSTIC')
  const types = new Set(atLevel.map((a) => a.type))
  const missingRequired = rule.requiredTypes.filter((t) => !types.has(t))
  const days = new Set(atLevel.map((a) => dayKey(a.createdAt)))
  const passedAssessment = assessments.some((a) => a.kind === 'PROMOTION' && a.level === level && a.passed && (a.scorePct ?? 0) >= rule.assessmentPass)

  const criteria: Criterion[] = [
    {
      id: 'mastery',
      label: `≥${rule.masteryBar}% mastery in ≥${Math.round(rule.coreShare * 100)}% of ${level} core topics`,
      met: strong.length >= neededCore,
      detail: `${strong.length}/${core.length} core topics at ${rule.masteryBar}%+ (need ${neededCore})`,
    },
    {
      id: 'types',
      label: `Attempts across ≥${rule.minTypes} question types, including coding and scenario`,
      met: types.size >= rule.minTypes && missingRequired.length === 0,
      detail: `${types.size} types so far${missingRequired.length ? `; missing ${missingRequired.join(' + ').toLowerCase()}` : ''}`,
    },
    {
      id: 'volume',
      label: `≥${rule.minAttempts} evaluated attempts at ${level} over ≥${rule.minDays} days`,
      met: atLevel.length >= rule.minAttempts && days.size >= rule.minDays,
      detail: `${atLevel.length} attempts over ${days.size} day${days.size === 1 ? '' : 's'}`,
    },
    {
      id: 'assessment',
      label: `Pass a ${level} Level Assessment with ≥${rule.assessmentPass}%`,
      met: passedAssessment,
      detail: passedAssessment ? 'Passed' : 'Not passed yet',
    },
  ]
  return { level, nextLevel, eligible: nextLevel !== null && criteria.every((c) => c.met), criteria }
}
