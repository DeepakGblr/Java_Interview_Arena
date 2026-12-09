// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { GOLDEN } from '../data/golden'
import { SEED_QUESTIONS } from '../data/seed'

describe('golden set', () => {
  it('references real free-text seed questions and spans the score range', () => {
    const ids = new Set(SEED_QUESTIONS.filter((q) => ['CONCEPTUAL', 'BEHAVIOURAL', 'SCENARIO', 'SYSTEM_DESIGN'].includes(q.type)).map((q) => q.id))
    for (const g of GOLDEN) expect(ids.has(g.questionId), g.id).toBe(true)
    expect(Math.min(...GOLDEN.map((g) => g.expected))).toBe(0)
    expect(Math.max(...GOLDEN.map((g) => g.expected))).toBeGreaterThanOrEqual(8)
    expect(GOLDEN.length).toBeGreaterThanOrEqual(24)
  })
})
