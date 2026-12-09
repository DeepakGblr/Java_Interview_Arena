import { useRef, useState } from 'react'
import { Mic, MicOff } from 'lucide-react'

interface SR { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> ; resultIndex: number }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null }

const getSR = (): (new () => SR) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

/** Voice mode (§10 stretch): browser speech-to-text appends what you say to the answer. */
export function SpeechButton({ onText }: { onText: (t: string) => void }) {
  const [on, setOn] = useState(false)
  const ref = useRef<SR | null>(null)
  const SRCtor = typeof window !== 'undefined' ? getSR() : null
  if (!SRCtor) return null
  const toggle = () => {
    if (on) { ref.current?.stop(); return }
    const r = new SRCtor()
    r.lang = 'en-US'; r.interimResults = false; r.continuous = true
    r.onresult = (e) => {
      let text = ''
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i]!.isFinal) text += e.results[i]![0]!.transcript
      if (text) onText(text.trim() + ' ')
    }
    r.onend = () => setOn(false)
    r.onerror = () => setOn(false)
    ref.current = r
    r.start()
    setOn(true)
  }
  return (
    <button type="button" onClick={toggle} aria-pressed={on} className={on ? 'btn-primary' : 'btn-secondary'} title="Answer by voice">
      {on ? <MicOff className="size-4" aria-hidden="true" /> : <Mic className="size-4" aria-hidden="true" />}
      <span>{on ? 'Stop' : 'Speak'}</span>
    </button>
  )
}
