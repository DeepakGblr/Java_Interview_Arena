import type { LevelCode, Question } from '../domain/types'
import { ai } from '../ai/provider'
import { AiError } from '../ai/client'
import type { TeachingOut } from '../ai/schemas'
import { db } from '../db/db'
import { subjectByCode, subjectOfTopic, topicByCode } from '../data/syllabus'

export interface TeachingContent extends TeachingOut { source: 'AI' | 'OFFLINE'; model?: string; notice?: string }

/** Teaching Mode content (§7): AI-generated when connected; otherwise built from curated material. */
export async function loadTeaching(topicCode: string, level: LevelCode, question: Question | null, loop: number): Promise<TeachingContent> {
  const topic = topicByCode(topicCode)
  const subject = subjectByCode(subjectOfTopic(topicCode))
  try {
    const r = await ai.teach(topic?.name ?? topicCode, subject?.name ?? '', level, question ? `${question.title}\n${question.body}` : null, loop)
    return { ...r.data, source: 'AI', model: r.model }
  } catch (e) {
    return offlineTeaching(topicCode, question, e instanceof AiError ? e.message : 'AI unavailable')
  }
}

async function offlineTeaching(topicCode: string, question: Question | null, reason: string): Promise<TeachingContent> {
  const topic = topicByCode(topicCode)
  const related = (await db.questions.where('topicCode').equals(topicCode).toArray()).filter((q) => q.source === 'SEED')
  const ideal = question?.idealAnswer ?? related.find((q) => q.idealAnswer && q.type !== 'MCQ')?.idealAnswer ?? ''
  const mcqs = related.filter((q) => q.payload.kind === 'MCQ' && q.payload.correct.length === 1 && q.id !== question?.id).slice(0, 3)
  return {
    source: 'OFFLINE',
    notice: `Offline explanation from the curated bank (${reason}). Connect an AI provider for a full, adaptive lesson.`,
    plainExplanation: ideal || `${topic?.name ?? topicCode}: review the model answers in this topic's practice questions.`,
    analogy: '', internals: '', executionFlow: [], javaCode: '', springUsage: '', productionUseCase: '',
    interviewerExpectations: (question?.rubricFocus ?? []).map((r) => `• ${r}`).join('\n'),
    misconceptions: [],
    checkQuestions: mcqs.map((q) => {
      const p = q.payload as Extract<Question['payload'], { kind: 'MCQ' }>
      return { question: q.body, options: p.options, correct: p.correct[0]!, explanation: p.optionExplanations[p.correct[0]!] ?? '' }
    }),
  }
}

/** Tiered hints (§5.3): curated hints first, then AI, then a generic nudge. */
export async function getHint(q: Question, tier: number, partial: string): Promise<{ text: string; source: 'CURATED' | 'AI' | 'GENERIC' }> {
  const curated = q.hints?.[tier - 1]
  if (curated) return { text: curated, source: 'CURATED' }
  try {
    const r = await ai.hint(q, tier, partial)
    return { text: r.data.hint, source: 'AI' }
  } catch {
    const generic = ['Restate the problem in your own words and list the constraints.', 'Think about the core mechanism involved and one edge case that breaks naive solutions.', 'Consider how a senior engineer would trade off correctness, performance and simplicity here.']
    return { text: generic[Math.min(2, tier - 1)]!, source: 'GENERIC' }
  }
}
