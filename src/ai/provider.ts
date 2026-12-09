import type { z } from 'zod'
import type { CodeRunSummary, LevelCode, Question, QuestionType } from '../domain/types'
import { chatJson } from './client'
import * as P from './prompts'
import * as S from './schemas'

/**
 * The application's single AI port (ADR-0005/0009). Each method builds a versioned prompt, calls OpenRouter
 * with a strict schema and returns validated, typed data plus traceability (model + prompt version).
 */
export interface Traced<T> { data: T; model: string; promptVersion: string }

async function call<Sch extends z.ZodType>(feature: string, schemaName: string, schema: Sch, messages: P_Messages, promptVersion: string, temperature?: number, signal?: AbortSignal): Promise<Traced<z.infer<Sch>>> {
  const r = await chatJson({ feature, schemaName, schema, messages, temperature, signal })
  return { data: r.data, model: r.model, promptVersion }
}
type P_Messages = { role: 'system' | 'user' | 'assistant'; content: string }[]

export const GEN_SCHEMAS = {
  MCQ: S.genMcqSchema,
  OUTPUT_PREDICTION: S.genOutputSchema,
  CODING: S.genCodingSchema,
  MACHINE_CODING: S.genMachineCodingSchema,
  CONCEPTUAL: S.genTextSchema,
  SCENARIO: S.genScenarioSchema,
  SPRING_LAB: S.genSpringLabSchema,
  SYSTEM_DESIGN: S.genDesignSchema,
  BEHAVIOURAL: S.genTextSchema,
} as const satisfies Record<QuestionType, z.ZodType>
export type GenOutput<T extends QuestionType> = z.infer<(typeof GEN_SCHEMAS)[T]>

export const ai = {
  generate<T extends QuestionType>(ctx: P.GenerateContext & { type: T }, signal?: AbortSignal) {
    return call(`generate:${ctx.type}`, `question_${ctx.type.toLowerCase()}`, GEN_SCHEMAS[ctx.type], P.generateMessages(ctx), P.PROMPT_VERSIONS.generate, 0.8, signal) as Promise<Traced<GenOutput<T>>>
  },
  evaluate(q: Question, level: LevelCode, answer: string, topicCodes: string[], extra?: string) {
    return call('evaluate', 'answer_feedback', S.feedbackSchema, P.evaluateMessages(q, level, answer, topicCodes, extra), P.PROMPT_VERSIONS.evaluate, 0.1)
  },
  reviewCode(q: Question, level: LevelCode, files: { path: string; content: string }[], run: CodeRunSummary | null, topicCodes: string[]) {
    const summary = run
      ? `${run.compiled ? 'compiled' : 'COMPILE ERROR'}; ${run.passed}/${run.total} tests passed (${run.hiddenPassed}/${run.hiddenTotal} hidden)${run.timedOut ? '; TIMED OUT' : ''}${run.compileOutput ? `\ncompiler: ${run.compileOutput.slice(0, 1500)}` : ''}`
      : 'not executed (Java runtime unavailable in this browser)'
    return call('code-review', 'code_review', S.codeReviewSchema, P.codeReviewMessages(q, level, files, summary, run !== null, topicCodes), P.PROMPT_VERSIONS.codeReview, 0.1)
  },
  teach(topicName: string, subjectName: string, level: LevelCode, question: string | null, simpler: number) {
    return call('teach', 'teaching', S.teachingSchema, P.teachMessages(topicName, subjectName, level, question, simpler), P.PROMPT_VERSIONS.teach, 0.5)
  },
  hint(q: Question, tier: number, partial: string) {
    return call('hint', 'hint', S.hintSchema, P.hintMessages(q, tier, partial), P.PROMPT_VERSIONS.hint, 0.3)
  },
  interviewTurn(o: Parameters<typeof P.interviewMessages>[0]) {
    return call('interview', 'interview_turn', S.interviewTurnSchema, P.interviewMessages(o), P.PROMPT_VERSIONS.interview, 0.6)
  },
  evaluateRound(o: Parameters<typeof P.roundEvalMessages>[0]) {
    return call('round-eval', 'round_evaluation', S.roundEvaluationSchema, P.roundEvalMessages(o), P.PROMPT_VERSIONS.roundEval, 0.1)
  },
  report(o: Parameters<typeof P.reportMessages>[0]) {
    return call('report', 'mock_report', S.mockReportSchema, P.reportMessages(o), P.PROMPT_VERSIONS.report, 0.3)
  },
  resume(text: string, level: LevelCode, jd: string | null) {
    return call('resume', 'resume_analysis', S.resumeAnalysisSchema, P.resumeMessages(text, level, jd), P.PROMPT_VERSIONS.resume, 0.2)
  },
  jd(text: string, topics: { code: string; name: string }[]) {
    return call('jd', 'jd_analysis', S.jdAnalysisSchema, P.jdMessages(text, topics), P.PROMPT_VERSIONS.jd, 0.1)
  },
  story(text: string, tags: string[], level: LevelCode) {
    return call('story', 'story_critique', S.storyCritiqueSchema, P.storyMessages(text, tags, level), P.PROMPT_VERSIONS.story, 0.3)
  },
  designFollowUps(q: Question, level: LevelCode, answer: string) {
    return call('design', 'design_followups', S.designFollowUpSchema, P.designFollowUpMessages(q, level, answer), P.PROMPT_VERSIONS.design, 0.5)
  },
}
