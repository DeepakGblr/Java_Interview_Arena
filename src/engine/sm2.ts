import type { ReviewRow } from '../db/db'

const DAY = 86_400_000

/** Maps a 0–10 score to SM-2 quality 0–5. */
export const qualityFromScore = (score: number) => Math.max(0, Math.min(5, Math.round(score / 2)))

/** Classic SM-2 (SuperMemo 2) update. Failed recalls (q < 3) restart the interval. */
export function scheduleReview(topicCode: string, prev: ReviewRow | undefined, quality: number, now = Date.now()): ReviewRow {
  let ease = prev?.ease ?? 2.5
  let reps = prev?.repetitions ?? 0
  let interval = prev?.intervalDays ?? 0
  if (quality < 3) {
    reps = 0
    interval = 1
  } else {
    reps += 1
    interval = reps === 1 ? 1 : reps === 2 ? 6 : Math.round(interval * ease)
  }
  ease = Math.max(1.3, ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)))
  return { topicCode, ease: Math.round(ease * 100) / 100, intervalDays: interval, repetitions: reps, dueAt: now + interval * DAY, lastReviewedAt: now }
}
