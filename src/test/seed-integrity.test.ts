// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { SEED_QUESTIONS } from '../data/seed'
import { SUBJECTS, topicByCode } from '../data/syllabus'
import { QUESTION_TYPES } from '../domain/types'

describe('seed bank integrity', () => {
  it('has unique ids', () => {
    const ids = SEED_QUESTIONS.map((q) => q.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('references real topics and matching subjects', () => {
    for (const q of SEED_QUESTIONS) {
      const topic = topicByCode(q.topicCode)
      expect(topic, q.id).toBeDefined()
      expect(q.subjectCode, q.id).toBe(q.topicCode.split('.')[0])
      expect(q.payload.kind === q.type || (q.type === 'CONCEPTUAL' && q.payload.kind === 'CONCEPTUAL') || (q.type === 'BEHAVIOURAL' && q.payload.kind === 'BEHAVIOURAL'), q.id).toBe(true)
    }
  })
  it('has at least 20 vetted questions for every subject', () => {
    for (const s of SUBJECTS) {
      expect(SEED_QUESTIONS.filter((q) => q.subjectCode === s.code).length, s.code).toBeGreaterThanOrEqual(20)
    }
  })
  it('MCQs are well-formed', () => {
    for (const q of SEED_QUESTIONS) {
      if (q.payload.kind !== 'MCQ') continue
      expect(q.payload.options, q.id).toHaveLength(4)
      expect(q.payload.optionExplanations, q.id).toHaveLength(4)
      expect(q.payload.correct.length, q.id).toBeGreaterThan(0)
      for (const c of q.payload.correct) expect(c >= 0 && c < 4, q.id).toBe(true)
    }
  })
  it('covers every question type', () => {
    const types = new Set(SEED_QUESTIONS.map((q) => q.type))
    for (const t of QUESTION_TYPES) expect(types.has(t), t).toBe(true)
  })
  it('free-text questions carry an ideal answer for grading and offline reveal', () => {
    for (const q of SEED_QUESTIONS) {
      if (['CONCEPTUAL', 'SCENARIO', 'BEHAVIOURAL', 'SYSTEM_DESIGN', 'MACHINE_CODING', 'SPRING_LAB'].includes(q.type)) {
        expect(q.idealAnswer?.length ?? 0, q.id).toBeGreaterThan(80)
      }
    }
  })
})
