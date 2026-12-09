import { z } from 'zod'
import { VERDICTS } from '../domain/types'

/**
 * Every AI output is validated against one of these schemas before it is stored or shown (master prompt §1.6).
 * Schemas avoid .optional(): strict structured-output mode needs every property to be required, so absent
 * values are expressed as empty strings / arrays / null.
 */
const score = z.number().min(0).max(10)
const verdict = z.enum(VERDICTS)

export const rubricSchema = z.object({
  conceptual: score, accuracy: score, depth: score, practical: score, edgeCases: score, communication: score,
})

export const feedbackSchema = z.object({
  score,
  verdict,
  meetsLevelBar: z.boolean(),
  rubricBreakdown: rubricSchema,
  correctPoints: z.array(z.string()),
  missingConcepts: z.array(z.string()),
  incorrectAssumptions: z.array(z.string()),
  idealAnswer: z.string(),
  explanation: z.string(),
  realWorldExample: z.string(),
  followUpQuestions: z.array(z.string()),
  revisionTopics: z.array(z.object({ topicId: z.string(), reason: z.string() })),
})

export const codeReviewSchema = feedbackSchema.extend({
  timeComplexity: z.string(),
  spaceComplexity: z.string(),
  /** Only meaningful when the code could not be executed. */
  likelyPassesTests: z.boolean(),
})

const difficulty = z.number().int().min(1).max(5)
const hints = z.array(z.string()).min(1).max(3)

export const genMcqSchema = z.object({
  title: z.string(), body: z.string(), code: z.string().nullable(),
  options: z.array(z.string()).length(4),
  correct: z.array(z.number().int().min(0).max(3)).min(1).max(3),
  optionExplanations: z.array(z.string()).length(4),
  idealAnswer: z.string(), hints, difficulty,
})
export const genOutputSchema = z.object({
  title: z.string(), body: z.string(),
  code: z.string().describe('A complete Java 21 program whose entry point is public class Main'),
  expectedOutput: z.string(), idealAnswer: z.string(), hints, difficulty,
})
export const genTextSchema = z.object({
  title: z.string(), body: z.string(), idealAnswer: z.string(),
  rubricFocus: z.array(z.string()), hints, difficulty,
})
export const genScenarioSchema = genTextSchema.extend({
  artifacts: z.array(z.object({ label: z.string(), content: z.string() })).min(1).max(4),
})
export const genCodingSchema = z.object({
  title: z.string(), body: z.string(),
  signature: z.string(), methodName: z.string(), starterCode: z.string(),
  constraints: z.array(z.string()),
  examples: z.array(z.object({ input: z.string(), output: z.string(), explanation: z.string() })).min(1),
  tests: z.array(z.object({ args: z.string(), expected: z.string(), hidden: z.boolean() })).min(4).max(12),
  referenceSolution: z.string(),
  compare: z.enum(['exact', 'double']),
  pattern: z.string(), expectedComplexity: z.string(), hints, difficulty,
})
export const genMachineCodingSchema = genTextSchema.extend({
  durationMinutes: z.number().int().min(30).max(120),
  requirements: z.array(z.string()).min(3),
  starterFiles: z.array(z.object({ path: z.string(), content: z.string() })).min(1).max(6),
})
export const genSpringLabSchema = z.object({
  title: z.string(), body: z.string(), task: z.string(),
  files: z.array(z.object({ path: z.string(), content: z.string() })).min(1).max(5),
  failingTests: z.array(z.string()).min(1),
  idealAnswer: z.string(), hints, difficulty,
})
export const genDesignSchema = genTextSchema.extend({
  requirements: z.array(z.string()).min(3), scale: z.string(),
})

export const teachingSchema = z.object({
  plainExplanation: z.string(),
  analogy: z.string(),
  internals: z.string(),
  executionFlow: z.array(z.string()),
  javaCode: z.string(),
  springUsage: z.string(),
  productionUseCase: z.string(),
  interviewerExpectations: z.string(),
  misconceptions: z.array(z.string()),
  checkQuestions: z.array(z.object({
    question: z.string(),
    options: z.array(z.string()).length(4),
    correct: z.number().int().min(0).max(3),
    explanation: z.string(),
  })).length(3),
})

export const interviewTurnSchema = z.object({
  action: z.enum(['FOLLOW_UP', 'NEW_QUESTION', 'END_ROUND']),
  question: z.string(),
  rationale: z.string(),
})

export const roundEvaluationSchema = z.object({
  score, verdict,
  strengths: z.array(z.string()), weaknesses: z.array(z.string()), summary: z.string(),
})

export const mockReportSchema = z.object({
  levelAssessment: z.string(),
  strengths: z.array(z.string()),
  weaknesses: z.array(z.string()),
  readiness: z.string(),
  twoWeekPlan: z.array(z.object({ day: z.number().int().min(1).max(14), focus: z.string(), tasks: z.array(z.string()) })).min(7).max(14),
})

export const resumeAnalysisSchema = z.object({
  atsScore: z.number().min(0).max(100),
  summary: z.string(),
  strengths: z.array(z.string()),
  missingKeywords: z.array(z.string()),
  quantifiedImpactSuggestions: z.array(z.object({ original: z.string(), improved: z.string() })),
  redFlags: z.array(z.string()),
  levelFit: z.string(),
})

export const jdAnalysisSchema = z.object({
  title: z.string(),
  company: z.string(),
  seniority: z.string(),
  summary: z.string(),
  requiredSkills: z.array(z.object({ skill: z.string(), importance: z.enum(['MUST', 'NICE']) })),
  topicCodes: z.array(z.string()),
})

export const storyCritiqueSchema = z.object({
  score,
  structure: score, ownership: score, impact: score, clarity: score,
  feedback: z.string(),
  improvedVersion: z.string(),
  tags: z.array(z.string()),
  suggestedQuestions: z.array(z.string()),
})

export const designFollowUpSchema = z.object({ followUps: z.array(z.string()).min(1).max(3) })
export const hintSchema = z.object({ hint: z.string() })

export type FeedbackOut = z.infer<typeof feedbackSchema>
export type CodeReviewOut = z.infer<typeof codeReviewSchema>
export type TeachingOut = z.infer<typeof teachingSchema>
export type InterviewTurnOut = z.infer<typeof interviewTurnSchema>
export type RoundEvaluationOut = z.infer<typeof roundEvaluationSchema>
export type MockReportOut = z.infer<typeof mockReportSchema>
export type ResumeAnalysisOut = z.infer<typeof resumeAnalysisSchema>
export type JdAnalysisOut = z.infer<typeof jdAnalysisSchema>
export type StoryCritiqueOut = z.infer<typeof storyCritiqueSchema>
