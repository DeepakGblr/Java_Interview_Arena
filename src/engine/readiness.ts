import type { MasteryRow, MockRow } from '../db/db'
import type { LevelCode, RoundType, TrackCode } from '../domain/types'
import { ROUND_EVIDENCE, ROUND_LABEL, roundsFor, trackInfo } from '../data/tracks'
import { topicsUpTo } from '../data/syllabus'

export interface ReadinessComponent { roundType: RoundType; label: string; weight: number; score: number; coverage: number; mockScore: number | null }
export interface Readiness { track: TrackCode; level: LevelCode; pct: number | null; components: ReadinessComponent[]; weakest: string[] }

const MOCK_WINDOW_MS = 30 * 86_400_000

/**
 * Readiness per track (§11): weighted over the track's rounds. Each round's score is the mean mastery of the
 * topics that evidence it (unpractised topics count as 0, so gaps lower readiness), blended 60/40 with the
 * latest mock-interview score for that round in the last 30 days. Null until there is any evidence.
 */
export function readinessFor(track: TrackCode, level: LevelCode, mastery: Map<string, MasteryRow>, mocks: MockRow[], now = Date.now()): Readiness {
  const info = trackInfo(track)
  const rounds = roundsFor(track, level)
  const totalWeight = rounds.reduce((n, r) => n + (info.readinessWeights[r.roundType] ?? 0), 0) || 1
  const pool = topicsUpTo(level)
  let anyEvidence = false

  const components = rounds.map((r): ReadinessComponent => {
    const evidence = ROUND_EVIDENCE[r.roundType]
    const topics = pool.filter((t) => evidence.some((e) => t.code === e || t.subjectCode === e))
    const practised = topics.filter((t) => (mastery.get(t.code)?.attempts ?? 0) > 0)
    const topicScore = topics.length ? topics.reduce((n, t) => n + (mastery.get(t.code)?.mastery ?? 0), 0) / topics.length : 0
    const mockScores = mocks
      .filter((m) => m.status === 'COMPLETED' && now - (m.completedAt ?? 0) < MOCK_WINDOW_MS)
      .flatMap((m) => m.rounds.filter((x) => x.roundType === r.roundType && x.score != null).map((x) => ({ at: m.completedAt ?? 0, s: x.score! })))
      .sort((a, b) => b.at - a.at)
    const mockScore = mockScores[0]?.s ?? null
    if (practised.length || mockScore != null) anyEvidence = true
    const score = mockScore != null ? 0.6 * topicScore + 0.4 * mockScore * 10 : topicScore
    return {
      roundType: r.roundType, label: ROUND_LABEL[r.roundType],
      weight: (info.readinessWeights[r.roundType] ?? 0) / totalWeight,
      score: Math.round(score), coverage: topics.length ? practised.length / topics.length : 0, mockScore,
    }
  })
  const pct = anyEvidence ? Math.round(components.reduce((n, c) => n + c.weight * c.score, 0)) : null
  const weakest = [...components].sort((a, b) => a.score - b.score).slice(0, 2).map((c) => c.label)
  return { track, level, pct, components, weakest }
}
