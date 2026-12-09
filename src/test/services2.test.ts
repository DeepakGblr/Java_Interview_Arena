import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, setKv, type MockRow } from '../db/db'
import { resetBreaker, transport } from '../ai/client'
import { ai } from '../ai/provider'
import { fetchModels, formatPricePerMillion, pickDefaultModel } from '../ai/models'
import { setExecutor } from '../exec/executor'
import type { JavaExecutor } from '../exec/types'
import type { Question } from '../domain/types'
import { ensureSeedLoaded } from '../services/bank'
import { evaluate } from '../services/evaluation'
import { generateQuestion } from '../services/generation'
import { applyTestOut, markStage, recordTeaching } from '../services/progress'
import { regenerateRoadmap } from '../services/roadmapService'
import { getHint, loadTeaching } from '../services/teaching'
import { buildReport, createMock, fallbackReport, maxTurns, nextTurn, scoreConversationalRound } from '../services/mock'
import { analyseResume, critiqueStory, saveStory } from '../services/career'
import { perLevelSummary } from '../engine/diagnostic'
import { fakeFetch } from './fakeOpenRouter'

const realFetch = transport.fetch
async function connectAi() {
  await setKv('ai.auth', { key: 'sk-or-v1-test', obtainedAt: Date.now(), limitUsd: 5, expiration: '30-days' })
  await setKv('ai.model', 'google/gemini-4-hydrogen')
}
beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  resetBreaker()
  transport.fetch = fakeFetch as typeof fetch
  transport.sleep = async () => {}
  setExecutor(null)
  await ensureSeedLoaded()
})
afterEach(() => { transport.fetch = realFetch })

const okExec = (stdout: string): JavaExecutor => ({ name: 'fake', available: async () => true, run: async () => ({ status: 'OK', compileOutput: '', stdout, exitCode: 0, durationMs: 1 }) })
const deadExec: JavaExecutor = { name: 'dead', available: async () => false, run: async () => { throw new Error('no') } }

describe('models', () => {
  it('fetches, caches and formats the model list', async () => {
    const f = vi.fn(fakeFetch)
    transport.fetch = f as typeof fetch
    const a = await fetchModels()
    const b = await fetchModels()
    expect(a).toEqual(b)
    expect(f).toHaveBeenCalledTimes(1)
    expect(pickDefaultModel([])).toBeNull()
    expect(pickDefaultModel([{ id: 'x/cheap', name: 'x', promptPrice: 1e-7, completionPrice: 1e-7, contextLength: 128000 }])).toBe('x/cheap')
    expect(formatPricePerMillion(0)).toBe('free')
    expect(formatPricePerMillion(0.0000015)).toBe('$1.5/M')
  })
})

describe('all AI provider methods round-trip through validation', () => {
  it('teach, hint, interview, round eval, report, resume, jd, story, design', async () => {
    await connectAi()
    const q = (await db.questions.get('seed-j11'))!
    expect((await ai.teach('HashMap', 'Core Java', 'L2', null, 0)).data.checkQuestions).toHaveLength(3)
    expect((await ai.hint(q, 1, '')).data.hint).toBeTruthy()
    expect((await ai.interviewTurn({ roundLabel: 'Core Java', roundType: 'CORE_JAVA', level: 'L3', track: null, transcript: [], turnsLeft: 3 })).data.action).toBe('NEW_QUESTION')
    expect((await ai.evaluateRound({ roundLabel: 'Core Java', level: 'L3', transcript: [{ prompt: 'q', answer: 'a' }] })).data.score).toBe(7)
    expect((await ai.report({ level: 'L3', track: null, rounds: [], overall: 7 })).data.twoWeekPlan.length).toBeGreaterThanOrEqual(7)
    expect((await ai.resume('resume', 'L3', 'jd')).data.atsScore).toBe(72)
    expect((await ai.story('story', ['Ownership'], 'L3')).data.score).toBe(7)
    expect((await ai.designFollowUps(q, 'L5', 'design')).data.followUps.length).toBeGreaterThan(0)
  })
})

describe('teaching & hints', () => {
  it('uses curated hints first, then AI, then a generic nudge', async () => {
    const seeded = (await db.questions.get('seed-a17'))!
    expect((await getHint(seeded, 1, '')).source).toBe('CURATED')
    const noHints = { ...seeded, hints: [] } as Question
    expect((await getHint(noHints, 1, '')).source).toBe('GENERIC')
    await connectAi()
    expect((await getHint(noHints, 2, '')).source).toBe('AI')
  })
  it('builds an offline lesson with check questions from the bank, AI lesson when connected', async () => {
    const off = await loadTeaching('CORE_JAVA.HASHMAP', 'L2', null, 0)
    expect(off.source).toBe('OFFLINE')
    expect(off.checkQuestions.length).toBeGreaterThan(0)
    await connectAi()
    expect((await loadTeaching('CORE_JAVA.HASHMAP', 'L2', null, 1)).source).toBe('AI')
  })
  it('records teaching, marks fundamentals done and schedules review on failure', async () => {
    await db.roadmap.add({ id: 'f', topicCode: 'CORE_JAVA.HASHMAP', stage: 'FUNDAMENTALS', status: 'PLANNED', order: 0 })
    await recordTeaching('CORE_JAVA.HASHMAP', undefined, 2, false)
    expect((await db.roadmap.get('f'))?.status).toBe('DONE')
    expect((await db.reviews.get('CORE_JAVA.HASHMAP'))!.dueAt).toBeGreaterThan(Date.now())
  })
})

describe('roadmap service & test-out', () => {
  it('regenerates the plan and skips topics on a passed test-out', async () => {
    const plan = await regenerateRoadmap({ id: 'me', displayName: 'A', yearsOfExperience: 2, targetLevel: 'L2', targetTrack: 'SERVICE', targetRole: 'x', onboardingCompleted: true, createdAt: 1 })
    expect(plan.rows.length).toBe(await db.roadmap.count())
    const topic = plan.rows[0]!.topicCode
    expect(await applyTestOut(topic, 60)).toBe(false)
    expect(await applyTestOut(topic, 80)).toBe(true)
    expect((await db.roadmap.where('topicCode').equals(topic).toArray()).every((r) => r.status === 'SKIPPED')).toBe(true)
    await markStage('NOPE', 'MCQ', 'DONE')
  })
})

describe('more grading paths', () => {
  const base = { hintsUsed: 0, revealed: false, timeSpentSec: 10, sessionKind: 'LAB' as const, level: 'L4' as const }
  it('machine coding: compiles in the runtime then AI reviews design', async () => {
    await connectAi()
    setExecutor(okExec('demo ok'))
    const q = (await db.questions.get('seed-j20'))!
    const r = await evaluate(q, { ...base, files: q.payload.kind === 'MACHINE_CODING' ? q.payload.starterFiles : [] })
    expect(r.attempt.evaluator).toBe('RUNTIME+AI')
    expect(r.attempt.run?.compiled).toBe(true)
  })
  it('spring lab: always AI-graded and labelled as not executed', async () => {
    await connectAi()
    const q = (await db.questions.get('seed-c19'))!
    const r = await evaluate(q, { ...base, files: q.payload.kind === 'SPRING_LAB' ? q.payload.files : [] })
    expect(r.attempt.evaluator).toBe('AI')
    expect(r.notes.join(' ')).toMatch(/cannot run in the browser/)
  })
  it('coding without AI or runtime asks for self-assessment', async () => {
    setExecutor(deadExec)
    const q = (await db.questions.get('seed-l02'))!
    expect((await evaluate(q, { ...base, files: [{ path: 'Solution.java', content: 'x' }] })).needsSelfScore).toBe(true)
  })
})

describe('generation for every type', () => {
  it('maps and stores conceptual, scenario and behavioural questions; corrects wrong expected output', async () => {
    await connectAi()
    for (const [type, topic] of [['CONCEPTUAL', 'ADVANCED_JAVA.JMM'], ['SCENARIO', 'SQL_DATABASES.CONNECTION_POOL'], ['BEHAVIOURAL', 'BEHAVIOURAL.STAR']] as const) {
      const r = await generateQuestion({ type, topicCode: topic, level: 'L4', track: 'PRODUCT', difficulty: 3 })
      expect(r.ok, JSON.stringify(r)).toBe(true)
    }
    setExecutor(okExec('42\n'))
    const r = await generateQuestion({ type: 'OUTPUT_PREDICTION', topicCode: 'CORE_JAVA.OOP', level: 'L2', track: 'PRODUCT', difficulty: 2 })
    expect(r.ok && r.question.payload.kind === 'OUTPUT_PREDICTION' && r.question.payload.expectedOutput).toBe('42')
    expect(r.ok && r.notes.join(' ')).toMatch(/corrected/)
  })
  it('rejects unknown topics', async () => {
    expect((await generateQuestion({ type: 'MCQ', topicCode: 'NOPE.X', level: 'L2', track: 'PRODUCT', difficulty: 2 })).ok).toBe(false)
  })
})

describe('mock interview orchestration', () => {
  it('runs a conversational round to a scorecard and builds a report', async () => {
    await connectAi()
    const mock = await createMock({ round: 'CORE_JAVA', level: 'L3' })
    expect(mock.rounds).toHaveLength(1)
    let m: MockRow = mock
    const t1 = await nextTurn(m, 0)
    expect(t1.action).toBe('NEW_QUESTION')
    m = { ...m, rounds: [{ ...m.rounds[0]!, turns: [{ prompt: t1.question, answer: 'Buckets and hashing', isFollowUp: false, askedAt: 1 }] }] }
    expect((await nextTurn(m, 0)).action).toBe('FOLLOW_UP')
    const scored = await scoreConversationalRound(m, 0)
    expect(scored).toMatchObject({ status: 'COMPLETED', score: 7, verdict: 'HIRE' })
    const done: MockRow = { ...m, rounds: [scored] }
    const { report, ai: usedAi } = await buildReport(done)
    expect(usedAi).toBe(true)
    expect(report.overallScore).toBe(7)
    expect(maxTurns(40)).toBe(4)
  })
  it('creates track loops filtered by level and falls back to a deterministic report offline', async () => {
    const l3 = await createMock({ track: 'PRODUCT', level: 'L3' })
    expect(l3.rounds.map((r) => r.roundType)).not.toContain('SYSTEM_DESIGN')
    const l4 = await createMock({ track: 'PRODUCT', level: 'L4' })
    expect(l4.rounds.map((r) => r.roundType)).toContain('SYSTEM_DESIGN')
    const offline = await buildReport({ ...l3, rounds: l3.rounds.map((r) => ({ ...r, status: 'COMPLETED', score: 5 })) })
    expect(offline.ai).toBe(false)
    expect(offline.report.twoWeekPlan).toHaveLength(14)
    expect(fallbackReport({ ...l3, rounds: [] }).overallScore).toBe(0)
  })
})

describe('career tools', () => {
  it('analyses a resume and critiques a story with valid tags only', async () => {
    await connectAi()
    const r = await analyseResume('cv.txt', 'Java developer with Spring Boot. '.repeat(20), 'L3', null)
    expect(await db.resumes.get(r.id)).toBeDefined()
    const s = await saveStory({ title: 'T', situation: 's'.repeat(20), task: 't'.repeat(20), action: 'a'.repeat(20), result: 'r'.repeat(20), tags: ['Impact'] })
    const c = await critiqueStory(s, 'L3')
    expect(c.tags).toEqual(['Impact', 'Ownership'])
    const updated = await saveStory({ ...s, title: 'T2' })
    expect(updated.createdAt).toBe(s.createdAt)
  })
})

describe('diagnostic summary', () => {
  it('counts per level', () => {
    expect(perLevelSummary([{ questionId: 'a', level: 'L2', correct: true, subjectCode: 'X' }, { questionId: 'b', level: 'L2', correct: false, subjectCode: 'X' }])).toEqual({ L2: { correct: 1, total: 2 } })
  })
})
