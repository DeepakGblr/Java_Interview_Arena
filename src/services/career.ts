import { db, newId, type JdRow, type ResumeRow, type StoryRow } from '../db/db'
import type { LevelCode } from '../domain/types'
import { ai } from '../ai/provider'
import type { JdAnalysisOut, ResumeAnalysisOut, StoryCritiqueOut } from '../ai/schemas'
import { TOPICS, topicByCode } from '../data/syllabus'
import { MASTERY_BAR } from '../engine/mastery'
import { masteryMap } from './progress'

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024

/** Extracts text from PDF (pdf.js) or DOCX (mammoth) entirely in the browser; the file never leaves the device. */
export async function extractText(file: File): Promise<string> {
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('File is larger than 5 MB.')
  const name = file.name.toLowerCase()
  if (name.endsWith('.pdf')) {
    const pdfjs = await import('pdfjs-dist')
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
    const pages: string[] = []
    for (let i = 1; i <= Math.min(doc.numPages, 10); i++) {
      const content = await (await doc.getPage(i)).getTextContent()
      pages.push(content.items.map((it) => ('str' in it ? it.str : '')).join(' '))
    }
    return pages.join('\n').replace(/[ \t]+/g, ' ').trim()
  }
  if (name.endsWith('.docx')) {
    const mammoth = await import('mammoth')
    const r = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
    return r.value.trim()
  }
  if (name.endsWith('.txt') || name.endsWith('.md')) return (await file.text()).trim()
  throw new Error('Upload a PDF, DOCX or TXT file.')
}

export async function analyseResume(fileName: string, text: string, level: LevelCode, jd: JdRow | null): Promise<ResumeRow> {
  const r = await ai.resume(text.slice(0, 20_000), level, jd?.text.slice(0, 8_000) ?? null)
  const row: ResumeRow = { id: newId(), fileName, text, jdId: jd?.id, analysis: r.data, createdAt: Date.now() }
  await db.resumes.put(row)
  return row
}
export type ResumeAnalysis = ResumeAnalysisOut

export interface JdGap { topicCode: string; name: string; mastery: number; practised: boolean }

export async function analyseJd(text: string): Promise<JdRow> {
  const r = await ai.jd(text.slice(0, 12_000), TOPICS.map((t) => ({ code: t.code, name: t.name })))
  const valid = r.data.topicCodes.filter((c) => topicByCode(c))
  const row: JdRow = { id: newId(), title: r.data.title || 'Untitled role', company: r.data.company, text, analysis: { ...r.data, topicCodes: valid }, createdAt: Date.now() }
  await db.jds.put(row)
  return row
}
export type JdAnalysis = JdAnalysisOut

/** Gap analysis = JD topics joined with the candidate's real mastery (deterministic, no AI). */
export async function gapsFor(jd: JdRow): Promise<JdGap[]> {
  const m = await masteryMap()
  const codes = (jd.analysis as JdAnalysisOut | undefined)?.topicCodes ?? []
  return codes
    .map((code) => ({ topicCode: code, name: topicByCode(code)?.name ?? code, mastery: m.get(code)?.mastery ?? 0, practised: (m.get(code)?.attempts ?? 0) > 0 }))
    .sort((a, b) => a.mastery - b.mastery)
}
export const isGap = (g: JdGap) => g.mastery < MASTERY_BAR

export const STORY_TAGS = ['Ownership', 'Conflict', 'Failure', 'Leadership', 'Impact', 'Ambiguity', 'Deadline', 'Mentoring', 'Customer focus', 'Learning', 'Influence', 'Production incident']

export async function saveStory(s: Omit<StoryRow, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<StoryRow> {
  const existing = s.id ? await db.stories.get(s.id) : undefined
  const row: StoryRow = { ...existing, ...s, id: s.id ?? newId(), createdAt: existing?.createdAt ?? Date.now(), updatedAt: Date.now() }
  await db.stories.put(row)
  return row
}

export async function critiqueStory(story: StoryRow, level: LevelCode): Promise<StoryRow> {
  const text = `Title: ${story.title}\nSituation: ${story.situation}\nTask: ${story.task}\nAction: ${story.action}\nResult: ${story.result}`
  const r = await ai.story(text, STORY_TAGS, level)
  const tags = [...new Set([...story.tags, ...r.data.tags.filter((t) => STORY_TAGS.includes(t))])]
  const row = { ...story, tags, critique: r.data, updatedAt: Date.now() }
  await db.stories.put(row)
  return row
}
export type StoryCritique = StoryCritiqueOut
