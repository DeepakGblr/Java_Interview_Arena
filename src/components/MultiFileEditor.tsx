import { useState } from 'react'
import { FilePlus2, X } from 'lucide-react'
import type { SourceFile } from '../exec/types'
import { CodeEditor } from './CodeEditor'

export function MultiFileEditor({ files, onChange, height = 420, allowAdd = true, readOnly = false }: {
  files: SourceFile[]; onChange: (f: SourceFile[]) => void; height?: number; allowAdd?: boolean; readOnly?: boolean
}) {
  const [active, setActive] = useState(0)
  const current = files[Math.min(active, files.length - 1)]
  const add = () => {
    const name = prompt('New file name (e.g. ParkingLot.java)')?.trim()
    if (!name || !/^[\w/.-]+\.(java|md|yml|properties|sql)$/.test(name) || files.some((f) => f.path === name)) return
    const cls = name.split('/').pop()!.replace(/\.java$/, '')
    onChange([...files, { path: name, content: name.endsWith('.java') ? `public class ${cls} {\n}\n` : '' }])
    setActive(files.length)
  }
  const remove = (i: number) => {
    if (files.length <= 1) return
    onChange(files.filter((_, j) => j !== i))
    setActive(Math.max(0, i - 1))
  }
  return (
    <div>
      <div role="tablist" aria-label="Files" className="flex items-center gap-1 overflow-x-auto border-b border-zinc-200 pb-1 dark:border-zinc-800">
        {files.map((f, i) => (
          <div key={f.path} className={`flex shrink-0 items-center rounded-t-md ${i === active ? 'bg-zinc-100 dark:bg-zinc-800' : ''}`}>
            <button type="button" role="tab" aria-selected={i === active} onClick={() => setActive(i)} className="min-h-9 px-3 font-mono text-xs">{f.path}</button>
            {allowAdd && !readOnly && files.length > 1 && (
              <button type="button" onClick={() => remove(i)} aria-label={`Remove ${f.path}`} className="mr-1 rounded p-1 text-zinc-400 hover:text-zinc-700"><X className="size-3" /></button>
            )}
          </div>
        ))}
        {allowAdd && !readOnly && <button type="button" onClick={add} className="btn-ghost min-h-9 shrink-0 px-2 text-xs"><FilePlus2 className="size-4" aria-hidden="true" />Add file</button>}
      </div>
      {current && (
        <div className="mt-2">
          <CodeEditor key={current.path} label={`Editor for ${current.path}`} value={current.content} height={height} readOnly={readOnly}
            language={current.path.endsWith('.java') ? 'java' : 'markdown'}
            onChange={(v) => onChange(files.map((f) => (f.path === current.path ? { ...f, content: v } : f)))} />
        </div>
      )}
    </div>
  )
}
