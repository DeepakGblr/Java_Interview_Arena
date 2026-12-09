import raw from './syllabus.json'
import type { LevelCode, TrackCode } from '../domain/types'
import { levelNo } from '../domain/types'

export interface Subtopic { code: string; name: string }
export interface Topic {
  code: string
  name: string
  minLevel: LevelCode
  core: boolean
  tracks: TrackCode[]
  subtopics: Subtopic[]
}
export interface Subject {
  code: string
  letter: string
  name: string
  description: string
  topics: Topic[]
}

export const SUBJECTS = raw as Subject[]
export const TOPICS: (Topic & { subjectCode: string })[] = SUBJECTS.flatMap((s) =>
  s.topics.map((t) => ({ ...t, subjectCode: s.code })),
)
const topicIndex = new Map(TOPICS.map((t) => [t.code, t]))
const subjectIndex = new Map(SUBJECTS.map((s) => [s.code, s]))

export const topicByCode = (code: string) => topicIndex.get(code)
export const subjectByCode = (code: string) => subjectIndex.get(code)
export const subjectOfTopic = (topicCode: string) => topicCode.split('.')[0] ?? ''

/** Topics a candidate at `level` is expected to know (min level at or below). */
export const topicsUpTo = (level: LevelCode) => TOPICS.filter((t) => levelNo(t.minLevel) <= levelNo(level))
/** Core topics whose expectation level is exactly `level` — the promotion rule set for that level. */
export const coreTopicsAt = (level: LevelCode) => TOPICS.filter((t) => t.core && t.minLevel === level)

export const CATALOGUE_STATS = {
  subjects: SUBJECTS.length,
  topics: TOPICS.length,
  subtopics: TOPICS.reduce((n, t) => n + t.subtopics.length, 0),
}
