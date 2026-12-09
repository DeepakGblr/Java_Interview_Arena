import { useState } from 'react'
import { Link } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { FileUp, Loader2, Sparkles, Trash2 } from 'lucide-react'
import { db, type JdRow, type ResumeRow, type StoryRow } from '../../db/db'
import { useAiStatus } from '../../hooks/useData'
import { useLearner } from '../../hooks/useLearner'
import { analyseJd, analyseResume, critiqueStory, extractText, gapsFor, isGap, saveStory, STORY_TAGS, type JdAnalysis, type JdGap, type ResumeAnalysis, type StoryCritique } from '../../services/career'
import { PageHeader } from '../../components/PageHeader'
import { SpeechButton } from '../../components/SpeechButton'
import { AiRequired, EmptyState, ErrorState, Notice, ScoreRing, Tabs } from '../../components/ui'

export function CareerPage() {
  const [tab, setTab] = useState<'resume' | 'jd' | 'stories'>('resume')
  const ai = useAiStatus()
  return (
    <>
      <PageHeader title="Career Tools" description="Resume analyser, job-description matcher and STAR story bank. Files are parsed in your browser; only extracted text is sent to your AI model." />
      {!ai.loading && !ai.connected && <div className="mb-4"><AiRequired what="Resume analysis, JD matching and story critique" /></div>}
      <Tabs label="Career tools" value={tab} onChange={setTab} items={[{ id: 'resume', label: 'Resume analyser' }, { id: 'jd', label: 'JD matcher' }, { id: 'stories', label: 'Story bank' }]} />
      {tab === 'resume' && <ResumeTab disabled={!ai.connected} />}
      {tab === 'jd' && <JdTab disabled={!ai.connected} />}
      {tab === 'stories' && <StoriesTab aiConnected={ai.connected} />}
    </>
  )
}

function ResumeTab({ disabled }: { disabled: boolean }) {
  const learner = useLearner()
  const jds = useLiveQuery(() => db.jds.orderBy('createdAt').reverse().toArray(), [])
  const history = useLiveQuery(() => db.resumes.orderBy('createdAt').reverse().toArray(), [])
  const [text, setText] = useState('')
  const [fileName, setFileName] = useState('pasted-resume.txt')
  const [jdId, setJdId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [current, setCurrent] = useState<ResumeRow | null>(null)

  const onFile = async (f: File | undefined) => {
    if (!f) return
    setError('')
    try { setText(await extractText(f)); setFileName(f.name) } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }
  const run = async () => {
    setBusy(true); setError('')
    try { setCurrent(await analyseResume(fileName, text, learner.level, jds?.find((j) => j.id === jdId) ?? null)) } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  const a = (current ?? history?.[0])?.analysis as ResumeAnalysis | undefined
  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <label className="btn-secondary w-fit cursor-pointer"><FileUp className="size-4" aria-hidden="true" />Upload PDF / DOCX<input type="file" accept=".pdf,.docx,.txt,.md" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} /></label>
        <div><label className="label" htmlFor="resume-text">Resume text</label><textarea id="resume-text" className="input min-h-48" value={text} onChange={(e) => setText(e.target.value)} placeholder="…or paste your resume here" /></div>
        <div>
          <label className="label" htmlFor="resume-jd">Compare against a job description (optional)</label>
          <select id="resume-jd" className="input" value={jdId} onChange={(e) => setJdId(e.target.value)}><option value="">General {learner.level} Java backend roles</option>{jds?.map((j) => <option key={j.id} value={j.id}>{j.title}{j.company ? ` — ${j.company}` : ''}</option>)}</select>
        </div>
        {error && <ErrorState message={error} />}
        <button type="button" className="btn-primary" disabled={disabled || busy || text.trim().length < 200} onClick={() => void run()}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Sparkles className="size-4" aria-hidden="true" />}Analyse resume</button>
      </div>
      {a && (
        <div className="space-y-4">
          <section className="card flex flex-wrap items-center gap-4">
            <ScoreRing score={a.atsScore / 10} size={72} />
            <div className="min-w-0 flex-1"><p className="text-sm muted">ATS-style score {Math.round(a.atsScore)}/100</p><p className="text-sm">{a.summary}</p><p className="mt-1 text-xs muted">Level fit: {a.levelFit}</p></div>
          </section>
          <div className="grid gap-4 md:grid-cols-2">
            <section className="card"><h3 className="mb-2 text-sm font-semibold">Strengths</h3><ul className="list-disc space-y-1 pl-5 text-sm">{a.strengths.map((s) => <li key={s}>{s}</li>)}</ul></section>
            <section className="card"><h3 className="mb-2 text-sm font-semibold">Missing keywords</h3><div className="flex flex-wrap gap-1.5">{a.missingKeywords.map((k) => <span key={k} className="badge bg-amber-500/15 text-amber-800 dark:text-amber-300">{k}</span>)}</div></section>
          </div>
          <section className="card"><h3 className="mb-2 text-sm font-semibold">Quantify your impact</h3><ul className="space-y-2">{a.quantifiedImpactSuggestions.map((s, i) => <li key={i} className="text-sm"><span className="block line-through muted">{s.original}</span><span className="block">→ {s.improved}</span></li>)}</ul></section>
          {a.redFlags.length > 0 && <section className="card"><h3 className="mb-2 text-sm font-semibold">Red flags for this level</h3><ul className="list-disc space-y-1 pl-5 text-sm">{a.redFlags.map((s) => <li key={s}>{s}</li>)}</ul></section>}
        </div>
      )}
    </div>
  )
}

function JdTab({ disabled }: { disabled: boolean }) {
  const jds = useLiveQuery(() => db.jds.orderBy('createdAt').reverse().toArray(), [])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<JdRow | null>(null)
  const [gaps, setGaps] = useState<JdGap[] | null>(null)
  const open = async (jd: JdRow) => { setSelected(jd); setGaps(await gapsFor(jd)) }
  const run = async () => {
    setBusy(true); setError('')
    try { await open(await analyseJd(text)); setText('') } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  const a = selected?.analysis as JdAnalysis | undefined
  const gapTopics = (gaps ?? []).filter(isGap)
  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <label className="label" htmlFor="jd-text">Paste a job description</label>
        <textarea id="jd-text" className="input min-h-40" value={text} onChange={(e) => setText(e.target.value)} />
        {error && <ErrorState message={error} />}
        <button type="button" className="btn-primary" disabled={disabled || busy || text.trim().length < 150} onClick={() => void run()}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Sparkles className="size-4" aria-hidden="true" />}Match against my skills</button>
      </div>
      {jds && jds.length > 0 && <div className="flex flex-wrap gap-2">{jds.map((j) => <button key={j.id} type="button" className={selected?.id === j.id ? 'btn-primary' : 'btn-secondary'} onClick={() => void open(j)}>{j.title}{j.company ? ` · ${j.company}` : ''}</button>)}</div>}
      {selected && a && gaps && (
        <div className="space-y-4">
          <section className="card space-y-2">
            <h3 className="font-semibold">{a.title}{a.company ? ` — ${a.company}` : ''} <span className="badge ml-1 bg-zinc-100 dark:bg-zinc-800">{a.seniority}</span></h3>
            <p className="text-sm">{a.summary}</p>
            <div className="flex flex-wrap gap-1.5">{a.requiredSkills.map((s) => <span key={s.skill} className={`badge ${s.importance === 'MUST' ? 'bg-accent-500/15 text-accent-700 dark:text-accent-400' : 'bg-zinc-100 dark:bg-zinc-800'}`}>{s.skill}</span>)}</div>
          </section>
          <section className="card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">Gap analysis: {gapTopics.length} of {gaps.length} topics below 70% mastery</h3>
              {gapTopics.length > 0 && <Link to={`/practice?topics=${gapTopics.slice(0, 12).map((g) => encodeURIComponent(g.topicCode)).join(',')}`} className="btn-primary">Practise the gaps</Link>}
            </div>
            <ul className="space-y-1.5">
              {gaps.map((g) => (
                <li key={g.topicCode} className="flex items-center gap-3 text-sm">
                  <span className="min-w-0 flex-1 truncate">{g.name}</span>
                  <span className="h-1.5 w-24 shrink-0 rounded-full bg-zinc-200 dark:bg-zinc-800"><span className={`block h-1.5 rounded-full ${isGap(g) ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${g.mastery}%` }} /></span>
                  <span className="w-20 shrink-0 text-right text-xs tabular-nums muted">{g.practised ? `${Math.round(g.mastery)}%` : 'not practised'}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  )
}

const EMPTY_STORY = { title: '', situation: '', task: '', action: '', result: '', tags: [] as string[] }

function StoriesTab({ aiConnected }: { aiConnected: boolean }) {
  const learner = useLearner()
  const stories = useLiveQuery(() => db.stories.orderBy('updatedAt').reverse().toArray(), [])
  const [draft, setDraft] = useState<typeof EMPTY_STORY & { id?: string }>(EMPTY_STORY)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const fields: [keyof typeof EMPTY_STORY, string][] = [['situation', 'Situation'], ['task', 'Task'], ['action', 'Action (what YOU did)'], ['result', 'Result (numbers!)']]
  const valid = draft.title.trim() && fields.every(([k]) => String(draft[k]).trim().length > 10)

  const save = async () => { await saveStory(draft); setDraft(EMPTY_STORY) }
  const critique = async (s: StoryRow) => {
    setBusy(s.id); setError('')
    try { await critiqueStory(s, learner.level) } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(null) }
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <h3 className="font-semibold">{draft.id ? 'Edit story' : 'New STAR story'}</h3>
        <div><label className="label" htmlFor="st-title">Title</label><input id="st-title" className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="e.g. Fixed checkout race condition" /></div>
        {fields.map(([k, label]) => (
          <div key={k}>
            <div className="mb-1 flex items-center justify-between"><label className="label mb-0" htmlFor={`st-${k}`}>{label}</label><SpeechButton onText={(t) => setDraft((d) => ({ ...d, [k]: String(d[k]) + t }))} /></div>
            <textarea id={`st-${k}`} className="input min-h-20" value={String(draft[k])} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
          </div>
        ))}
        <fieldset><legend className="label">Tags</legend><div className="flex flex-wrap gap-1.5">{STORY_TAGS.map((t) => <button key={t} type="button" aria-pressed={draft.tags.includes(t)} onClick={() => setDraft({ ...draft, tags: draft.tags.includes(t) ? draft.tags.filter((x) => x !== t) : [...draft.tags, t] })} className={`badge py-1 ${draft.tags.includes(t) ? 'bg-accent-700 text-white' : 'bg-zinc-100 dark:bg-zinc-800'}`}>{t}</button>)}</div></fieldset>
        <div className="flex gap-2"><button type="submit" className="btn-primary" disabled={!valid}>Save story</button>{draft.id && <button type="button" className="btn-ghost" onClick={() => setDraft(EMPTY_STORY)}>Cancel</button>}</div>
      </form>
      <div className="space-y-3">
        {error && <ErrorState message={error} />}
        {!stories?.length ? <EmptyState title="No stories yet">Build 6–8 stories that cover ownership, conflict, failure, leadership and impact.</EmptyState> : stories.map((s) => {
          const c = s.critique as StoryCritique | undefined
          return (
            <article key={s.id} className="card space-y-2">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold">{s.title}</h3>
                <div className="flex shrink-0 gap-1">
                  <button type="button" className="btn-ghost min-h-8 px-2 text-xs" onClick={() => setDraft({ id: s.id, title: s.title, situation: s.situation, task: s.task, action: s.action, result: s.result, tags: s.tags })}>Edit</button>
                  <button type="button" className="btn-ghost min-h-8 px-2" aria-label={`Delete ${s.title}`} onClick={() => void db.stories.delete(s.id)}><Trash2 className="size-4" /></button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1">{s.tags.map((t) => <span key={t} className="badge bg-zinc-100 dark:bg-zinc-800">{t}</span>)}</div>
              {c ? (
                <div className="space-y-2 rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
                  <p><strong>{c.score}/10</strong> · structure {c.structure} · ownership {c.ownership} · impact {c.impact} · clarity {c.clarity}</p>
                  <p>{c.feedback}</p>
                  <details><summary className="cursor-pointer text-xs font-semibold">Improved version</summary><p className="mt-1 whitespace-pre-wrap">{c.improvedVersion}</p></details>
                  {c.suggestedQuestions.length > 0 && <p className="text-xs muted">Answers: {c.suggestedQuestions.join(' · ')}</p>}
                </div>
              ) : <Notice>Not critiqued yet.</Notice>}
              <button type="button" className="btn-secondary" disabled={!aiConnected || busy === s.id} onClick={() => void critique(s)}>{busy === s.id ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Sparkles className="size-4" aria-hidden="true" />}{c ? 'Re-critique' : 'Critique with AI'}</button>
            </article>
          )
        })}
      </div>
    </div>
  )
}
