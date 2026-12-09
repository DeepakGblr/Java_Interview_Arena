import { db, newId } from '../db/db'
import type { CodingPayload, LevelCode, Question, QuestionType, TrackCode } from '../domain/types'
import { levelCode, levelNo } from '../domain/types'
import { ai, type GenOutput } from '../ai/provider'
import { AiError } from '../ai/client'
import { PROMPT_VERSIONS } from '../ai/prompts'
import { subjectByCode, topicByCode, subjectOfTopic } from '../data/syllabus'
import { contentHash, findDuplicate } from '../engine/similarity'
import { codingFiles, outputsMatch, summariseCodingRun } from '../exec/harness'
import { getExecutor, RUN_LIMITS } from '../exec/executor'
import { questionTitlesFor } from './bank'

export interface GenerateOptions {
  type: QuestionType
  topicCode: string
  level: LevelCode
  track: TrackCode
  difficulty: number
  variationOf?: Question
  followUpOf?: { question: Question; answer: string }
  signal?: AbortSignal
}

export type GenerateResult = { ok: true; question: Question; notes: string[] } | { ok: false; reason: string; code?: AiError['code'] }

/** Weak areas the generator should target: low-mastery sibling topics plus recent missing concepts on this topic. */
async function weakAreasFor(topicCode: string): Promise<string[]> {
  const subject = subjectOfTopic(topicCode)
  const mastery = (await db.mastery.toArray()).filter((m) => m.topicCode.startsWith(subject + '.') && m.attempts > 0 && m.mastery < 60)
  const recent = await db.attempts.where('topicCode').equals(topicCode).reverse().sortBy('createdAt')
  const missing = recent.slice(0, 5).flatMap((a) => a.feedback?.missingConcepts ?? [])
  return [...new Set([...missing.slice(0, 6), ...mastery.slice(0, 3).map((m) => topicByCode(m.topicCode)?.name ?? m.topicCode)])]
}

function toQuestion(type: QuestionType, out: GenOutput<QuestionType>, o: GenerateOptions, model: string): Omit<Question, 'contentHash'> {
  const base = {
    id: `ai-${newId()}`, topicCode: o.topicCode, subjectCode: subjectOfTopic(o.topicCode), type, level: o.level,
    difficulty: Math.min(5, Math.max(1, Math.round(out.difficulty))) as Question['difficulty'],
    title: out.title.slice(0, 200), body: out.body, source: 'AI' as const, verification: 'UNVERIFIED' as const,
    model, promptVersion: PROMPT_VERSIONS.generate, parentId: o.variationOf?.id ?? o.followUpOf?.question.id, createdAt: Date.now(),
    hints: 'hints' in out ? out.hints : [],
  }
  switch (type) {
    case 'MCQ': {
      const m = out as GenOutput<'MCQ'>
      const correct = [...new Set(m.correct)].sort()
      return { ...base, payload: { kind: 'MCQ', options: m.options, correct, optionExplanations: m.optionExplanations, ...(m.code ? { code: m.code } : {}) }, idealAnswer: m.idealAnswer }
    }
    case 'OUTPUT_PREDICTION': {
      const m = out as GenOutput<'OUTPUT_PREDICTION'>
      return { ...base, body: m.body || 'What does this program print? Type the exact output.', payload: { kind: 'OUTPUT_PREDICTION', code: m.code, expectedOutput: m.expectedOutput }, idealAnswer: m.idealAnswer }
    }
    case 'CODING': {
      const m = out as GenOutput<'CODING'>
      const payload: CodingPayload = {
        kind: 'CODING', signature: m.signature, methodName: m.methodName, starterCode: m.starterCode, constraints: m.constraints,
        examples: m.examples, tests: m.tests, compare: m.compare, pattern: m.pattern, expectedComplexity: m.expectedComplexity,
      }
      return { ...base, payload, referenceSolution: m.referenceSolution, idealAnswer: `\`\`\`java\n${m.referenceSolution}\n\`\`\`\n\nExpected complexity: ${m.expectedComplexity}. Pattern: ${m.pattern}.` }
    }
    case 'MACHINE_CODING': {
      const m = out as GenOutput<'MACHINE_CODING'>
      return { ...base, payload: { kind: 'MACHINE_CODING', durationMinutes: m.durationMinutes, requirements: m.requirements, starterFiles: m.starterFiles, demoMainClass: m.starterFiles.some((f) => f.path === 'Main.java') ? 'Main' : undefined }, idealAnswer: m.idealAnswer, rubricFocus: m.rubricFocus }
    }
    case 'SPRING_LAB': {
      const m = out as GenOutput<'SPRING_LAB'>
      return { ...base, payload: { kind: 'SPRING_LAB', files: m.files, task: m.task, failingTests: m.failingTests }, idealAnswer: m.idealAnswer }
    }
    case 'SCENARIO': {
      const m = out as GenOutput<'SCENARIO'>
      return { ...base, payload: { kind: 'SCENARIO', artifacts: m.artifacts }, idealAnswer: m.idealAnswer, rubricFocus: m.rubricFocus }
    }
    case 'SYSTEM_DESIGN': {
      const m = out as GenOutput<'SYSTEM_DESIGN'>
      return { ...base, payload: { kind: 'SYSTEM_DESIGN', requirements: m.requirements, scale: m.scale }, idealAnswer: m.idealAnswer, rubricFocus: m.rubricFocus }
    }
    default: {
      const m = out as GenOutput<'CONCEPTUAL'>
      return { ...base, payload: { kind: type as 'CONCEPTUAL' | 'BEHAVIOURAL' }, idealAnswer: m.idealAnswer, rubricFocus: m.rubricFocus }
    }
  }
}

/**
 * Validation pipeline (§5.2.3, ADR-0009): schema (done by the AI client) → runtime verification for
 * output/coding questions → duplicate check (hash + trigram similarity) → store in the device bank.
 */
async function validate(q: Omit<Question, 'contentHash'>): Promise<{ ok: true; question: Question; notes: string[] } | { ok: false; reason: string }> {
  const notes: string[] = []
  const exec = getExecutor()
  if (q.payload.kind === 'MCQ' && q.payload.correct.some((c) => c > 3)) return { ok: false, reason: 'invalid MCQ answer index' }
  if (q.payload.kind === 'OUTPUT_PREDICTION') {
    if (!(await exec.available())) return { ok: false, reason: 'Output questions are only served after running them, and the Java runtime is unavailable.' }
    const r = await exec.run({ files: [{ path: 'Main.java', content: q.payload.code }], mainClass: 'Main', timeoutMs: RUN_LIMITS.outputMs })
    if (r.status !== 'OK') return { ok: false, reason: `reference program did not run (${r.status})` }
    if (!outputsMatch(r.stdout, q.payload.expectedOutput)) {
      // trust the runtime, not the model: correct the expected output to what actually printed
      q = { ...q, payload: { ...q.payload, expectedOutput: r.stdout.replace(/\s+$/, '') } }
      notes.push('Expected output was corrected to the actual program output.')
    }
    q = { ...q, verification: 'RUNTIME' }
  }
  if (q.payload.kind === 'CODING') {
    if (await exec.available()) {
      const r = await exec.run({ files: codingFiles(q.payload, q.referenceSolution ?? ''), mainClass: 'Main', timeoutMs: RUN_LIMITS.dsaMs })
      const s = summariseCodingRun(q.payload, r)
      if (!s.compiled || s.passed !== s.total) return { ok: false, reason: `reference solution failed its own tests (${s.passed}/${s.total})` }
      q = { ...q, verification: 'RUNTIME' }
    } else {
      notes.push('Not verified: the Java runtime is unavailable, so the reference solution could not be run against the tests.')
    }
  }
  const sameTopic = await db.questions.where('topicCode').equals(q.topicCode).toArray()
  const hash = await contentHash(`${q.title}\n${q.body}`)
  if (sameTopic.some((x) => x.contentHash === hash)) return { ok: false, reason: 'exact duplicate' }
  const dup = findDuplicate(q, sameTopic)
  if (dup) return { ok: false, reason: `too similar to "${dup.title}"` }
  const question: Question = { ...q, contentHash: hash }
  await db.questions.put(question)
  return { ok: true, question, notes }
}

export async function generateQuestion(o: GenerateOptions): Promise<GenerateResult> {
  const topic = topicByCode(o.topicCode)
  const subject = subjectByCode(subjectOfTopic(o.topicCode))
  if (!topic || !subject) return { ok: false, reason: `Unknown topic ${o.topicCode}` }
  const avoid = await questionTitlesFor(o.topicCode)
  const reasons: string[] = []
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await ai.generate({
        type: o.type, subjectName: subject.name, topicName: topic.name, subtopics: topic.subtopics.map((s) => s.name),
        level: o.level, track: o.track, difficulty: o.difficulty, weakAreas: await weakAreasFor(o.topicCode),
        avoidTitles: [...avoid, ...reasons],
        variationOf: o.variationOf ? { title: o.variationOf.title, body: o.variationOf.body } : undefined,
        followUpOf: o.followUpOf ? { title: o.followUpOf.question.title, body: o.followUpOf.question.body, answer: o.followUpOf.answer } : undefined,
      }, o.signal)
      const v = await validate(toQuestion(o.type, res.data, o, res.model))
      if (v.ok) return v
      reasons.push(v.reason)
    } catch (e) {
      if (e instanceof AiError) return { ok: false, reason: e.message, code: e.code }
      if (e instanceof DOMException && e.name === 'AbortError') return { ok: false, reason: 'cancelled' }
      return { ok: false, reason: e instanceof Error ? e.message : String(e) }
    }
  }
  return { ok: false, reason: `Generated questions were rejected by validation: ${reasons.join('; ')}` }
}

export const harderLevel = (l: LevelCode, d: number) => (d >= 5 ? { level: levelCode(levelNo(l) + 1), difficulty: 3 } : { level: l, difficulty: d + 1 })
export const easierLevel = (l: LevelCode, d: number) => (d <= 1 ? { level: levelCode(levelNo(l) - 1), difficulty: 3 } : { level: l, difficulty: d - 1 })
