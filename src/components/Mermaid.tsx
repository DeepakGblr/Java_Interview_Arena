import { useEffect, useId, useState } from 'react'

/** Live Mermaid preview for system-design diagrams. Loaded lazily; securityLevel 'strict' (no HTML/scripts). */
export function MermaidPreview({ code, dark }: { code: string; dark: boolean }) {
  const id = useId().replace(/:/g, '')
  const [svg, setSvg] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    let cancelled = false
    const t = setTimeout(async () => {
      if (!code.trim()) { setSvg(''); setError(''); return }
      try {
        const mermaid = (await import('mermaid')).default
        mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: dark ? 'dark' : 'default' })
        const { svg: out } = await mermaid.render(`m${id}${Date.now()}`, code)
        if (!cancelled) { setSvg(out); setError('') }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message.split('\n')[0]! : 'Invalid diagram')
      }
    }, 400)
    return () => { cancelled = true; clearTimeout(t) }
  }, [code, dark, id])
  if (error) return <p role="status" className="text-xs text-red-600 dark:text-red-400">Diagram error: {error}</p>
  if (!svg) return <p className="text-xs muted">Diagram preview appears here.</p>
  // mermaid's strict mode sanitises the SVG it generates
  return <div className="overflow-x-auto [&_svg]:max-w-full" dangerouslySetInnerHTML={{ __html: svg }} />
}
