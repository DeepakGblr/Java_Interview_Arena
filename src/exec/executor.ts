import type { JavaExecutor } from './types'
import { CheerpJExecutor } from './cheerpj'

let current: JavaExecutor | null = null

export function getExecutor(): JavaExecutor {
  current ??= new CheerpJExecutor()
  return current
}
/** Test seam (Vitest uses a local JDK or a fake). */
export function setExecutor(e: JavaExecutor | null) {
  current = e
}

export const RUN_LIMITS = { dsaMs: 5_000, outputMs: 5_000, machineCodingMs: 10_000 }
