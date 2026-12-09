import { db, newId, type MasteryRow, type RoadmapStage } from '../db/db'
import type { Attempt } from '../domain/types'
import { computeMastery, MASTERY_BAR } from '../engine/mastery'
import { qualityFromScore, scheduleReview } from '../engine/sm2'
import { stageForType } from '../engine/roadmap'

const DAY = 86_400_000

/** Persists an attempt and updates everything derived from it: mastery, spaced repetition, roadmap. */
export async function recordAttempt(input: Omit<Attempt, 'id'> & { id?: string }): Promise<{ attempt: Attempt; mastery: MasteryRow }> {
  const attempt: Attempt = { ...input, id: input.id ?? newId() }
  let mastery!: MasteryRow
  await db.transaction('rw', [db.attempts, db.mastery, db.reviews, db.roadmap], async () => {
    await db.attempts.put(attempt)
    const all = await db.attempts.where('topicCode').equals(attempt.topicCode).toArray()
    mastery = { topicCode: attempt.topicCode, mastery: computeMastery(all, attempt.createdAt), attempts: all.length, lastAttemptAt: attempt.createdAt }
    await db.mastery.put(mastery)
    const prev = await db.reviews.get(attempt.topicCode)
    await db.reviews.put(scheduleReview(attempt.topicCode, prev, qualityFromScore(attempt.score), attempt.createdAt))
    await completeRoadmapStages(attempt, mastery.mastery)
  })
  return { attempt, mastery }
}

async function completeRoadmapStages(a: Attempt, mastery: number) {
  if (a.score < 6) return
  const rows = await db.roadmap.where('topicCode').equals(a.topicCode).toArray()
  if (!rows.length) return
  const stage = a.sessionKind === 'TEST_OUT' || a.sessionKind === 'ASSESSMENT' ? 'REASSESS' : stageForType(a.type)
  const now = a.createdAt
  for (const r of rows) {
    if (r.status !== 'PLANNED') continue
    if (r.stage === stage && r.stage !== 'REASSESS') await db.roadmap.update(r.id, { status: 'DONE', completedAt: now })
  }
  const fresh = await db.roadmap.where('topicCode').equals(a.topicCode).toArray()
  const others = fresh.filter((r) => r.stage !== 'REASSESS')
  const reassess = fresh.find((r) => r.stage === 'REASSESS' && r.status === 'PLANNED')
  if (reassess && (stage === 'REASSESS' || (others.every((r) => r.status !== 'PLANNED') && a.score >= 7 && mastery >= MASTERY_BAR))) {
    await db.roadmap.update(reassess.id, { status: 'DONE', completedAt: now })
  }
}

export async function markStage(topicCode: string, stage: RoadmapStage, status: 'DONE' | 'SKIPPED') {
  const rows = await db.roadmap.where('topicCode').equals(topicCode).toArray()
  for (const r of rows) if (r.stage === stage && r.status === 'PLANNED') await db.roadmap.update(r.id, { status, completedAt: Date.now() })
}

/** Teaching Mode completion (§7): marks fundamentals done; repeated failure schedules a review instead of blocking. */
export async function recordTeaching(topicCode: string, questionId: string | undefined, loops: number, passedCheck: boolean) {
  await db.teachings.add({ id: newId(), topicCode, questionId, loops, passedCheck, createdAt: Date.now() })
  await markStage(topicCode, 'FUNDAMENTALS', 'DONE')
  if (!passedCheck) {
    const prev = await db.reviews.get(topicCode)
    await db.reviews.put({ ...(prev ?? scheduleReview(topicCode, undefined, 1)), topicCode, dueAt: Date.now() + DAY })
  }
}

export async function masteryMap(): Promise<Map<string, MasteryRow>> {
  return new Map((await db.mastery.toArray()).map((m) => [m.topicCode, m]))
}

/** Test-out (§9.3): a short, passed test lets a candidate skip a topic's roadmap steps. */
export async function applyTestOut(topicCode: string, scorePct: number) {
  if (scorePct < 80) return false
  const rows = await db.roadmap.where('topicCode').equals(topicCode).toArray()
  for (const r of rows) if (r.status === 'PLANNED') await db.roadmap.update(r.id, { status: 'SKIPPED', completedAt: Date.now() })
  return true
}
