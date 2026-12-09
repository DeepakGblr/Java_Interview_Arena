import type { MasteryRow, MockRow, ReviewRow } from '../db/db'
import type { Attempt, QuestionType } from '../domain/types'
import { TOPICS, topicByCode } from '../data/syllabus'

const DAY = 86_400_000
const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/** Objective types count toward "accuracy" (right/wrong); the rest toward "average score". */
const OBJECTIVE: QuestionType[] = ['MCQ', 'OUTPUT_PREDICTION', 'CODING']

export function streakDays(attempts: Pick<Attempt, 'createdAt'>[], now = Date.now()): number {
  const days = new Set(attempts.map((a) => dayKey(a.createdAt)))
  let streak = 0
  let t = now
  if (!days.has(dayKey(t))) t -= DAY // today not practised yet: streak can still be alive from yesterday
  while (days.has(dayKey(t))) { streak++; t -= DAY }
  return streak
}

export function weeklyActivity(attempts: Pick<Attempt, 'createdAt'>[], now = Date.now()) {
  const out: { day: string; label: string; attempts: number }[] = []
  for (let i = 6; i >= 0; i--) {
    const t = now - i * DAY
    const key = dayKey(t)
    out.push({ day: key, label: new Date(t).toLocaleDateString(undefined, { weekday: 'short' }), attempts: attempts.filter((a) => dayKey(a.createdAt) === key).length })
  }
  return out
}

export function dashboardStats(attempts: Attempt[], mastery: MasteryRow[], reviews: ReviewRow[], mocks: MockRow[], now = Date.now()) {
  const objective = attempts.filter((a) => OBJECTIVE.includes(a.type))
  const subjective = attempts.filter((a) => !OBJECTIVE.includes(a.type))
  const correct = objective.filter((a) => a.score >= 7).length
  const byType = new Map<QuestionType, { n: number; sum: number; correct: number }>()
  for (const a of attempts) {
    const e = byType.get(a.type) ?? { n: 0, sum: 0, correct: 0 }
    e.n++; e.sum += a.score; if (a.score >= 7) e.correct++
    byType.set(a.type, e)
  }
  const practised = mastery.filter((m) => m.attempts > 0)
  const sorted = [...practised].sort((a, b) => a.mastery - b.mastery)
  const name = (code: string) => topicByCode(code)?.name ?? code
  return {
    attempts: attempts.length,
    accuracyPct: objective.length ? Math.round((correct / objective.length) * 100) : null,
    averageScore: subjective.length ? Math.round((subjective.reduce((n, a) => n + a.score, 0) / subjective.length) * 10) / 10 : null,
    streak: streakDays(attempts, now),
    weekly: weeklyActivity(attempts, now),
    byType: [...byType.entries()].map(([type, e]) => ({ type, attempts: e.n, avg: Math.round((e.sum / e.n) * 10) / 10, correctPct: Math.round((e.correct / e.n) * 100) })),
    weakest: sorted.slice(0, 5).map((m) => ({ code: m.topicCode, name: name(m.topicCode), mastery: m.mastery })),
    strongest: sorted.slice(-5).reverse().map((m) => ({ code: m.topicCode, name: name(m.topicCode), mastery: m.mastery })),
    dueReviews: reviews.filter((r) => r.dueAt <= now).length,
    topicsPractised: practised.length,
    topicsTotal: TOPICS.length,
    mocksCompleted: mocks.filter((m) => m.status === 'COMPLETED').length,
    lastMock: mocks.filter((m) => m.status === 'COMPLETED' && m.report).sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))[0] ?? null,
  }
}
export type DashboardStats = ReturnType<typeof dashboardStats>

/** Recommendations computed only from real data (empty when there is none). */
export function recommendations(s: DashboardStats, opts: { onboarded: boolean; aiConnected: boolean; readinessWeakest: string[]; daysToInterview: number | null }) {
  const out: { text: string; to: string }[] = []
  if (!opts.onboarded) out.push({ text: 'Take the onboarding diagnostic to get your starting level and roadmap.', to: '/onboarding' })
  if (!opts.aiConnected) out.push({ text: 'Connect an AI provider (bring your own key) to unlock unlimited AI-generated questions and graded feedback.', to: '/settings' })
  if (s.dueReviews > 0) out.push({ text: `${s.dueReviews} topic${s.dueReviews > 1 ? 's are' : ' is'} due for spaced review.`, to: '/practice?mode=review' })
  for (const w of s.weakest.slice(0, 2)) if (w.mastery < 60) out.push({ text: `Strengthen ${w.name} (${Math.round(w.mastery)}% mastery).`, to: `/practice?topic=${encodeURIComponent(w.code)}` })
  if (opts.readinessWeakest.length && s.attempts >= 10) out.push({ text: `Weakest rounds for your target track: ${opts.readinessWeakest.join(', ')}.`, to: '/mock-interviews' })
  if (opts.daysToInterview != null && opts.daysToInterview <= 14 && s.mocksCompleted === 0) out.push({ text: `Interview in ${opts.daysToInterview} days — run a full mock loop.`, to: '/mock-interviews' })
  return out.slice(0, 5)
}
