import type { Attempt, CodeRunSummary, Evaluator, Feedback, LevelCode, Question, SessionKind } from '../domain/types'
import { levelNo } from '../domain/types'
import { ai } from '../ai/provider'
import { AiError } from '../ai/client'
import { PROMPT_VERSIONS } from '../ai/prompts'
import { TOPICS, subjectOfTopic } from '../data/syllabus'
import { applyHintPenalty, clampScore, mcqScore, verdictFor } from '../engine/scoring'
import { codingFiles, mainClassOf, normaliseOutput, outputsMatch, summariseCodingRun } from '../exec/harness'
import { getExecutor, RUN_LIMITS } from '../exec/executor'
import type { SourceFile } from '../exec/types'

export interface AnswerInput {
  answer?: string
  selected?: number[]
  files?: SourceFile[]
  dontKnow?: boolean
  selfScore?: number          // used only when neither AI nor runtime can grade
  hintsUsed: number
  revealed: boolean
  timeSpentSec: number
  sessionKind: SessionKind
  level: LevelCode
}

export interface Evaluation {
  attempt: Omit<Attempt, 'id'>
  notes: string[]              // honest labels shown to the user (e.g. "AI-graded — not executed")
  needsSelfScore?: boolean     // grading impossible offline: ask the user to self-assess against the ideal answer
}

const topicCodesFor = (q: Question) => TOPICS.filter((t) => t.subjectCode === subjectOfTopic(q.topicCode)).map((t) => t.code)

function emptyFeedback(score: number, level: LevelCode, q: Question, explanation: string, meets = score >= 7): Feedback {
  const s = clampScore(score)
  return {
    score: s, verdict: verdictFor(s, meets), meetsLevelBar: meets,
    rubricBreakdown: { conceptual: s, accuracy: s, depth: s, practical: s, edgeCases: s, communication: s },
    correctPoints: [], missingConcepts: [], incorrectAssumptions: [],
    idealAnswer: q.idealAnswer ?? '', explanation, realWorldExample: '', followUpQuestions: [],
    revisionTopics: s < 6 ? [{ topicId: q.topicCode, reason: `Level ${level} bar not met on this topic` }] : [],
  }
}

function base(q: Question, input: AnswerInput): Omit<Attempt, 'id' | 'score' | 'verdict' | 'meetsLevelBar' | 'evaluator'> {
  return {
    questionId: q.id, topicCode: q.topicCode, subjectCode: q.subjectCode, type: q.type, level: input.level,
    difficulty: q.difficulty, sessionKind: input.sessionKind, answer: input.answer, selected: input.selected,
    files: input.files, hintsUsed: input.hintsUsed, revealed: input.revealed, timeSpentSec: input.timeSpentSec,
    createdAt: Date.now(), dontKnow: input.dontKnow,
  }
}

function finish(q: Question, input: AnswerInput, raw: number, evaluator: Evaluator, feedback: Feedback, extra: Partial<Attempt> = {}): Omit<Attempt, 'id'> {
  const score = input.dontKnow ? 0 : applyHintPenalty(raw, input.hintsUsed)
  const meets = !input.dontKnow && feedback.meetsLevelBar && score >= 6
  return { ...base(q, input), score, verdict: verdictFor(score, meets), meetsLevelBar: meets, evaluator, feedback: { ...feedback, score, verdict: verdictFor(score, meets), meetsLevelBar: meets }, ...extra }
}

/** Grades one answer. Deterministic first, runtime second, AI last; labels say which one decided (§6, §6.3). */
export async function evaluate(q: Question, input: AnswerInput): Promise<Evaluation> {
  const notes: string[] = []
  // "I don't know" = 0 and triggers Teaching Mode (§6.1)
  if (input.dontKnow) {
    return { attempt: finish(q, input, 0, 'DETERMINISTIC', emptyFeedback(0, input.level, q, 'You chose "I don\'t know". Teaching Mode will walk you through it.', false)), notes }
  }

  switch (q.payload.kind) {
    case 'MCQ': {
      const p = q.payload
      const s = mcqScore(input.selected ?? [], p.correct)
      const explanation = p.options.map((o, i) => `${p.correct.includes(i) ? '✅' : '❌'} **${o}** — ${p.optionExplanations[i]}`).join('\n\n')
      return { attempt: finish(q, input, s, 'DETERMINISTIC', emptyFeedback(s, input.level, q, explanation, s === 10)), notes }
    }
    case 'OUTPUT_PREDICTION': {
      const ok = outputsMatch(input.answer ?? '', q.payload.expectedOutput)
      const s = ok ? 10 : 0
      const explanation = `${ok ? 'Exact match.' : 'Not an exact match.'}\n\n**Actual output**\n\`\`\`\n${normaliseOutput(q.payload.expectedOutput)}\n\`\`\`\n\n${q.idealAnswer ?? ''}`
      notes.push(q.verification === 'UNVERIFIED' ? 'Expected output not verified by execution.' : 'Expected output was verified by running the program.')
      return { attempt: finish(q, input, s, 'DETERMINISTIC', emptyFeedback(s, input.level, q, explanation, ok)), notes }
    }
    case 'CODING':
      return evaluateCoding(q, input, notes)
    case 'MACHINE_CODING':
    case 'SPRING_LAB':
      return evaluateProject(q, input, notes)
    default:
      return evaluateText(q, input, notes)
  }
}

async function tryAi<T>(fn: () => Promise<T>, notes: string[]): Promise<T | null> {
  try {
    return await fn()
  } catch (e) {
    notes.push(e instanceof AiError ? e.message : `AI grading failed: ${e instanceof Error ? e.message : String(e)}`)
    return null
  }
}

async function evaluateCoding(q: Question, input: AnswerInput, notes: string[]): Promise<Evaluation> {
  if (q.payload.kind !== 'CODING') throw new Error('not coding')
  const files = input.files ?? []
  const source = files[0]?.content ?? input.answer ?? ''
  const exec = getExecutor()
  let run: CodeRunSummary | null = null
  if (await exec.available()) {
    const r = await exec.run({ files: codingFiles(q.payload, source), mainClass: 'Main', timeoutMs: RUN_LIMITS.dsaMs })
    run = summariseCodingRun(q.payload, r)
  } else {
    notes.push('Java runtime unavailable in this browser — tests were not executed.')
  }
  const review = await tryAi(() => ai.reviewCode(q, input.level, [{ path: 'Solution.java', content: source }], run, topicCodesFor(q)), notes)

  if (run) {
    const testScore = (run.passed / Math.max(1, run.total)) * 10
    const allPass = run.compiled && run.passed === run.total
    // tests decide pass/fail; AI only adjusts the score for quality/complexity (30%)
    const raw = review ? 0.7 * testScore + 0.3 * review.data.score : testScore
    const fb: Feedback = review
      ? { ...review.data, meetsLevelBar: allPass && review.data.meetsLevelBar }
      : emptyFeedback(testScore, input.level, q, run.compiled ? `${run.passed}/${run.total} tests passed.` : 'Compilation failed.', allPass)
    notes.push(allPass ? 'All tests passed (executed in your browser).' : `${run.passed}/${run.total} tests passed (executed in your browser).`)
    return { attempt: finish(q, input, allPass ? raw : Math.min(raw, 6), review ? 'RUNTIME+AI' : 'RUNTIME', fb, { run, model: review?.model, promptVersion: review ? PROMPT_VERSIONS.codeReview : undefined }), notes }
  }
  if (review) {
    notes.push('AI-graded — not executed. The score is the AI\'s judgement of correctness, not a test run.')
    const fb = { ...review.data, meetsLevelBar: review.data.likelyPassesTests && review.data.meetsLevelBar }
    return { attempt: finish(q, input, review.data.likelyPassesTests ? review.data.score : Math.min(review.data.score, 5), 'AI_NOT_EXECUTED', fb, { model: review.model, promptVersion: PROMPT_VERSIONS.codeReview }), notes }
  }
  return selfAssess(q, input, notes)
}

async function evaluateProject(q: Question, input: AnswerInput, notes: string[]): Promise<Evaluation> {
  const files = input.files ?? []
  let run: CodeRunSummary | null = null
  if (q.payload.kind === 'MACHINE_CODING') {
    const exec = getExecutor()
    if (await exec.available()) {
      const demo = q.payload.demoMainClass
      const main = demo ? files.find((f) => mainClassOf(f) === demo) : undefined
      const r = await exec.run({ files, mainClass: main ? mainClassOf(main) : null, timeoutMs: RUN_LIMITS.machineCodingMs })
      const compiled = r.status !== 'COMPILE_ERROR' && r.status !== 'UNAVAILABLE'
      run = { compiled, compileOutput: r.compileOutput, passed: compiled ? 1 : 0, total: 1, hiddenPassed: 0, hiddenTotal: 0, cases: [], stdout: r.stdout.slice(0, 4000), durationMs: r.durationMs, timedOut: r.status === 'TIMEOUT' }
      const compileSummary = compiled ? `Compiled${main ? ` and demo ran (${r.status})` : ''}.` : 'Did not compile.'
      notes.push(`${compileSummary} (executed in your browser)`)
    } else notes.push('Java runtime unavailable — the code was not compiled.')
  } else {
    notes.push('AI-graded — Spring Boot cannot run in the browser, so the lab\'s tests were not executed.')
  }
  const review = await tryAi(() => ai.reviewCode(q, input.level, files, run, topicCodesFor(q)), notes)
  if (review) {
    const raw = run && !run.compiled ? Math.min(review.data.score, 4) : review.data.score
    return { attempt: finish(q, input, raw, run ? 'RUNTIME+AI' : 'AI', review.data, { run: run ?? undefined, model: review.model, promptVersion: PROMPT_VERSIONS.codeReview }), notes }
  }
  return selfAssess(q, input, notes, run ?? undefined)
}

async function evaluateText(q: Question, input: AnswerInput, notes: string[]): Promise<Evaluation> {
  const r = await tryAi(() => ai.evaluate(q, input.level, input.answer ?? '', topicCodesFor(q)), notes)
  if (r) {
    // guard rails on top of the model's calibration: blank answers are 0, level bar is relative
    const answerLen = (input.answer ?? '').trim().length
    const raw = answerLen < 15 ? 0 : r.data.score
    const meets = r.data.meetsLevelBar && levelNo(input.level) >= 1
    return { attempt: finish(q, input, raw, 'AI', { ...r.data, meetsLevelBar: meets }, { model: r.model, promptVersion: r.promptVersion }), notes }
  }
  return selfAssess(q, input, notes)
}

/** Offline fallback: compare with the ideal answer and self-score; counted as assisted (lower mastery weight). */
function selfAssess(q: Question, input: AnswerInput, notes: string[], run?: CodeRunSummary): Evaluation {
  if (input.selfScore == null) {
    notes.push('No AI connection: compare your answer with the model answer and rate yourself.')
    return { attempt: finish(q, input, 0, 'SELF', emptyFeedback(0, input.level, q, 'Awaiting self-assessment.', false)), notes, needsSelfScore: true }
  }
  notes.push('Self-assessed (no AI grading available). Counts with reduced weight toward mastery.')
  const s = clampScore(input.selfScore)
  return { attempt: finish(q, { ...input, revealed: true }, s, 'SELF', emptyFeedback(s, input.level, q, 'Self-assessed against the model answer.', s >= 7), { run }), notes }
}
