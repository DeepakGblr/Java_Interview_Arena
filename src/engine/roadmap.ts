import type { MasteryRow, RoadmapRow, RoadmapStage } from '../db/db'
import type { LevelCode, QuestionType, TrackCode } from '../domain/types'
import { levelNo } from '../domain/types'
import { topicsUpTo, type Topic } from '../data/syllabus'
import { MASTERY_BAR } from './mastery'

const OUTPUT_SUBJECTS = new Set(['CORE_JAVA', 'ADVANCED_JAVA'])
const CODING_SUBJECTS = new Set(['DSA'])
const CODING_TOPICS = new Set(['SYSTEM_DESIGN.LLD', 'SYSTEM_DESIGN.SOLID_PATTERNS'])
const SCENARIO_SUBJECTS = new Set(['SPRING_FRAMEWORK', 'SPRING_BOOT', 'SPRING_SECURITY', 'SQL_DATABASES', 'JPA_HIBERNATE', 'MICROSERVICES', 'KAFKA_MESSAGING', 'SYSTEM_DESIGN', 'CLOUD_DEVOPS', 'AI_BACKEND', 'ADVANCED_JAVA', 'BEHAVIOURAL'])

/** Learning path per weak topic (§9.4): fundamentals → MCQs → output → coding → scenario → reassessment. */
export function stagesFor(topic: Topic & { subjectCode: string }): RoadmapStage[] {
  const s: RoadmapStage[] = ['FUNDAMENTALS']
  if (topic.subjectCode !== 'BEHAVIOURAL') s.push('MCQ')
  if (OUTPUT_SUBJECTS.has(topic.subjectCode)) s.push('OUTPUT')
  if (CODING_SUBJECTS.has(topic.subjectCode) || CODING_TOPICS.has(topic.code)) s.push('CODING')
  if (SCENARIO_SUBJECTS.has(topic.subjectCode)) s.push('SCENARIO')
  s.push('REASSESS')
  return s
}

/** Which roadmap stage an attempt of this type completes. */
export const stageForType = (t: QuestionType): RoadmapStage =>
  t === 'MCQ' ? 'MCQ' : t === 'OUTPUT_PREDICTION' ? 'OUTPUT' : t === 'CODING' || t === 'MACHINE_CODING' ? 'CODING' : 'SCENARIO'

export interface RoadmapInput {
  targetLevel: LevelCode
  track: TrackCode
  mastery: Map<string, MasteryRow>
  today: Date
  interviewDate?: string
  stepsPerDay?: number
  maxTopics?: number
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function weakTopics(input: Pick<RoadmapInput, 'targetLevel' | 'track' | 'mastery'>) {
  return topicsUpTo(input.targetLevel)
    .filter((t) => (input.mastery.get(t.code)?.mastery ?? 0) < MASTERY_BAR)
    .sort((a, b) => {
      const rel = (t: Topic) => (t.tracks.includes(input.track) ? 0 : 1)
      return rel(a) - rel(b)
        || Number(b.core) - Number(a.core)
        || levelNo(a.minLevel) - levelNo(b.minLevel)
        || (input.mastery.get(a.code)?.mastery ?? 0) - (input.mastery.get(b.code)?.mastery ?? 0)
    })
}

/**
 * Builds the ordered plan. With an interview date the plan is compressed into the days left
 * (more steps per day, lower-priority topics dropped if they cannot fit at ≤6 steps/day).
 */
export function buildRoadmap(input: RoadmapInput): { rows: Omit<RoadmapRow, 'id'>[]; droppedTopics: number; stepsPerDay: number; days: number | null } {
  let topics = weakTopics(input).slice(0, input.maxTopics ?? 40)
  let days: number | null = null
  let perDay = input.stepsPerDay ?? 3
  if (input.interviewDate) {
    const end = new Date(`${input.interviewDate}T00:00:00`)
    const start = new Date(iso(input.today) + 'T00:00:00')
    days = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000))
    const totalSteps = topics.reduce((n, t) => n + stagesFor(t).length, 0)
    perDay = Math.max(perDay, Math.ceil(totalSteps / days))
    if (perDay > 6) {
      perDay = 6
      const budget = days * perDay
      const kept: typeof topics = []
      let used = 0
      for (const t of topics) {
        const n = stagesFor(t).length
        if (used + n > budget) break
        kept.push(t)
        used += n
      }
      topics = kept
    }
  }
  const dropped = weakTopics(input).slice(0, input.maxTopics ?? 40).length - topics.length
  const rows: Omit<RoadmapRow, 'id'>[] = []
  let order = 0
  for (const t of topics) {
    for (const stage of stagesFor(t)) {
      const day = Math.floor(order / perDay)
      const d = new Date(input.today)
      d.setDate(d.getDate() + day)
      rows.push({ topicCode: t.code, stage, status: 'PLANNED', plannedDate: iso(d), order })
      order++
    }
  }
  return { rows, droppedTopics: dropped, stepsPerDay: perDay, days }
}
