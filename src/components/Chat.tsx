import { useEffect, useRef, useState } from 'react'
import { CornerDownLeft, Terminal } from 'lucide-react'
import { useStore, uid, nowIso } from '../lib/store'
import { rulesBrain } from '../lib/assistant/rules'
import { fmt } from '../lib/dates'
import type { ChatMessage } from '../lib/types'

const TONE: Record<string, string> = {
  gold: 'border-accent/60', blue: 'border-accent2/60', red: 'border-alert/70', green: 'border-ok/60', dim: 'border-steel-500/60',
}

const SUGGESTIONS = [
  '¿Qué tengo que hacer hoy?',
  '¿Qué eventos tengo esta semana?',
  'Organiza mi semana',
  '¿Qué debería estudiar hoy?',
  '¿Qué tareas tengo atrasadas?',
  'Resume mis compromisos de mañana',
]

function Message({ m, onCommand, assistantName }: { m: ChatMessage; onCommand: (c: string) => void; assistantName: string }) {
  if (m.role === 'user') {
    return (
      <div className="flex justify-end fade-up">
        <div className="max-w-[85%] rounded border border-accent2/25 bg-accent2/8 px-3 py-2 text-steel-200">
          <div className="text-[10px] tracking-[.2em] text-accent2/80 uppercase mb-0.5 text-right">Tú · {fmt(new Date(m.at), 'HH:mm')}</div>
          {m.text}
        </div>
      </div>
    )
  }
  return (
    <div className="fade-up">
      <div className="max-w-[95%] rounded border border-accent/20 bg-black/40 px-3 py-2">
        <div className="text-[10px] tracking-[.2em] text-accent uppercase mb-1 font-display">{assistantName} · {fmt(new Date(m.at), 'HH:mm')}</div>
        <p className="text-steel-200 leading-snug whitespace-pre-line">{m.text}</p>
        {m.sections?.map((s, i) => (
          <div key={i} className="mt-2.5">
            <div className="text-[11px] tracking-[.18em] uppercase text-steel-400 mb-1">{s.title}</div>
            {s.items.length === 0 ? (
              <div className="text-sm text-steel-500 pl-2">{s.empty ?? '—'}</div>
            ) : (
              <ul className="space-y-1">
                {s.items.map((it, j) => (
                  <li key={j} className={`border-l-2 pl-2 ${TONE[it.tone ?? 'dim']}`}>
                    <div className="text-[14px] text-steel-200 leading-tight">{it.label}</div>
                    {it.meta && <div className="text-[12px] text-steel-400 leading-tight">{it.meta}</div>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
        {m.actions && m.actions.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-3">
            {m.actions.map((a, i) => (
              <button key={i} className="btn btn-sm" onClick={() => onCommand(a.command)}>{a.label}</button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export function Chat({ compact = false }: { compact?: boolean }) {
  const conversations = useStore((s) => s.conversations)
  const activeId = useStore((s) => s.activeConversationId)
  const assistantName = useStore((s) => s.settings.assistantName)
  const pushMessage = useStore((s) => s.pushMessage)
  const conv = conversations.find((c) => c.id === activeId)
  const messages = conv?.messages ?? []
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [histIdx, setHistIdx] = useState(-1)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [messages.length, busy])

  async function send(text: string) {
    const t = text.trim()
    if (!t || busy) return
    setInput('')
    setHistIdx(-1)
    pushMessage({ id: uid(), role: 'user', text: t, at: nowIso() })
    setBusy(true)
    try {
      const started = performance.now()
      const reply = await rulesBrain.handle(t, { snapshot: () => ({}) })
      // pausa mínima para que el indicador de proceso sea perceptible
      const left = 350 - (performance.now() - started)
      if (left > 0) await new Promise((r) => setTimeout(r, left))
      pushMessage({ id: uid(), role: 'jarvis', at: nowIso(), text: reply?.text ?? 'Sin respuesta.', sections: reply?.sections, actions: reply?.actions })
    } catch (e) {
      pushMessage({ id: uid(), role: 'jarvis', at: nowIso(), text: `Se produjo un error al procesar la instrucción: ${(e as Error).message}` })
    } finally {
      setBusy(false)
      inputRef.current?.focus()
    }
  }

  const userHistory = messages.filter((m) => m.role === 'user').map((m) => m.text).reverse()

  return (
    <div className="flex flex-col h-full min-h-0">
      <div ref={listRef} className={`flex-1 min-h-0 overflow-y-auto scroll-thin space-y-3 pr-1 ${compact ? 'max-h-[340px]' : ''}`} aria-live="polite">
        {messages.length === 0 && (
          <div className="text-steel-400 text-sm">
            <p className="mb-3">
              <span className="text-accent font-display tracking-widest">{assistantName}</span> en línea. Escribe una instrucción; consulto y modifico tus datos reales. Escribe «ayuda» para ver lo que entiendo.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTIONS.slice(0, compact ? 4 : 6).map((s) => (
                <button key={s} className="btn btn-sm" onClick={() => void send(s)}>{s}</button>
              ))}
            </div>
          </div>
        )}
        {(compact ? messages.slice(-6) : messages).map((m) => (
          <Message key={m.id} m={m} onCommand={(c) => void send(c)} assistantName={assistantName} />
        ))}
        {busy && (
          <div className="flex items-center gap-3 text-accent2 text-sm fade-up" role="status">
            <div className="relative w-24 h-1 bg-accent2/15 overflow-hidden rounded"><div className="absolute inset-y-0 w-1/3 bg-accent2 scan-bar" /></div>
            <span className="font-mono text-xs tracking-widest">PROCESANDO…</span>
          </div>
        )}
      </div>
      <form
        className="mt-3 flex items-center gap-2 rounded border border-white/10 bg-black/60 pl-3 pr-1 py-1 focus-within:border-accent2/60 transition-colors"
        onSubmit={(e) => { e.preventDefault(); void send(input) }}
      >
        <Terminal size={16} className="text-accent shrink-0" />
        <span className="font-mono text-accent text-sm">&gt;</span>
        <input
          ref={inputRef}
          className="flex-1 bg-transparent outline-none py-2 text-steel-200 placeholder:text-steel-500 font-mono text-sm"
          placeholder="Escribe una instrucción… (ej. «Añade estudiar estadística mañana a las 10»)"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' && userHistory.length) {
              e.preventDefault()
              const i = Math.min(userHistory.length - 1, histIdx + 1)
              setHistIdx(i); setInput(userHistory[i])
            } else if (e.key === 'ArrowDown' && histIdx >= 0) {
              e.preventDefault()
              const i = histIdx - 1
              setHistIdx(i); setInput(i >= 0 ? userHistory[i] : '')
            }
          }}
          aria-label="Instrucción para el asistente"
          disabled={busy}
          maxLength={500}
        />
        <button className="btn btn-primary btn-sm" disabled={busy || !input.trim()} aria-label="Enviar"><CornerDownLeft size={15} /></button>
      </form>
    </div>
  )
}
