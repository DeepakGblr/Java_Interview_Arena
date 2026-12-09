import { lazy, Suspense, useState } from 'react'
import { useTheme } from '../app/theme'

/**
 * Monaco on desktop; a plain, accessible textarea on touch devices (Monaco is poor on phones), in tests,
 * or when the user prefers it. Both edit the same value.
 */
const Monaco = lazy(async () => {
  await import('./monacoSetup')
  const mod = await import('@monaco-editor/react')
  return { default: mod.default }
})

const prefersPlain = () => {
  try {
    if (localStorage.getItem('arena.plainEditor') === '1') return true
    if (localStorage.getItem('arena.plainEditor') === '0') return false
  } catch { /* ignore */ }
  return import.meta.env.MODE === 'test' || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches)
}

export function PlainEditor({ value, onChange, label, height, readOnly }: { value: string; onChange?: (v: string) => void; label: string; height: number; readOnly?: boolean }) {
  return (
    <textarea aria-label={label} value={value} readOnly={readOnly} spellCheck={false} autoCapitalize="off" autoCorrect="off"
      onChange={(e) => onChange?.(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Tab' && !e.shiftKey && !readOnly) {
          e.preventDefault()
          const t = e.currentTarget
          const s = t.selectionStart
          const next = t.value.slice(0, s) + '    ' + t.value.slice(t.selectionEnd)
          onChange?.(next)
          requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = s + 4 })
        }
      }}
      style={{ height }} className="w-full resize-y rounded-lg border border-zinc-300 bg-zinc-950 p-3 font-mono text-[13px] leading-relaxed text-zinc-100 dark:border-zinc-700" />
  )
}

export function CodeEditor({ value, onChange, label, language = 'java', height = 360, readOnly = false }: {
  value: string; onChange?: (v: string) => void; label: string; language?: string; height?: number; readOnly?: boolean
}) {
  const { resolved } = useTheme()
  const [plain] = useState(prefersPlain)
  if (plain) return <PlainEditor value={value} onChange={onChange} label={label} height={height} readOnly={readOnly} />
  return (
    <div className="overflow-hidden rounded-lg border border-zinc-300 dark:border-zinc-700" aria-label={label} role="group">
      <Suspense fallback={<PlainEditor value={value} onChange={onChange} label={label} height={height} readOnly={readOnly} />}>
        <Monaco height={height} language={language} value={value} theme={resolved === 'dark' ? 'vs-dark' : 'vs'}
          onChange={(v) => onChange?.(v ?? '')}
          options={{ readOnly, minimap: { enabled: false }, fontSize: 13, tabSize: 4, scrollBeyondLastLine: false, automaticLayout: true, wordWrap: 'on', ariaLabel: label }} />
      </Suspense>
    </div>
  )
}
