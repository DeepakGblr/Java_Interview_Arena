import Dexie, { type Table } from 'dexie'
import type { Attempt, LevelCode, Profile, Question, RoundType, TrackCode, Verdict } from '../domain/types'

export interface MasteryRow { topicCode: string; mastery: number; attempts: number; lastAttemptAt: number }
export interface ReviewRow { topicCode: string; ease: number; intervalDays: number; repetitions: number; dueAt: number; lastReviewedAt?: number }
export type RoadmapStage = 'FUNDAMENTALS' | 'MCQ' | 'OUTPUT' | 'CODING' | 'SCENARIO' | 'REASSESS'
export interface RoadmapRow {
  id: string
  topicCode: string
  stage: RoadmapStage
  status: 'PLANNED' | 'DONE' | 'SKIPPED'
  plannedDate?: string
  order: number
  completedAt?: number
}
export interface AssessmentRow {
  id: string
  kind: 'DIAGNOSTIC' | 'PROMOTION' | 'TEST_OUT'
  level: LevelCode
  topicCode?: string
  scorePct?: number
  passed?: boolean
  result?: { assignedLevel?: LevelCode; perLevel?: Record<string, { correct: number; total: number }>; notes?: string }
  startedAt: number
  completedAt?: number
}
export interface MockTurn { prompt: string; answer?: string; questionId?: string; isFollowUp: boolean; askedAt: number }
export interface MockRound {
  roundType: RoundType
  durationMinutes: number
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'SKIPPED'
  turns: MockTurn[]
  code?: { questionId: string; files: { path: string; content: string }[]; passed?: number; total?: number }
  score?: number
  verdict?: Verdict
  strengths?: string[]
  weaknesses?: string[]
  summary?: string
  evaluator?: 'AI' | 'RUNTIME+AI' | 'RUNTIME'
  startedAt?: number
  completedAt?: number
}
export interface MockReport {
  overallScore: number
  overallVerdict: Verdict
  levelAssessment: string
  strengths: string[]
  weaknesses: string[]
  readiness: string
  twoWeekPlan: { day: number; focus: string; tasks: string[] }[]
}
export interface MockRow {
  id: string
  track?: TrackCode
  level: LevelCode
  status: 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED'
  rounds: MockRound[]
  projectSummary?: string
  report?: MockReport
  startedAt: number
  completedAt?: number
}
export interface ResumeRow { id: string; fileName: string; text: string; jdId?: string; analysis?: unknown; createdAt: number }
export interface JdRow { id: string; title: string; company?: string; text: string; analysis?: unknown; createdAt: number }
export interface StoryRow {
  id: string; title: string; situation: string; task: string; action: string; result: string
  tags: string[]; critique?: unknown; createdAt: number; updatedAt: number
}
export interface AiUsageRow { id?: number; date: string; feature: string; model: string; promptTokens: number; completionTokens: number; cost: number; at: number; ok: boolean }
export interface TeachingRow { id: string; topicCode: string; questionId?: string; loops: number; passedCheck: boolean; createdAt: number }
export interface KvRow { key: string; value: unknown }

export class ArenaDB extends Dexie {
  profile!: Table<Profile, string>
  questions!: Table<Question, string>
  attempts!: Table<Attempt, string>
  mastery!: Table<MasteryRow, string>
  reviews!: Table<ReviewRow, string>
  roadmap!: Table<RoadmapRow, string>
  assessments!: Table<AssessmentRow, string>
  mocks!: Table<MockRow, string>
  resumes!: Table<ResumeRow, string>
  jds!: Table<JdRow, string>
  stories!: Table<StoryRow, string>
  aiUsage!: Table<AiUsageRow, number>
  teachings!: Table<TeachingRow, string>
  kv!: Table<KvRow, string>

  constructor(name = 'java-interview-arena') {
    super(name)
    this.version(1).stores({
      profile: 'id',
      questions: 'id, topicCode, subjectCode, type, level, source, contentHash, createdAt',
      attempts: 'id, questionId, topicCode, subjectCode, type, level, sessionKind, createdAt',
      mastery: 'topicCode',
      reviews: 'topicCode, dueAt',
      roadmap: 'id, topicCode, plannedDate, status, order',
      assessments: 'id, kind, level, startedAt',
      mocks: 'id, status, startedAt',
      resumes: 'id, createdAt',
      jds: 'id, createdAt',
      stories: 'id, updatedAt',
      aiUsage: '++id, date, feature',
      teachings: 'id, topicCode, createdAt',
      kv: 'key',
    })
  }
}

export const db = new ArenaDB()

export const newId = () => crypto.randomUUID()
export const todayIso = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export async function getKv<T>(key: string, fallback: T): Promise<T> {
  const row = await db.kv.get(key)
  return row === undefined ? fallback : (row.value as T)
}
export const setKv = (key: string, value: unknown) => db.kv.put({ key, value })
export const getProfile = () => db.profile.get('me')
