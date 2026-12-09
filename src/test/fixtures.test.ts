// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { z } from 'zod'
import * as S from '../ai/schemas'
import { GEN_SCHEMAS } from '../ai/provider'
import { FAKE_FIXTURES } from './fakeOpenRouter'

const MAP: Record<string, z.ZodType> = {
  answer_feedback: S.feedbackSchema, code_review: S.codeReviewSchema, teaching: S.teachingSchema, interview_turn: S.interviewTurnSchema,
  round_evaluation: S.roundEvaluationSchema, mock_report: S.mockReportSchema, resume_analysis: S.resumeAnalysisSchema, jd_analysis: S.jdAnalysisSchema,
  story_critique: S.storyCritiqueSchema, design_followups: S.designFollowUpSchema, hint: S.hintSchema,
  question_mcq: GEN_SCHEMAS.MCQ, question_conceptual: GEN_SCHEMAS.CONCEPTUAL, question_scenario: GEN_SCHEMAS.SCENARIO,
  question_behavioural: GEN_SCHEMAS.BEHAVIOURAL, question_output_prediction: GEN_SCHEMAS.OUTPUT_PREDICTION,
}

describe('fake AI fixtures satisfy the production schemas', () => {
  for (const [name, schema] of Object.entries(MAP)) {
    it(name, () => {
      const r = schema.safeParse(FAKE_FIXTURES[name]!({ model: 'm', messages: [{ role: 'user', content: '' }] }))
      expect(r.success, JSON.stringify(r.error?.issues)).toBe(true)
    })
  }
})
