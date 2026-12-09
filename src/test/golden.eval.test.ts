// @vitest-environment node
import { describe, expect, it } from 'vitest'
import 'fake-indexeddb/auto'
import { db, setKv } from '../db/db'
import { GOLDEN } from '../data/golden'
import { ensureSeedLoaded } from '../services/bank'
import { evaluate } from '../services/evaluation'

/**
 * Evaluator drift check against the golden set (§6.4). Uses a REAL OpenRouter key, so it is skipped by default.
 * OPENROUTER_API_KEY=sk-or-… OPENROUTER_MODEL=google/gemini-4-hydrogen npm run eval:golden
 */
const key = process.env.OPENROUTER_API_KEY
const TOLERANCE = 1.5

describe.skipIf(!key)('golden set drift', () => {
  it('stays within tolerance of the reference scores', async () => {
    await Promise.all(db.tables.map((t) => t.clear()))
    await ensureSeedLoaded()
    await setKv('ai.auth', { key, obtainedAt: Date.now(), limitUsd: null, expiration: 'never' })
    await setKv('ai.model', process.env.OPENROUTER_MODEL ?? 'google/gemini-4-hydrogen')
    await setKv('ai.dailyQuota', 1000)
    const rows: { id: string; expected: number; actual: number; diff: number; note: string; model?: string }[] = []
    for (const g of GOLDEN) {
      const q = (await db.questions.get(g.questionId))!
      const ev = await evaluate(q, { answer: g.answer, dontKnow: /^i don'?t know\.?$/i.test(g.answer.trim()), hintsUsed: 0, revealed: false, timeSpentSec: 60, sessionKind: 'PRACTICE', level: g.level })
      rows.push({ id: g.id, expected: g.expected, actual: ev.attempt.score, diff: Math.abs(ev.attempt.score - g.expected), note: g.note, model: ev.attempt.model })
    }
    const mae = rows.reduce((n, r) => n + r.diff, 0) / rows.length
    const outliers = rows.filter((r) => r.diff > TOLERANCE)
    console.table(rows)
    console.log(`MAE ${mae.toFixed(2)} · outliers ${outliers.length}/${rows.length} · prompt evaluate.v1`)
    expect(mae).toBeLessThanOrEqual(1.25)
    expect(outliers.length).toBeLessThanOrEqual(Math.ceil(rows.length * 0.15))
  }, 600_000)
})
