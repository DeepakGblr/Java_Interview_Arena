// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { SEED_QUESTIONS } from '../data/seed'
import { codingFiles, outputsMatch, summariseCodingRun } from '../exec/harness'
import { LocalJdkExecutor } from './localJdk'

/**
 * Proves that every curated output-prediction answer and every coding reference solution is correct,
 * by compiling and running them on a real JDK (CI installs Java 21). Skipped when no JDK is on PATH.
 */
const hasJdk = LocalJdkExecutor.detect()
const jdk = new LocalJdkExecutor()

describe.skipIf(!hasJdk)('seed bank verified on a real JDK', () => {
  for (const q of SEED_QUESTIONS.filter((x) => x.payload.kind === 'OUTPUT_PREDICTION')) {
    it(`${q.id} output matches: ${q.title}`, async () => {
      if (q.payload.kind !== 'OUTPUT_PREDICTION') return
      const r = await jdk.run({ files: [{ path: 'Main.java', content: q.payload.code }], mainClass: 'Main', timeoutMs: 15_000 })
      expect(r.compileOutput).toBe('')
      expect(r.status).toBe('OK')
      expect(outputsMatch(r.stdout, q.payload.expectedOutput), `actual:\n${r.stdout}`).toBe(true)
    }, 30_000)
  }
  for (const q of SEED_QUESTIONS.filter((x) => x.payload.kind === 'CODING')) {
    it(`${q.id} reference solution passes all tests: ${q.title}`, async () => {
      if (q.payload.kind !== 'CODING') return
      const r = await jdk.run({ files: codingFiles(q.payload, q.referenceSolution!), mainClass: 'Main', timeoutMs: 15_000 })
      expect(r.status, r.compileOutput + r.stdout).toBe('OK')
      const s = summariseCodingRun(q.payload, r)
      expect(s.cases.filter((c) => c.status !== 'PASS'), JSON.stringify(s.cases)).toEqual([])
      expect(s.total).toBeGreaterThanOrEqual(4)
    }, 30_000)
    it(`${q.id} starter code compiles and fails the tests`, async () => {
      if (q.payload.kind !== 'CODING') return
      const r = await jdk.run({ files: codingFiles(q.payload, q.payload.starterCode), mainClass: 'Main', timeoutMs: 15_000 })
      expect(r.status, r.compileOutput).not.toBe('COMPILE_ERROR')
      expect(summariseCodingRun(q.payload, r).passed).toBe(0)
    }, 30_000)
  }
})
