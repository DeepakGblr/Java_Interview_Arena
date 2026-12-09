import { db, getKv, setKv } from '../db/db'
import type { LevelCode, Question, QuestionType } from '../domain/types'
import { levelNo } from '../domain/types'
import { contentHash } from '../engine/similarity'

const SEED_VERSION = 'seed-2026-12-08.1'

/** Loads/refreshes the curated seed bank into IndexedDB (idempotent; keyed by stable ids). */
export async function ensureSeedLoaded(): Promise<void> {
  if ((await getKv<string | null>('seed.version', null)) === SEED_VERSION && (await db.questions.where('source').equals('SEED').count()) > 0) return
  const { SEED_QUESTIONS } = await import('../data/seed')
  const rows: Question[] = await Promise.all(SEED_QUESTIONS.map(async (q) => ({
    ...q, source: 'SEED' as const, verification: 'CURATED' as const, createdAt: 0, contentHash: await contentHash(`${q.title}\n${q.body}`),
  })))
  await db.questions.bulkPut(rows)
  await setKv('seed.version', SEED_VERSION)
}

export interface PickCriteria {
  topicCode?: string
  subjectCode?: string
  types?: QuestionType[]
  level: LevelCode
  difficulty?: number
  excludeIds?: Set<string>
  levelWindow?: number
  sources?: ('SEED' | 'AI')[]
}

/** Personalise by selection (§5.2.4): unseen first, closest level and difficulty, random tie-break. */
export async function pickQuestion(c: PickCriteria, random: () => number = Math.random): Promise<Question | null> {
  let pool: Question[]
  if (c.topicCode) pool = await db.questions.where('topicCode').equals(c.topicCode).toArray()
  else if (c.subjectCode) pool = await db.questions.where('subjectCode').equals(c.subjectCode).toArray()
  else pool = await db.questions.toArray()
  const window = c.levelWindow ?? 1
  pool = pool.filter((q) =>
    (!c.types || c.types.includes(q.type)) &&
    (!c.sources || c.sources.includes(q.source)) &&
    !c.excludeIds?.has(q.id) &&
    Math.abs(levelNo(q.level) - levelNo(c.level)) <= window)
  if (!pool.length) return null
  const seenCounts = new Map<string, number>()
  const attempts = await db.attempts.where('questionId').anyOf(pool.map((q) => q.id)).toArray()
  for (const a of attempts) seenCounts.set(a.questionId, (seenCounts.get(a.questionId) ?? 0) + 1)
  const scored = pool.map((q) => ({
    q,
    key: (seenCounts.get(q.id) ?? 0) * 100
      + Math.abs(levelNo(q.level) - levelNo(c.level)) * 10
      + (c.difficulty ? Math.abs(q.difficulty - c.difficulty) * 3 : 0)
      + random(),
  }))
  scored.sort((a, b) => a.key - b.key)
  return scored[0]!.q
}

export const getQuestion = (id: string) => db.questions.get(id)
export async function questionTitlesFor(topicCode: string, limit = 30) {
  const qs = await db.questions.where('topicCode').equals(topicCode).toArray()
  return qs.slice(-limit).map((q) => q.title)
}
