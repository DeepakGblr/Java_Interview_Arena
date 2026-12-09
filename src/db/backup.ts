import { db } from './db'

const FORMAT = 'java-interview-arena-backup'
const VERSION = 1
/** kv keys never exported: API keys stay on the device they were entered on. */
const PRIVATE_KV = new Set(['ai.auth', 'ai.conn'])

export interface Backup {
  format: typeof FORMAT
  version: number
  exportedAt: string
  tables: Record<string, unknown[]>
}

export async function exportAll(): Promise<Backup> {
  const tables: Record<string, unknown[]> = {}
  for (const table of db.tables) {
    const rows = await table.toArray()
    tables[table.name] = table.name === 'kv' ? rows.filter((r) => !PRIVATE_KV.has((r as { key: string }).key)) : rows
  }
  return { format: FORMAT, version: VERSION, exportedAt: new Date().toISOString(), tables }
}

export class BackupError extends Error {}

/** Replaces all local data with the backup (except the AI sign-in on this device). */
export async function importAll(input: unknown): Promise<{ rows: number }> {
  const b = input as Partial<Backup>
  if (!b || b.format !== FORMAT || typeof b.tables !== 'object' || b.tables === null) {
    throw new BackupError('This file is not a Java Interview Arena backup.')
  }
  if ((b.version ?? 0) > VERSION) throw new BackupError('This backup was made by a newer version of the app.')
  const known = new Set(db.tables.map((t) => t.name))
  let rows = 0
  await db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) {
      if (table.name === 'kv') {
        const keep = (await table.toArray()).filter((r) => PRIVATE_KV.has((r as { key: string }).key))
        await table.clear()
        await table.bulkPut(keep)
      } else {
        await table.clear()
      }
    }
    for (const [name, data] of Object.entries(b.tables!)) {
      if (!known.has(name) || !Array.isArray(data)) continue
      const filtered = name === 'kv' ? data.filter((r) => !PRIVATE_KV.has((r as { key: string }).key)) : data
      await db.table(name).bulkPut(filtered)
      rows += filtered.length
    }
  })
  return { rows }
}

export async function deleteAllData() {
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) await t.clear()
  })
  try {
    localStorage.clear()
  } catch {
    /* ignore */
  }
}
