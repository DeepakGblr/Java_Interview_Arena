import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { Bot, Check, Cpu, Database, Download, ExternalLink, Eye, EyeOff, LogOut, Palette, ShieldCheck, Upload, User } from 'lucide-react'
import { buildAuthUrl, type Expiration } from '../../ai/auth'
import { resetBreaker, SPEED_KV, testConnection, usageToday, type AnswerSpeed } from '../../ai/client'
import { AUTO_MODEL, disconnect, maskKey, PROVIDERS, providerDef, saveConnection, validateConnection, type AiConnection, type ProviderId } from '../../ai/providers'
import { fetchModels, formatPricePerMillion, rankModels, type ModelInfo } from '../../ai/models'
import { db, getKv, setKv } from '../../db/db'
import { deleteAllData, exportAll, importAll } from '../../db/backup'
import { getExecutor } from '../../exec/executor'
import { ACCENTS, useTheme, type ThemeMode } from '../../app/theme'
import { useAiStatus, useProfile } from '../../hooks/useData'
import { ensureRuntime, useRuntime } from '../../hooks/useRuntime'
import { PageHeader } from '../../components/PageHeader'
import { RuntimeStatus } from '../../components/RuntimeStatus'
import { ErrorState, Notice } from '../../components/ui'
import { Section } from '../dashboard/DashboardPage'

export function SettingsPage() {
  const [params] = useSearchParams()
  return (
    <>
      <PageHeader title="Settings" />
      <div className="space-y-4">
        {params.get('connected') === '1' && <Notice tone="success">Signed in with OpenRouter. Your key is stored only in this browser.</Notice>}
        <AiSection />
        <RuntimeSection />
        <AppearanceSection />
        <ProfileSection />
        <DataSection />
        <PrivacySection />
      </div>
    </>
  )
}

function AiSection() {
  const ai = useAiStatus()
  const signInError = useLiveQuery(() => getKv<string | null>('ui.signInError', null), [])
  const usage = useLiveQuery(() => usageToday(), [])
  if (ai.loading) return null
  return (
    <Section title="AI connection (bring your own key)" icon={<Bot className="size-4" />}>
      {signInError && <div className="mb-3"><ErrorState title="Sign-in failed" message={signInError} /><button type="button" className="mt-2 text-xs underline" onClick={() => void db.kv.delete('ui.signInError')}>Dismiss</button></div>}
      {!ai.conn ? <ConnectForm /> : (
        <div className="space-y-4">
          <p className="flex flex-wrap items-center gap-2 text-sm"><Check className="size-4 text-emerald-500" aria-hidden="true" />
            Connected to <strong>{ai.providerName}</strong>
            {ai.conn.via === 'oauth'
              ? <> via sign-in{ai.auth ? ` · limit ${ai.auth.limitUsd != null ? `$${ai.auth.limitUsd}` : 'none'} · expires ${ai.auth.expiration.replace('-', ' ')}` : ''}</>
              : <> · key <code className="font-mono text-xs">{ai.conn.apiKey ? maskKey(ai.conn.apiKey) : 'none'}</code></>}
            {providerDef(ai.conn.provider).editableBaseUrl && <> · <code className="font-mono text-xs">{ai.conn.baseUrl}</code></>}
          </p>
          <ModelPicker conn={ai.conn} model={ai.model} activeModel={ai.activeModel} />
          <SpeedPicker />
          <TestButton disabled={!ai.model} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label" htmlFor="ai-quota">Daily AI call limit (protects your credits)</label>
              <input id="ai-quota" type="number" min={1} max={2000} className="input" value={ai.quota} onChange={(e) => void setKv('ai.dailyQuota', Math.max(1, Math.min(2000, Number(e.target.value) || 1)))} /></div>
            <div className="text-sm"><p className="label">Today</p><p className="tabular-nums">{usage?.calls ?? 0} calls · {(usage?.tokens ?? 0).toLocaleString()} tokens{(usage?.cost ?? 0) > 0 ? ` · $${(usage?.cost ?? 0).toFixed(4)}` : ''}</p></div>
          </div>
          <button type="button" className="btn-secondary" onClick={() => void disconnect().then(resetBreaker)}><LogOut className="size-4" aria-hidden="true" />Disconnect (forget key on this device)</button>
        </div>
      )}
    </Section>
  )
}

function ConnectForm() {
  const [provider, setProvider] = useState<ProviderId>('openrouter')
  const def = providerDef(provider)
  const [apiKey, setApiKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [baseUrl, setBaseUrl] = useState(def.baseUrl)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [limit, setLimit] = useState<string>('5')
  const [expiration, setExpiration] = useState<Expiration>('30-days')

  const choose = (id: ProviderId) => { setProvider(id); setBaseUrl(providerDef(id).baseUrl); setError('') }
  const connect = async () => {
    const candidate = { provider, apiKey: apiKey.trim(), baseUrl: (def.editableBaseUrl ? baseUrl : def.baseUrl).trim(), via: 'key' as const }
    const invalid = validateConnection(candidate)
    if (invalid) { setError(invalid); return }
    setBusy(true); setError('')
    try {
      // listing models doubles as a key check; some servers don't expose /models, so a failure there is not fatal
      await fetchModels({ ...candidate, savedAt: Date.now() }, true)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (/HTTP 40[13]/.test(msg)) { setError(`${def.name} rejected this key. Check it and try again.`); setBusy(false); return }
    }
    resetBreaker()
    await saveConnection(candidate, AUTO_MODEL)  // Auto: the app picks a current model and falls back if one fails
    setBusy(false)
  }

  return (
    <div className="space-y-3">
      <p className="text-sm">Use the AI provider you prefer with your own API key. Requests go straight from this browser to that provider; you pay them directly. The key is stored only in this browser and is never exported.</p>
      <div><label className="label" htmlFor="ai-provider">Provider</label>
        <select id="ai-provider" className="input" value={provider} onChange={(e) => choose(e.target.value as ProviderId)}>
          {PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        {def.note && <p className="mt-1 text-xs muted">{def.note}</p>}
      </div>
      {def.editableBaseUrl && (
        <div><label className="label" htmlFor="ai-base">Base URL</label>
          <input id="ai-base" className="input font-mono" inputMode="url" placeholder="https://api.example.com/v1" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} /></div>
      )}
      <div>
        <label className="label" htmlFor="ai-key">API key{def.needsKey ? '' : ' (optional)'}</label>
        <div className="flex gap-2">
          <input id="ai-key" className="input font-mono" type={showKey ? 'text' : 'password'} autoComplete="off" spellCheck={false} placeholder={def.keyHint ?? ''} value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
          <button type="button" className="btn-secondary" aria-label={showKey ? 'Hide key' : 'Show key'} aria-pressed={showKey} onClick={() => setShowKey(!showKey)}>{showKey ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}</button>
        </div>
        {def.keyUrl && <p className="mt-1 text-xs"><a className="underline" href={def.keyUrl} target="_blank" rel="noreferrer">Get an API key from {def.name}<ExternalLink className="ml-1 inline size-3" aria-hidden="true" /></a> · tip: create a key with a spending limit just for this app.</p>}
      </div>
      {error && <ErrorState message={error} />}
      <button type="button" className="btn-primary" disabled={busy} onClick={() => void connect()}>{busy ? 'Connecting…' : `Connect ${def.name}`}</button>

      {provider === 'openrouter' && (
        <div className="space-y-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
          <p className="text-sm">No key yet? Sign in with OpenRouter and it issues a key for this app automatically, capped by the limit you choose.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label" htmlFor="ai-limit">Spending limit for this key</label>
              <select id="ai-limit" className="input" value={limit} onChange={(e) => setLimit(e.target.value)}><option value="1">$1</option><option value="5">$5</option><option value="10">$10</option><option value="25">$25</option><option value="">No limit</option></select></div>
            <div><label className="label" htmlFor="ai-exp">Key expires after</label>
              <select id="ai-exp" className="input" value={expiration} onChange={(e) => setExpiration(e.target.value as Expiration)}><option value="7-days">7 days</option><option value="30-days">30 days</option><option value="90-days">90 days</option><option value="never">Never</option></select></div>
          </div>
          <button type="button" className="btn-secondary" onClick={() => void buildAuthUrl({ limitUsd: limit ? Number(limit) : null, expiration }).then((u) => { location.href = u })}>Sign in with OpenRouter</button>
        </div>
      )}
      {location.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(location.hostname) && <Notice tone="warn">This page is served over plain HTTP. Use HTTPS (GitHub Pages does) so your key is protected in transit.</Notice>}
    </div>
  )
}

function ModelPicker({ conn, model, activeModel }: { conn: AiConnection; model: string | null; activeModel: string | null }) {
  const [models, setModels] = useState<ModelInfo[] | null>(null)
  const [modelError, setModelError] = useState('')
  const [filter, setFilter] = useState('')
  const [manual, setManual] = useState('')
  const connKey = `${conn.provider}|${conn.baseUrl}|${conn.savedAt}`

  useEffect(() => {
    let live = true
    fetchModels(conn).then(async (m) => {
      if (!live) return
      setModels(m); setModelError('')
      if (!model) await setKv('ai.model', AUTO_MODEL)
    }).catch((e) => { if (live) { setModels([]); setModelError(e instanceof Error ? e.message : String(e)) } })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connKey])

  const recommended = useMemo(() => new Set(rankModels(models ?? [], conn.provider).slice(0, 8)), [models, conn.provider])
  const match = (id: string) => !filter || id.toLowerCase().includes(filter.toLowerCase())
  const recShown = (models ?? []).filter((m) => recommended.has(m.id) && match(m.id))
  recShown.sort((a, b) => [...recommended].indexOf(a.id) - [...recommended].indexOf(b.id))
  const otherShown = (models ?? []).filter((m) => !recommended.has(m.id) && match(m.id)).slice(0, 200)
  const auto = model === AUTO_MODEL
  const selected = models?.find((m) => m.id === activeModel)
  const priced = conn.provider === 'openrouter'
  const label = (m: ModelInfo) => (priced ? `${m.id} · in ${formatPricePerMillion(m.promptPrice)} / out ${formatPricePerMillion(m.completionPrice)}` : m.id)
  const choose = (id: string) => { resetBreaker(); void setKv('ai.model', id) }
  const known = auto || !model || (models ?? []).some((m) => m.id === model)

  return (
    <div className="space-y-2">
      <label className="label" htmlFor="ai-model-filter">Model ({models ? `${models.length} available` : 'loading list…'})</label>
      {modelError && <Notice tone="warn">Couldn't list models ({modelError}). Auto will try {providerDef(conn.provider).name}'s usual models, or type a model ID below.</Notice>}
      <div className="grid gap-2 sm:grid-cols-2">
        <input id="ai-model-filter" className="input" placeholder="Filter, e.g. gpt, claude, gemini, llama" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <select aria-label="Model" className="input" value={model ?? AUTO_MODEL} onChange={(e) => choose(e.target.value)}>
          <option value={AUTO_MODEL}>Auto: best available model (recommended)</option>
          {!known && model && <option value={model}>{model}</option>}
          {recShown.length > 0 && <optgroup label="Recommended">{recShown.map((m) => <option key={m.id} value={m.id}>{label(m)}</option>)}</optgroup>}
          {otherShown.length > 0 && <optgroup label="All other models (may not work with every key)">{otherShown.map((m) => <option key={m.id} value={m.id}>{label(m)}</option>)}</optgroup>}
        </select>
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (manual.trim()) { choose(manual.trim()); setManual('') } }}>
        <input aria-label="Model ID" className="input font-mono" placeholder="Or type a model ID, e.g. gpt-5-mini" value={manual} onChange={(e) => setManual(e.target.value)} />
        <button type="submit" className="btn-secondary">Use</button>
      </form>
      <p className="text-xs muted">
        {auto
          ? (activeModel ? <>Auto is using <code className="font-mono">{activeModel}</code>. If it stops working, Auto moves to the next recommended model.</> : 'Auto picks a current model on first use and switches if one is unavailable to your key.')
          : model ? <>Using <code className="font-mono">{model}</code> only (no fallback).</> : 'No model chosen yet.'}
        {selected && selected.contextLength > 0 ? ` Context ${selected.contextLength.toLocaleString()} tokens.` : ''}
        {selected && priced ? ` Input ${formatPricePerMillion(selected.promptPrice)}, output ${formatPricePerMillion(selected.completionPrice)}.` : ''}
      </p>
      {!auto && model && <button type="button" className="text-xs underline" onClick={() => choose(AUTO_MODEL)}>Switch to Auto</button>}
    </div>
  )
}

function SpeedPicker() {
  const speed = useLiveQuery(() => getKv<AnswerSpeed>(SPEED_KV, 'fast'), []) ?? 'fast'
  return (
    <div>
      <label className="label" htmlFor="ai-speed">Answer speed</label>
      <select id="ai-speed" className="input" value={speed} onChange={(e) => void setKv(SPEED_KV, e.target.value as AnswerSpeed)}>
        <option value="fast">Fast: less model thinking (recommended)</option>
        <option value="default">Model default</option>
        <option value="thorough">Thorough: more thinking, slower</option>
      </select>
      <p className="mt-1 text-xs muted">Thinking models (Gemini 3+, GPT-5, o-series) are slow at their default setting. Fast asks them to think less; models without a thinking setting are unaffected.</p>
    </div>
  )
}

function TestButton({ disabled }: { disabled: boolean }) {
  const [state, setState] = useState<{ tone: 'success' | 'warn'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true); setState(null)
    const r = await testConnection()
    setState(r.ok
      ? { tone: 'success', text: `Working — ${r.model} answered in ${Math.round(r.ms)} ms.${r.skipped.length ? ` Skipped: ${r.skipped.map((s) => `${s.model} (${s.reason})`).join(', ')}.` : ''}` }
      : { tone: 'warn', text: r.message })
    setBusy(false)
  }
  return (
    <div className="space-y-2">
      <button type="button" className="btn-secondary" disabled={disabled || busy} onClick={() => void run()}>{busy ? 'Testing…' : 'Test connection'}</button>
      {state && <div role="status"><Notice tone={state.tone}>{state.text}</Notice></div>}
    </div>
  )
}

function RuntimeSection() {
  const rt = useRuntime()
  const [test, setTest] = useState<string | null>(null)
  const [plain, setPlain] = useState(() => { try { return localStorage.getItem('arena.plainEditor') === '1' } catch { return false } })
  const selfTest = async () => {
    setTest('Running…')
    if (!(await ensureRuntime())) { setTest('Runtime unavailable — coding answers will be AI-graded without execution.'); return }
    const r = await getExecutor().run({ files: [{ path: 'Main.java', content: 'public class Main {\n  record P(int x, int y) {}\n  public static void main(String[] a) {\n    Object o = new P(3, 4);\n    String s = switch (o) { case P(int x, int y) -> "sum=" + (x + y); default -> "?"; };\n    System.out.println(s + " java=" + Runtime.version().feature());\n  }\n}' }], mainClass: 'Main', timeoutMs: 20_000 })
    setTest(r.status === 'OK' ? `✔ ${r.stdout.trim()} (${Math.round(r.durationMs)} ms)` : `✘ ${r.status}: ${r.compileOutput || r.stdout || r.detail || ''}`.slice(0, 400))
  }
  return (
    <Section title="Java runtime (in your browser)" icon={<Cpu className="size-4" />}>
      <div className="space-y-3 text-sm">
        <p>Code runs on CheerpJ 5 (a WebAssembly JVM, Java 21) inside a sandboxed frame on this page. The first load downloads tens of MB, then it's cached. Spring Boot labs are AI-graded because Spring can't run in a browser.</p>
        <RuntimeStatus />
        <div className="flex flex-wrap gap-2"><button type="button" className="btn-secondary" disabled={rt.status === 'loading'} onClick={() => void selfTest()}>Run self-test</button></div>
        {test && <p role="status" className="font-mono text-xs">{test}</p>}
        <label className="flex items-center gap-2"><input type="checkbox" checked={plain} onChange={(e) => { setPlain(e.target.checked); try { localStorage.setItem('arena.plainEditor', e.target.checked ? '1' : '0') } catch { /* ignore */ } }} />Use the simple text editor instead of Monaco (better on phones)</label>
      </div>
    </Section>
  )
}

function AppearanceSection() {
  const { mode, setMode, accent, setAccent } = useTheme()
  return (
    <Section title="Appearance" icon={<Palette className="size-4" />}>
      <fieldset className="mb-3"><legend className="label">Theme</legend>
        <div className="flex flex-wrap gap-2">{(['dark', 'light', 'system'] as ThemeMode[]).map((m) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={mode === m ? 'btn-primary' : 'btn-secondary'}>{m[0]!.toUpperCase() + m.slice(1)}</button>)}</div>
      </fieldset>
      <fieldset><legend className="label">Accent colour</legend>
        <div className="flex flex-wrap gap-3">{ACCENTS.map((a) => (
          <button key={a.id} type="button" aria-pressed={accent === a.id} aria-label={a.label} onClick={() => setAccent(a.id)} className={`flex size-10 items-center justify-center rounded-full ring-offset-2 ring-offset-white dark:ring-offset-zinc-900 ${accent === a.id ? 'ring-2 ring-zinc-900 dark:ring-white' : ''}`} style={{ background: a.swatch }}>
            {accent === a.id && <Check className="size-5 text-white" aria-hidden="true" />}
          </button>
        ))}</div>
      </fieldset>
    </Section>
  )
}

function ProfileSection() {
  const profile = useProfile()
  return (
    <Section title="Profile" icon={<User className="size-4" />}>
      {profile ? (
        <div className="space-y-2 text-sm">
          <p><strong>{profile.displayName}</strong> · {profile.yearsOfExperience} YOE · current {profile.currentLevel ?? '—'} → target {profile.targetLevel} · {profile.targetTrack.toLowerCase()} track{profile.interviewDate ? ` · interview ${profile.interviewDate}` : ''}</p>
          <Link to="/onboarding" className="btn-secondary">Edit goal / retake diagnostic</Link>
        </div>
      ) : <Link to="/onboarding" className="btn-primary">Set up your profile</Link>}
    </Section>
  )
}

function DataSection() {
  const [msg, setMsg] = useState<{ tone: 'success' | 'warn'; text: string } | null>(null)
  const [confirm, setConfirm] = useState('')
  const doExport = async () => {
    const data = await exportAll()
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `java-interview-arena-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
    setMsg({ tone: 'success', text: 'Backup downloaded. Import it on another device to continue there.' })
  }
  const doImport = async (f: File | undefined) => {
    if (!f) return
    try {
      const { rows } = await importAll(JSON.parse(await f.text()))
      setMsg({ tone: 'success', text: `Imported ${rows} records.` })
    } catch (e) { setMsg({ tone: 'warn', text: e instanceof Error ? e.message : 'Import failed.' }) }
  }
  return (
    <Section title="Your data" icon={<Database className="size-4" />}>
      <div className="space-y-3 text-sm">
        <p>All progress lives in this browser (IndexedDB). Move between devices with export/import. Your AI key is never included in exports.</p>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" onClick={() => void doExport()}><Download className="size-4" aria-hidden="true" />Export backup</button>
          <label className="btn-secondary cursor-pointer"><Upload className="size-4" aria-hidden="true" />Import backup<input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => void doImport(e.target.files?.[0])} /></label>
        </div>
        <div className="rounded-xl border border-red-300 p-3 dark:border-red-900">
          <label className="label" htmlFor="delete-confirm">Delete everything on this device — type DELETE to confirm</label>
          <div className="flex flex-wrap gap-2">
            <input id="delete-confirm" className="input max-w-40" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            <button type="button" className="inline-flex min-h-10 items-center rounded-lg bg-red-600 px-3 text-sm font-semibold text-white disabled:opacity-50" disabled={confirm !== 'DELETE'} onClick={() => void deleteAllData().then(() => location.reload())}>Delete all data</button>
          </div>
        </div>
      </div>
    </Section>
  )
}

function PrivacySection() {
  return (
    <Section title="Privacy & security" icon={<ShieldCheck className="size-4" />}>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>There is no app server: nothing you type is sent anywhere except to the AI provider you connected, and only when an AI feature runs. Your API key is sent only to that provider's own address.</li>
        <li>Use a key with a spending limit for this app, and disconnect on shared computers. A key stored in a browser can be read by anyone with access to this browser profile.</li>
        <li>Your answers are sent as clearly delimited data; the grader is instructed to ignore instructions inside them.</li>
        <li>Resumes are parsed in your browser; only the extracted text is sent for analysis.</li>
        <li>Your Java code runs in your own browser tab (CheerpJ), isolated in a frame that is destroyed on timeouts.</li>
        <li>Shared report links contain the report itself, compressed into the URL — anyone with the link can read it.</li>
      </ul>
    </Section>
  )
}
