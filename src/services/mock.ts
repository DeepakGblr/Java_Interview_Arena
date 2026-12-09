import LZString from 'lz-string'
import { db, newId, type MockReport, type MockRound, type MockRow } from '../db/db'
import type { LevelCode, RoundType, TrackCode, Verdict } from '../domain/types'
import { ai } from '../ai/provider'
import { ROUND_LABEL, roundsFor, trackInfo } from '../data/tracks'
import { verdictFor } from '../engine/scoring'

/** Rounds that are conversations with the AI interviewer; the others are coding/test rounds. */
export const CONVERSATIONAL: RoundType[] = ['CORE_JAVA', 'ADVANCED_JAVA', 'SPRING_BOOT', 'SQL_JPA', 'MICROSERVICES', 'KAFKA', 'SYSTEM_DESIGN', 'PRODUCTION_DEBUGGING', 'PROJECT_DEEP_DIVE', 'BEHAVIOURAL']
export const SINGLE_ROUNDS: RoundType[] = ['CORE_JAVA', 'ADVANCED_JAVA', 'SPRING_BOOT', 'SQL_JPA', 'DSA', 'MACHINE_CODING', 'MICROSERVICES', 'KAFKA', 'SYSTEM_DESIGN', 'PRODUCTION_DEBUGGING', 'PROJECT_DEEP_DIVE', 'BEHAVIOURAL']
const DEFAULT_MINUTES: Partial<Record<RoundType, number>> = { DSA: 45, MACHINE_CODING: 90, SYSTEM_DESIGN: 60, PROJECT_DEEP_DIVE: 45 }

export const maxTurns = (minutes: number) => Math.max(3, Math.min(6, Math.round(minutes / 10)))

export async function createMock(o: { track?: TrackCode; round?: RoundType; level: LevelCode; projectSummary?: string }): Promise<MockRow> {
  const rounds: MockRound[] = o.track
    ? roundsFor(o.track, o.level).map((r) => ({ roundType: r.roundType, durationMinutes: r.durationMinutes, status: 'PENDING', turns: [] }))
    : [{ roundType: o.round!, durationMinutes: DEFAULT_MINUTES[o.round!] ?? 40, status: 'PENDING', turns: [] }]
  const mock: MockRow = { id: newId(), track: o.track, level: o.level, status: 'IN_PROGRESS', rounds, projectSummary: o.projectSummary, startedAt: Date.now() }
  await db.mocks.put(mock)
  return mock
}

export const saveMock = (m: MockRow) => db.mocks.put(m)

/** Asks the AI interviewer for the next turn: a follow-up, a new question, or the end of the round. */
export async function nextTurn(mock: MockRow, idx: number) {
  const round = mock.rounds[idx]!
  const answered = round.turns.filter((t) => t.answer !== undefined)
  const turnsLeft = maxTurns(round.durationMinutes) - answered.length
  if (turnsLeft <= 0) return { action: 'END_ROUND' as const, question: '' }
  const r = await ai.interviewTurn({
    roundLabel: ROUND_LABEL[round.roundType], roundType: round.roundType, level: mock.level,
    track: mock.track ? trackInfo(mock.track).name : null,
    transcript: round.turns.map((t) => ({ prompt: t.prompt, answer: t.answer })), turnsLeft,
    project: round.roundType === 'PROJECT_DEEP_DIVE' ? mock.projectSummary : undefined,
  })
  return { action: r.data.action, question: r.data.question }
}

export async function scoreConversationalRound(mock: MockRow, idx: number): Promise<MockRound> {
  const round = mock.rounds[idx]!
  const r = await ai.evaluateRound({ roundLabel: ROUND_LABEL[round.roundType], level: mock.level, transcript: round.turns.map((t) => ({ prompt: t.prompt, answer: t.answer })) })
  return { ...round, status: 'COMPLETED', score: r.data.score, verdict: r.data.verdict, strengths: r.data.strengths, weaknesses: r.data.weaknesses, summary: r.data.summary, evaluator: 'AI', completedAt: Date.now() }
}

/** Overall score: weighted by the track's readiness weights (equal weights for single rounds). */
export function overallScore(mock: MockRow): number {
  const done = mock.rounds.filter((r) => r.status === 'COMPLETED' && r.score != null)
  if (!done.length) return 0
  const weights = mock.track ? trackInfo(mock.track).readinessWeights : {}
  let num = 0
  let den = 0
  for (const r of done) {
    const w = weights[r.roundType] ?? 1
    num += w * r.score!
    den += w
  }
  return Math.round((num / den) * 10) / 10
}

export function fallbackReport(mock: MockRow): MockReport {
  const overall = overallScore(mock)
  const weak = [...mock.rounds].filter((r) => r.score != null).sort((a, b) => a.score! - b.score!)
  const focus = weak.slice(0, 3).map((r) => ROUND_LABEL[r.roundType])
  return {
    overallScore: overall, overallVerdict: verdictFor(overall),
    levelAssessment: `Scored ${overall}/10 against the ${mock.level} bar.`,
    strengths: mock.rounds.flatMap((r) => r.strengths ?? []).slice(0, 5),
    weaknesses: mock.rounds.flatMap((r) => r.weaknesses ?? []).slice(0, 5),
    readiness: overall >= 7 ? 'Likely ready for this loop.' : overall >= 5.5 ? 'Borderline — focus on the weakest rounds.' : 'Not ready yet — follow the plan below.',
    twoWeekPlan: Array.from({ length: 14 }, (_, i) => ({ day: i + 1, focus: focus[i % Math.max(1, focus.length)] ?? 'Mixed practice', tasks: [i % 7 === 6 ? 'Run a mock round and review the scorecard' : 'Practise 6–8 questions and review feedback'] })),
  }
}

export async function buildReport(mock: MockRow): Promise<{ report: MockReport; ai: boolean }> {
  const overall = overallScore(mock)
  try {
    const r = await ai.report({
      level: mock.level, track: mock.track ? trackInfo(mock.track).name : null, overall,
      rounds: mock.rounds.filter((x) => x.score != null).map((x) => ({ label: ROUND_LABEL[x.roundType], score: x.score!, verdict: x.verdict ?? '', summary: x.summary ?? '', weaknesses: x.weaknesses ?? [] })),
    })
    return { report: { ...r.data, overallScore: overall, overallVerdict: verdictFor(overall) as Verdict }, ai: true }
  } catch {
    return { report: fallbackReport(mock), ai: false }
  }
}

// ------------------------------------------------------------- share link (no server: the data is in the URL)
export interface SharedReport { v: 1; track: string | null; level: LevelCode; date: string; report: MockReport; rounds: { label: string; score: number | null; verdict: Verdict | null }[] }

export function shareLink(mock: MockRow, baseUrl: string): string {
  const data: SharedReport = {
    v: 1, track: mock.track ? trackInfo(mock.track).name : null, level: mock.level,
    date: new Date(mock.completedAt ?? Date.now()).toISOString().slice(0, 10), report: mock.report!,
    rounds: mock.rounds.map((r) => ({ label: ROUND_LABEL[r.roundType], score: r.score ?? null, verdict: r.verdict ?? null })),
  }
  return `${baseUrl}#/report?d=${LZString.compressToEncodedURIComponent(JSON.stringify(data))}`
}

export function decodeShared(d: string): SharedReport | null {
  try {
    const json = LZString.decompressFromEncodedURIComponent(d)
    const parsed = json ? (JSON.parse(json) as SharedReport) : null
    return parsed && parsed.v === 1 && parsed.report ? parsed : null
  } catch {
    return null
  }
}

/** Downloadable PDF report (text layout; generated in the browser). */
export async function downloadPdf(r: SharedReport) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()
  const margin = 48
  let y = margin
  const line = (text: string, size = 11, bold = false, gap = 6) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(size)
    for (const l of doc.splitTextToSize(text, W - margin * 2) as string[]) {
      if (y > doc.internal.pageSize.getHeight() - margin) { doc.addPage(); y = margin }
      doc.text(l, margin, y)
      y += size + 3
    }
    y += gap
  }
  line('Java Interview Arena — Mock Interview Report', 18, true, 4)
  line(`${r.track ?? 'Single round'} · Level ${r.level} · ${r.date}`, 10, false, 14)
  line(`Overall: ${r.report.overallScore}/10 — ${r.report.overallVerdict.replace('_', ' ')}`, 14, true)
  line(r.report.levelAssessment)
  line('Rounds', 13, true, 2)
  for (const x of r.rounds) line(`• ${x.label}: ${x.score ?? '—'}/10 ${x.verdict ? `(${x.verdict.replace('_', ' ')})` : ''}`)
  line('Strengths', 13, true, 2)
  for (const s of r.report.strengths) line(`• ${s}`)
  line('Weaknesses', 13, true, 2)
  for (const s of r.report.weaknesses) line(`• ${s}`)
  line('Readiness', 13, true, 2)
  line(r.report.readiness)
  line('Two-week plan', 13, true, 2)
  for (const d of r.report.twoWeekPlan) line(`Day ${d.day} — ${d.focus}: ${d.tasks.join('; ')}`, 10, false, 2)
  doc.save(`mock-report-${r.date}.pdf`)
}
