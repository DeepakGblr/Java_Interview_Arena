import type { McqPayload, OutputPayload } from '../../domain/types'
import { CodeBlock } from '../../components/Markdown'

export function McqOptions({ payload, selected, onChange, disabled, reveal, name }: {
  payload: McqPayload; selected: number[]; onChange: (s: number[]) => void; disabled?: boolean; reveal?: boolean; name: string
}) {
  const multi = payload.correct.length > 1
  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="sr-only">{multi ? 'Select all that apply' : 'Choose one answer'}</legend>
      {payload.code && <CodeBlock code={payload.code} />}
      {payload.options.map((o, i) => {
        const isSel = selected.includes(i)
        const state = reveal ? (payload.correct.includes(i) ? 'border-emerald-500 bg-emerald-500/5' : isSel ? 'border-red-500 bg-red-500/5' : 'border-zinc-200 dark:border-zinc-800') : isSel ? 'border-accent-500 bg-accent-500/5' : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700'
        return (
          <label key={i} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm ${state}`}>
            <input type={multi ? 'checkbox' : 'radio'} name={name} checked={isSel} className="mt-0.5 accent-[var(--color-accent-600)]"
              onChange={() => onChange(multi ? (isSel ? selected.filter((x) => x !== i) : [...selected, i]) : [i])} />
            <span className="min-w-0 break-words">{o}</span>
          </label>
        )
      })}
    </fieldset>
  )
}

export function OutputInput({ payload, value, onChange, disabled }: { payload: OutputPayload; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <div className="space-y-2">
      <CodeBlock code={payload.code} />
      <label className="label" htmlFor="output-answer">Your predicted output (exact)</label>
      <textarea id="output-answer" className="input min-h-28 font-mono" value={value} disabled={disabled} spellCheck={false} onChange={(e) => onChange(e.target.value)} placeholder="Type each printed line…" />
    </div>
  )
}
