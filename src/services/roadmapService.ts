import { db, newId } from '../db/db'
import type { Profile } from '../domain/types'
import { buildRoadmap } from '../engine/roadmap'
import { masteryMap } from './progress'

/** Rebuilds the personalised roadmap from current mastery (keeps nothing stale). */
export async function regenerateRoadmap(profile: Profile, today = new Date()) {
  const plan = buildRoadmap({
    targetLevel: profile.targetLevel, track: profile.targetTrack, mastery: await masteryMap(),
    today, interviewDate: profile.interviewDate,
  })
  await db.transaction('rw', db.roadmap, async () => {
    await db.roadmap.clear()
    await db.roadmap.bulkAdd(plan.rows.map((r) => ({ ...r, id: newId() })))
  })
  return plan
}
