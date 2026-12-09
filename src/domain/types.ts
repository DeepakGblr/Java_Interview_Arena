export const LEVELS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7'] as const
export type LevelCode = (typeof LEVELS)[number]

export const TRACKS = ['SERVICE', 'PRODUCT', 'FINTECH', 'SENIOR'] as const
export type TrackCode = (typeof TRACKS)[number]

export const QUESTION_TYPES = [
  'MCQ', 'OUTPUT_PREDICTION', 'CODING', 'MACHINE_CODING', 'CONCEPTUAL',
  'SCENARIO', 'SPRING_LAB', 'SYSTEM_DESIGN', 'BEHAVIOURAL',
] as const
export type QuestionType = (typeof QUESTION_TYPES)[number]

export const VERDICTS = ['STRONG_HIRE', 'HIRE', 'LEAN_HIRE', 'LEAN_NO', 'NO_HIRE'] as const
export type Verdict = (typeof VERDICTS)[number]

export type RoundType =
  | 'ONLINE_TEST' | 'CORE_JAVA' | 'ADVANCED_JAVA' | 'SPRING_BOOT' | 'SQL_JPA' | 'DSA' | 'MACHINE_CODING'
  | 'MICROSERVICES' | 'KAFKA' | 'SYSTEM_DESIGN' | 'PRODUCTION_DEBUGGING' | 'PROJECT_DEEP_DIVE' | 'BEHAVIOURAL'

export const levelNo = (l: string): number => Number(l.replace(/\D/g, '')) || 1
export const levelCode = (n: number): LevelCode => LEVELS[Math.min(7, Math.max(1, Math.round(n))) - 1]!

/** A coding test case: Java expressions for the arguments and the expected value. */
export interface CodingTest {
  args: string
  expected: string
  hidden: boolean
}

export interface McqPayload {
  kind: 'MCQ'
  options: string[]
  correct: number[]           // indexes; >1 = multi-correct
  optionExplanations: string[]
  code?: string               // optional snippet for code-output MCQs
}
export interface OutputPayload {
  kind: 'OUTPUT_PREDICTION'
  code: string                // complete program with class Main
  expectedOutput: string      // verified by running the code
}
export interface CodingPayload {
  kind: 'CODING'
  signature: string           // e.g. "public int[] twoSum(int[] nums, int target)"
  methodName: string
  starterCode: string
  constraints: string[]
  examples: { input: string; output: string; explanation?: string }[]
  tests: CodingTest[]
  compare?: 'exact' | 'double'
  pattern: string             // DSA pattern tag
  expectedComplexity: string
}
export interface MachineCodingPayload {
  kind: 'MACHINE_CODING'
  durationMinutes: number
  requirements: string[]
  starterFiles: { path: string; content: string }[]
  demoMainClass?: string
}
export interface SpringLabPayload {
  kind: 'SPRING_LAB'
  files: { path: string; content: string }[]
  task: string
  failingTests: string[]      // descriptions of the tests that would fail (graded by AI)
}
export interface ScenarioPayload {
  kind: 'SCENARIO'
  artifacts: { label: string; content: string }[]   // logs, metrics, thread dumps
}
export interface DesignPayload {
  kind: 'SYSTEM_DESIGN'
  requirements: string[]
  scale?: string
}
export interface TextPayload {
  kind: 'CONCEPTUAL' | 'BEHAVIOURAL'
}
export type QuestionPayload =
  | McqPayload | OutputPayload | CodingPayload | MachineCodingPayload | SpringLabPayload
  | ScenarioPayload | DesignPayload | TextPayload

export type Verification = 'CURATED' | 'RUNTIME' | 'UNVERIFIED'

export interface Question {
  id: string
  topicCode: string
  subjectCode: string
  type: QuestionType
  level: LevelCode
  difficulty: 1 | 2 | 3 | 4 | 5
  title: string
  body: string                 // markdown
  payload: QuestionPayload
  idealAnswer?: string         // markdown; for text questions and reveals
  hints?: string[]             // tiered, mild → strong
  rubricFocus?: string[]       // what an interviewer listens for
  referenceSolution?: string   // coding: complete class Solution (verified by running the tests)
  source: 'SEED' | 'AI'
  verification: Verification
  contentHash: string
  model?: string
  promptVersion?: string
  parentId?: string
  createdAt: number
}

export interface RubricBreakdown {
  conceptual: number
  accuracy: number
  depth: number
  practical: number
  edgeCases: number
  communication: number
}

export interface Feedback {
  score: number
  verdict: Verdict
  meetsLevelBar: boolean
  rubricBreakdown: RubricBreakdown
  correctPoints: string[]
  missingConcepts: string[]
  incorrectAssumptions: string[]
  idealAnswer: string
  explanation: string
  realWorldExample: string
  followUpQuestions: string[]
  revisionTopics: { topicId: string; reason: string }[]
}

export type Evaluator = 'DETERMINISTIC' | 'RUNTIME' | 'AI' | 'RUNTIME+AI' | 'AI_NOT_EXECUTED' | 'SELF'

export interface CodeRunSummary {
  compiled: boolean
  compileOutput: string
  passed: number
  total: number
  hiddenPassed: number
  hiddenTotal: number
  cases: { index: number; hidden: boolean; status: 'PASS' | 'FAIL' | 'ERROR'; actual: string; expected?: string }[]
  stdout: string
  durationMs: number
  timedOut: boolean
}

export type SessionKind = 'PRACTICE' | 'DIAGNOSTIC' | 'ASSESSMENT' | 'TEST_OUT' | 'MOCK' | 'LAB' | 'REVIEW'

export interface Attempt {
  id: string
  questionId: string
  topicCode: string
  subjectCode: string
  type: QuestionType
  level: LevelCode
  difficulty: number
  sessionKind: SessionKind
  answer?: string
  selected?: number[]
  files?: { path: string; content: string }[]
  hintsUsed: number
  revealed: boolean
  timeSpentSec: number
  createdAt: number
  score: number                // 0..10
  verdict: Verdict
  meetsLevelBar: boolean
  evaluator: Evaluator
  feedback?: Feedback
  run?: CodeRunSummary
  model?: string
  promptVersion?: string
  dontKnow?: boolean
}

export interface Profile {
  id: 'me'
  displayName: string
  yearsOfExperience: number
  currentLevel?: LevelCode
  targetLevel: LevelCode
  targetTrack: TrackCode
  targetRole: string
  interviewDate?: string       // ISO date
  onboardingCompleted: boolean
  createdAt: number
}
