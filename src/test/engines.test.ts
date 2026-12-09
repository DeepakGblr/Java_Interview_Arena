// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { Attempt } from '../domain/types'
import type { MasteryRow, MockRow } from '../db/db'
import { computeMastery } from '../engine/mastery'
import { qualityFromScore, scheduleReview } from '../engine/sm2'
import { applyHintPenalty, mcqScore, verdictFor } from '../engine/scoring'
import { promotionStatus, PROMOTION_RULE } from '../engine/promotion'
import { buildRoadmap, stagesFor, weakTopics } from '../engine/roadmap'
import { readinessFor } from '../engine/readiness'
import { assignLevel, nextDiagnosticLevel } from '../engine/diagnostic'
import { cosine, findDuplicate, trigrams } from '../engine/similarity'
import { streakDays, dashboardStats } from '../engine/stats'
import { coreTopicsAt, TOPICS, topicByCode } from '../data/syllabus'
import { TRACK_INFO } from '../data/tracks'

const DAY = 86_400_000
const NOW = Date.UTC(2026, 11, 8, 12)
const att = (o: Partial<Attempt>): Attempt => ({
  id: Math.random().toString(36), questionId: 'q', topicCode: 'CORE_JAVA.OOP', subjectCode: 'CORE_JAVA', type: 'MCQ', level: 'L1', difficulty: 3,
  sessionKind: 'PRACTICE', hintsUsed: 0, revealed: false, timeSpentSec: 30, createdAt: NOW, score: 10, verdict: 'HIRE', meetsLevelBar: true, evaluator: 'DETERMINISTIC', ...o,
})

describe('scoring', () => {
  it('maps scores to verdicts and respects the level bar', () => {
    expect(verdictFor(9)).toBe('STRONG_HIRE')
    expect(verdictFor(7.2)).toBe('HIRE')
    expect(verdictFor(7.2, false)).toBe('LEAN_HIRE')
    expect(verdictFor(2)).toBe('NO_HIRE')
  })
  it('grades single and multi-correct MCQs', () => {
    expect(mcqScore([1], [1])).toBe(10)
    expect(mcqScore([0], [1])).toBe(0)
    expect(mcqScore([0, 1], [0, 1, 3])).toBeCloseTo(6.7, 1)
    expect(mcqScore([0, 1, 2], [0, 1])).toBe(5)
  })
  it('hints cost one point each, floored at zero', () => {
    expect(applyHintPenalty(8, 2)).toBe(6)
    expect(applyHintPenalty(1, 3)).toBe(0)
  })
})

describe('mastery', () => {
  it('is 0 without attempts and never 100 from one lucky answer', () => {
    expect(computeMastery([], NOW)).toBe(0)
    const one = computeMastery([att({ score: 10 })], NOW)
    expect(one).toBeGreaterThan(50)
    expect(one).toBeLessThan(100)
  })
  it('weighs recent attempts more than old ones', () => {
    const improving = computeMastery([att({ score: 2, createdAt: NOW - 60 * DAY }), att({ score: 9, createdAt: NOW })], NOW)
    const declining = computeMastery([att({ score: 9, createdAt: NOW - 60 * DAY }), att({ score: 2, createdAt: NOW })], NOW)
    expect(improving).toBeGreaterThan(declining)
  })
  it('discounts assisted attempts and rewards harder questions', () => {
    const base = [att({ score: 3 })]
    const assisted = computeMastery([...base, att({ score: 10, revealed: true })], NOW)
    const unassisted = computeMastery([...base, att({ score: 10 })], NOW)
    expect(unassisted).toBeGreaterThan(assisted)
    const hard = computeMastery([...base, att({ score: 10, difficulty: 5 })], NOW)
    const easy = computeMastery([...base, att({ score: 10, difficulty: 1 })], NOW)
    expect(hard).toBeGreaterThan(easy)
  })
})

describe('SM-2 spaced repetition', () => {
  it('grows intervals 1 → 6 → ×ease on success and resets on failure', () => {
    const r1 = scheduleReview('t', undefined, 5, NOW)
    expect(r1.intervalDays).toBe(1)
    const r2 = scheduleReview('t', r1, 5, NOW)
    expect(r2.intervalDays).toBe(6)
    const r3 = scheduleReview('t', r2, 4, NOW)
    expect(r3.intervalDays).toBe(Math.round(6 * r2.ease))
    const fail = scheduleReview('t', r3, 1, NOW)
    expect(fail.intervalDays).toBe(1)
    expect(fail.repetitions).toBe(0)
    expect(fail.ease).toBeGreaterThanOrEqual(1.3)
    expect(fail.dueAt).toBe(NOW + DAY)
  })
  it('maps scores to quality', () => {
    expect(qualityFromScore(10)).toBe(5)
    expect(qualityFromScore(0)).toBe(0)
  })
})

describe('promotion rule', () => {
  const core = coreTopicsAt('L1')
  const allStrong = new Map<string, MasteryRow>(core.map((t) => [t.code, { topicCode: t.code, mastery: 85, attempts: 5, lastAttemptAt: NOW }]))
  const types: Attempt['type'][] = ['MCQ', 'CODING', 'SCENARIO', 'CONCEPTUAL']
  const many = Array.from({ length: 32 }, (_, i) => att({ type: types[i % 4], createdAt: NOW - (i % 3) * DAY }))
  it('lists every unmet criterion', () => {
    const s = promotionStatus('L1', [], new Map(), [])
    expect(s.eligible).toBe(false)
    expect(s.criteria.filter((c) => !c.met)).toHaveLength(4)
    expect(s.criteria.find((c) => c.id === 'types')!.detail).toContain('missing coding + scenario')
  })
  it('is eligible only when all four criteria are met', () => {
    const passed = [{ id: 'a', kind: 'PROMOTION' as const, level: 'L1' as const, scorePct: 80, passed: true, startedAt: NOW }]
    expect(promotionStatus('L1', many, allStrong, []).eligible).toBe(false)
    const s = promotionStatus('L1', many, allStrong, passed)
    expect(s.eligible).toBe(true)
    expect(s.nextLevel).toBe('L2')
  })
  it('ignores diagnostic attempts for volume', () => {
    const diag = many.map((a) => ({ ...a, sessionKind: 'DIAGNOSTIC' as const }))
    expect(promotionStatus('L1', diag, allStrong, []).criteria.find((c) => c.id === 'volume')!.met).toBe(false)
  })
  it('uses the configured thresholds', () => {
    expect(PROMOTION_RULE.minAttempts).toBe(30)
    expect(PROMOTION_RULE.coreShare).toBe(0.8)
  })
})

describe('roadmap', () => {
  it('stages follow fundamentals → … → reassess with subject-specific steps', () => {
    expect(stagesFor({ ...topicByCode('CORE_JAVA.STRINGS')!, subjectCode: 'CORE_JAVA' })).toEqual(['FUNDAMENTALS', 'MCQ', 'OUTPUT', 'REASSESS'])
    expect(stagesFor({ ...topicByCode('DSA.GRAPHS')!, subjectCode: 'DSA' })).toEqual(['FUNDAMENTALS', 'MCQ', 'CODING', 'REASSESS'])
    expect(stagesFor({ ...topicByCode('BEHAVIOURAL.STAR')!, subjectCode: 'BEHAVIOURAL' })).toEqual(['FUNDAMENTALS', 'SCENARIO', 'REASSESS'])
  })
  it('prioritises track-relevant core topics and skips mastered ones', () => {
    const m = new Map<string, MasteryRow>([['CORE_JAVA.OOP', { topicCode: 'CORE_JAVA.OOP', mastery: 90, attempts: 5, lastAttemptAt: NOW }]])
    const weak = weakTopics({ targetLevel: 'L2', track: 'PRODUCT', mastery: m })
    expect(weak.some((t) => t.code === 'CORE_JAVA.OOP')).toBe(false)
    expect(weak[0]!.tracks).toContain('PRODUCT')
    expect(weak[0]!.core).toBe(true)
  })
  it('compresses into the days before the interview', () => {
    const today = new Date(2026, 11, 8)
    const plan = buildRoadmap({ targetLevel: 'L3', track: 'PRODUCT', mastery: new Map(), today, interviewDate: '2026-12-18' })
    expect(plan.days).toBe(10)
    expect(plan.stepsPerDay).toBeLessThanOrEqual(6)
    expect(plan.rows.every((r) => r.plannedDate! <= '2026-12-18')).toBe(true)
    expect(plan.droppedTopics).toBeGreaterThan(0)
  })
})

describe('readiness', () => {
  it('is null without evidence and weighted by track weights', () => {
    expect(readinessFor('PRODUCT', 'L4', new Map(), []).pct).toBeNull()
    const m = new Map<string, MasteryRow>(TOPICS.filter((t) => t.subjectCode === 'DSA').map((t) => [t.code, { topicCode: t.code, mastery: 100, attempts: 3, lastAttemptAt: NOW }]))
    const r = readinessFor('PRODUCT', 'L4', m, [], NOW)
    const dsa = r.components.find((c) => c.roundType === 'DSA')!
    expect(dsa.score).toBeGreaterThan(50)
    expect(r.pct).toBeGreaterThan(0)
    expect(r.weakest).not.toContain('DSA coding')
    for (const t of TRACK_INFO) expect(Object.values(t.readinessWeights).reduce((a, b) => a + b, 0)).toBeCloseTo(1)
  })
  it('blends in recent mock round scores', () => {
    const mock: MockRow = { id: 'm', level: 'L4', status: 'COMPLETED', startedAt: NOW, completedAt: NOW, rounds: [{ roundType: 'DSA', durationMinutes: 45, status: 'COMPLETED', turns: [], score: 10 }] }
    const r = readinessFor('PRODUCT', 'L4', new Map(), [mock], NOW)
    expect(r.components.find((c) => c.roundType === 'DSA')!.score).toBe(40)
    expect(r.pct).not.toBeNull()
  })
})

describe('diagnostic', () => {
  it('moves up on correct and down on wrong answers', () => {
    expect(nextDiagnosticLevel('L3', true)).toBe('L4')
    expect(nextDiagnosticLevel('L1', false)).toBe('L1')
  })
  it('assigns the highest level passed with enough questions', () => {
    const ans = (level: 'L2' | 'L3' | 'L4', correct: boolean) => ({ questionId: Math.random().toString(), level, correct, subjectCode: 'CORE_JAVA' })
    expect(assignLevel([ans('L2', true), ans('L2', true), ans('L3', true), ans('L3', true), ans('L3', false), ans('L4', false), ans('L4', false)], 'L3')).toBe('L3')
    expect(assignLevel([ans('L4', false), ans('L4', false)], 'L4')).toBe('L3')
  })
})

describe('duplicate detection', () => {
  it('flags near-identical questions and allows different ones', () => {
    const a = { title: 'How does HashMap resize?', body: 'Explain when and how a Java HashMap resizes its table.' }
    const b = { title: 'How does a HashMap resize', body: 'Explain when and how a Java HashMap resizes its internal table.' }
    const c = { title: 'Kafka consumer lag', body: 'What is consumer lag and how do you monitor it?' }
    expect(cosine(trigrams(a.body), trigrams(b.body))).toBeGreaterThan(0.82)
    expect(findDuplicate(b, [a, c])).toBe(a)
    expect(findDuplicate(c, [a])).toBeNull()
  })
})

describe('stats', () => {
  it('computes streaks including yesterday-alive streaks', () => {
    expect(streakDays([{ createdAt: NOW }, { createdAt: NOW - DAY }, { createdAt: NOW - 2 * DAY }], NOW)).toBe(3)
    expect(streakDays([{ createdAt: NOW - DAY }], NOW)).toBe(1)
    expect(streakDays([{ createdAt: NOW - 3 * DAY }], NOW)).toBe(0)
  })
  it('reports null accuracy/average without data (never fake zeros)', () => {
    const s = dashboardStats([], [], [], [], NOW)
    expect(s.accuracyPct).toBeNull()
    expect(s.averageScore).toBeNull()
    const s2 = dashboardStats([att({ score: 10 }), att({ score: 0 }), att({ type: 'CONCEPTUAL', score: 6 })], [], [], [], NOW)
    expect(s2.accuracyPct).toBe(50)
    expect(s2.averageScore).toBe(6)
  })
})
