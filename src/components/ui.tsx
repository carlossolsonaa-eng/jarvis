import { useEffect, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import type { Priority } from '../lib/types'

export function Panel({ title, icon, actions, children, className = '', blue, bodyClass = '' }: {
  title?: ReactNode; icon?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; blue?: boolean; bodyClass?: string
}) {
  return (
    <section className={`panel ${blue ? 'panel-blue' : ''} fade-up flex flex-col min-h-0 ${className}`}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-2 px-4 pt-3 pb-2 border-b border-white/5">
          <h2 className="panel-title flex items-center gap-2">
            {icon && <span className={blue ? 'text-accent2' : 'text-accent'}>{icon}</span>}
            {title}
          </h2>
          {actions && <div className="flex items-center gap-1">{actions}</div>}
        </header>
      )}
      <div className={`p-4 min-h-0 ${bodyClass}`}>{children}</div>
    </section>
  )
}

export function Ring({ value, size = 120, stroke = 8, color = 'var(--accent)', label, sub }: {
  value: number; size?: number; stroke?: number; color?: string; label?: ReactNode; sub?: ReactNode
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(100, value))
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(148,161,174,.12)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r + stroke / 2 + 3} fill="none" stroke="rgba(148,161,174,.12)" strokeWidth={1} strokeDasharray="2 6" />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="butt"
          strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)}
          style={{ transition: 'stroke-dashoffset .8s ease', filter: `drop-shadow(0 0 6px ${color})` }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="font-display text-xl text-steel-200">{label ?? `${Math.round(v)}%`}</div>
          {sub && <div className="text-[11px] uppercase tracking-widest text-steel-400">{sub}</div>}
        </div>
      </div>
    </div>
  )
}

export function Bars({ data, height = 120, color = 'var(--accent)', format = (v: number) => String(v) }: {
  data: { label: string; value: number; highlight?: boolean }[]; height?: number; color?: string; format?: (v: number) => string
}) {
  const max = Math.max(1, ...data.map((d) => d.value))
  return (
    <div className="flex items-end gap-2" style={{ height }} role="img" aria-label={data.map((d) => `${d.label}: ${format(d.value)}`).join(', ')}>
      {data.map((d, i) => (
        <div key={i} className="flex-1 flex flex-col items-center gap-1 min-w-0 h-full justify-end group">
          <span className="text-[11px] font-mono text-steel-300 opacity-0 group-hover:opacity-100 transition-opacity">{format(d.value)}</span>
          <div
            className="w-full rounded-t-sm transition-all duration-700"
            style={{
              height: `${Math.max(2, (d.value / max) * (height - 34))}px`,
              background: d.highlight ? color : `color-mix(in srgb, ${color} 45%, transparent)`,
              boxShadow: d.highlight ? `0 0 12px ${color}` : undefined,
            }}
          />
          <span className={`text-[11px] uppercase tracking-wider truncate ${d.highlight ? 'text-steel-200' : 'text-steel-400'}`}>{d.label}</span>
        </div>
      ))}
    </div>
  )
}

export function Meter({ value, color = 'var(--accent)', className = '' }: { value: number; color?: string; className?: string }) {
  return (
    <div className={`h-1.5 bg-white/6 rounded-full overflow-hidden ${className}`}>
      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: color, boxShadow: `0 0 8px ${color}` }} />
    </div>
  )
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return
    const on = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-40 grid place-items-center p-3 bg-black/70 backdrop-blur-sm" onMouseDown={onClose}>
      <div className={`panel w-full ${wide ? 'max-w-2xl' : 'max-w-lg'} max-h-[92vh] flex flex-col fade-up`} onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-modal aria-label={title}>
        <header className="flex items-center justify-between px-5 py-3 border-b border-white/5">
          <h3 className="panel-title text-accent">{title}</h3>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Cerrar"><X size={16} /></button>
        </header>
        <div className="p-5 overflow-y-auto scroll-thin">{children}</div>
      </div>
    </div>
  )
}

export function Empty({ icon, text, children }: { icon?: ReactNode; text: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-6 text-center text-steel-400">
      {icon && <div className="opacity-50">{icon}</div>}
      <p className="text-sm">{text}</p>
      {children}
    </div>
  )
}

export const PRIORITY_COLOR: Record<Priority, string> = { alta: '#ff4d5e', media: 'var(--accent)', baja: '#64717f' }

export function PriorityChip({ p }: { p: Priority }) {
  return <span className="chip" style={{ color: PRIORITY_COLOR[p] }}>{p}</span>
}

export function ConfirmButton({ onConfirm, children, className = 'btn btn-ghost btn-sm btn-danger', label = '¿Seguro?' }: {
  onConfirm: () => void; children: ReactNode; className?: string; label?: string
}) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const id = window.setTimeout(() => setArmed(false), 3000)
    return () => window.clearTimeout(id)
  }, [armed])
  return (
    <button className={className} onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))} title={armed ? 'Pulsa otra vez para confirmar' : undefined}>
      {armed ? <span className="text-alert text-xs font-semibold">{label}</span> : children}
    </button>
  )
}

/** Emblema original de JARVIS: alas angulares sobre un anillo táctico. */
export function Emblem({ size = 36, spin = true }: { size?: number; spin?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden>
      <circle cx="256" cy="256" r="220" fill="none" stroke="var(--accent2)" strokeOpacity=".5" strokeWidth="10" />
      <g className={spin ? 'sweep' : ''}>
        <circle cx="256" cy="256" r="190" fill="none" stroke="var(--accent)" strokeOpacity=".8" strokeWidth="8" strokeDasharray="40 26" />
      </g>
      <path d="M96 236 L196 200 L226 240 L256 186 L286 240 L316 200 L416 236 L360 276 L320 266 L256 330 L192 266 L152 276 Z" fill="var(--accent)" />
      <path d="M256 214 L240 246 L256 300 L272 246 Z" fill="#050607" />
    </svg>
  )
}

export function Stat({ label, value, tone = 'accent', icon }: { label: string; value: ReactNode; tone?: 'accent' | 'accent2' | 'alert' | 'ok'; icon?: ReactNode }) {
  const color = { accent: 'text-accent', accent2: 'text-accent2', alert: 'text-alert', ok: 'text-ok' }[tone]
  return (
    <div className="flex items-center gap-3 rounded border border-white/5 bg-black/30 px-3 py-2">
      {icon && <span className={`${color} opacity-80`}>{icon}</span>}
      <div className="min-w-0">
        <div className={`font-display text-xl ${color}`}>{value}</div>
        <div className="text-[11px] uppercase tracking-widest text-steel-400 truncate">{label}</div>
      </div>
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
      <div>
        <h1 className="font-display text-2xl md:text-3xl tracking-[.12em] text-steel-200 uppercase">{title}</h1>
        {subtitle && <p className="text-steel-400 text-sm mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Tabs<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[] }) {
  return (
    <div className="inline-flex rounded border border-white/10 bg-black/40 p-0.5 flex-wrap">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`px-3 py-1 text-[13px] font-semibold tracking-wide rounded-sm transition-colors ${value === o.value ? 'bg-accent text-black' : 'text-steel-300 hover:text-accent'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
