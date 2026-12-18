import { useMemo, useState, type ReactNode } from 'react'
import {
  LayoutDashboard, CalendarDays, GraduationCap, ListChecks, NotebookPen, Target, BarChart3, Terminal,
  Bell, Settings as SettingsIcon, Menu, X, Wifi, WifiOff, CloudCheck, CloudAlert, RefreshCw, Link2, Link2Off,
} from 'lucide-react'
import { useStore } from '../lib/store'
import { useGoogle, connectGoogle } from '../lib/google'
import { useNow, navigate, useEvents } from '../lib/hooks'
import { buildAlerts } from '../lib/logic'
import { fmt, cap } from '../lib/dates'
import { Emblem } from './ui'
import type { ModuleKey } from '../lib/types'
import { useOnline } from './useOnline'

export const NAV: { path: string; label: string; icon: ReactNode; module?: ModuleKey }[] = [
  { path: '/', label: 'Centro de mando', icon: <LayoutDashboard size={18} /> },
  { path: '/calendario', label: 'Calendario', icon: <CalendarDays size={18} />, module: 'calendar' },
  { path: '/estudios', label: 'Estudios', icon: <GraduationCap size={18} />, module: 'studies' },
  { path: '/tareas', label: 'Tareas', icon: <ListChecks size={18} />, module: 'tasks' },
  { path: '/notas', label: 'Notas', icon: <NotebookPen size={18} />, module: 'notes' },
  { path: '/objetivos', label: 'Objetivos', icon: <Target size={18} />, module: 'goals' },
  { path: '/estadisticas', label: 'Productividad', icon: <BarChart3 size={18} />, module: 'stats' },
  { path: '/asistente', label: 'Asistente', icon: <Terminal size={18} />, module: 'assistant' },
  { path: '/avisos', label: 'Avisos', icon: <Bell size={18} />, module: 'notifications' },
  { path: '/configuracion', label: 'Configuración', icon: <SettingsIcon size={18} /> },
]

function greeting(h: number) {
  if (h < 6) return 'Buenas noches'
  if (h < 13) return 'Buenos días'
  if (h < 21) return 'Buenas tardes'
  return 'Buenas noches'
}

function useAlertCount() {
  const data = useStore()
  const events = useEvents()
  const now = useNow(60000)
  return useMemo(
    () => buildAlerts(data, events, now).filter((a) => !data.dismissedAlerts.includes(a.id)).length,
    [data, events, now],
  )
}

function StatusLights() {
  const online = useOnline()
  const g = useGoogle()
  const driveSync = useStore((s) => s.settings.google.driveSync)
  const gLabel = {
    unconfigured: 'Google sin configurar', disconnected: 'Google desconectado', connecting: 'Conectando…',
    connected: 'Google Calendar enlazado', expired: 'Sesión de Google caducada', error: 'Error de Google',
  }[g.status]
  const gColor = g.status === 'connected' ? 'text-ok' : g.status === 'expired' || g.status === 'error' ? 'text-accent' : 'text-steel-500'
  return (
    <div className="hidden md:flex items-center gap-3 text-[11px] uppercase tracking-widest">
      <span className={`flex items-center gap-1.5 ${online ? 'text-ok' : 'text-alert'}`} title={online ? 'En línea' : 'Sin conexión: los datos locales siguen disponibles'}>
        {online ? <Wifi size={14} /> : <WifiOff size={14} />}<span className="hidden xl:inline">{online ? 'Red' : 'Offline'}</span>
      </span>
      {g.status === 'expired' ? (
        <button className="flex items-center gap-1.5 text-accent hover:underline" onClick={() => void connectGoogle(false)} title="Renovar acceso a Google (requiere un clic)">
          <RefreshCw size={14} />Reconectar
        </button>
      ) : (
        <button className={`flex items-center gap-1.5 ${gColor}`} onClick={() => navigate('/configuracion')} title={g.error ?? gLabel}>
          {g.status === 'connected' ? <Link2 size={14} /> : <Link2Off size={14} />}
          <span className="hidden xl:inline">{g.status === 'connected' ? 'Calendar' : 'Sin Calendar'}</span>
        </button>
      )}
      {g.status === 'connected' && driveSync && (
        <span className={`flex items-center gap-1.5 ${g.sync === 'error' ? 'text-alert' : 'text-accent2'}`} title={g.syncMessage ?? 'Sincronización con Google Drive'}>
          {g.sync === 'syncing' ? <RefreshCw size={14} className="animate-spin" /> : g.sync === 'error' ? <CloudAlert size={14} /> : <CloudCheck size={14} />}
          <span className="hidden xl:inline">Sync</span>
        </span>
      )}
    </div>
  )
}

function Header({ onMenu }: { onMenu: () => void }) {
  const now = useNow(1000)
  const { userName, assistantName } = useStore((s) => s.settings)
  const alerts = useAlertCount()
  return (
    <header className="flex items-center gap-3 md:gap-5 px-3 md:px-6 h-16 border-b border-white/5 bg-black/40 backdrop-blur-md relative z-10">
      <button className="lg:hidden btn btn-ghost btn-sm" onClick={onMenu} aria-label="Abrir menú"><Menu size={20} /></button>
      <a href="#/" className="flex items-center gap-3 shrink-0">
        <Emblem size={34} />
        <div className="leading-none">
          <div className="font-display text-lg tracking-[.3em] text-accent glow-text">{assistantName.toUpperCase()}</div>
          <div className="text-[10px] tracking-[.25em] text-steel-400 uppercase hidden sm:block">Sistema de control personal</div>
        </div>
      </a>
      <div className="hidden lg:flex items-center gap-2 pl-4 border-l border-white/10 text-steel-300 text-sm">
        <span className="w-2 h-2 rounded-full bg-ok pulse-dot" />
        <span className="tracking-wide">{greeting(now.getHours())}{userName ? `, ${userName}` : ''}. Todos los sistemas operativos.</span>
      </div>
      <div className="flex-1" />
      <StatusLights />
      <div className="text-right leading-none">
        <div className="font-display text-xl md:text-2xl text-steel-200 tabular-nums">
          {fmt(now, 'HH:mm')}<span className="text-accent blink">:</span><span className="text-steel-400 text-base">{fmt(now, 'ss')}</span>
        </div>
        <div className="text-[10px] md:text-[11px] tracking-[.18em] uppercase text-steel-400 mt-1">{cap(fmt(now, "EEEE d 'de' MMMM"))}</div>
      </div>
      <a href="#/avisos" className="relative btn btn-ghost btn-sm" aria-label={`Avisos: ${alerts}`}>
        <Bell size={18} />
        {alerts > 0 && <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-alert text-[10px] font-bold text-white grid place-items-center">{alerts}</span>}
      </a>
      <a href="#/configuracion" className="btn btn-ghost btn-sm hidden sm:inline-flex" aria-label="Configuración"><SettingsIcon size={18} /></a>
    </header>
  )
}

function Sidebar({ route, open, onClose }: { route: string; open: boolean; onClose: () => void }) {
  const modules = useStore((s) => s.settings.modules)
  const items = NAV.filter((n) => !n.module || modules[n.module])
  return (
    <>
      {open && <div className="fixed inset-0 bg-black/60 z-30 lg:hidden" onClick={onClose} />}
      <nav
        className={`fixed lg:static z-40 inset-y-0 left-0 w-64 lg:w-56 xl:w-60 shrink-0 bg-cave-900/95 lg:bg-black/30 border-r border-white/5 flex flex-col transition-transform lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}
        aria-label="Navegación principal"
      >
        <div className="flex items-center justify-between px-4 h-16 lg:hidden border-b border-white/5">
          <span className="font-display tracking-[.3em] text-accent">MENÚ</span>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Cerrar menú"><X size={18} /></button>
        </div>
        <div className="px-4 pt-5 pb-2 text-[10px] tracking-[.3em] text-steel-500 uppercase">Módulos</div>
        <ul className="flex-1 overflow-y-auto scroll-thin px-2 space-y-0.5">
          {items.map((n) => {
            const active = n.path === '/' ? route === '/' : route.startsWith(n.path)
            return (
              <li key={n.path}>
                <a
                  href={`#${n.path}`}
                  onClick={onClose}
                  className={`group relative flex items-center gap-3 px-3 py-2.5 rounded text-[15px] font-semibold tracking-wide transition-all ${active ? 'text-accent bg-accent/8' : 'text-steel-300 hover:text-steel-200 hover:bg-white/3'}`}
                >
                  <span className={`absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded transition-all ${active ? 'bg-accent shadow-[0_0_10px_var(--accent)]' : 'bg-transparent'}`} />
                  <span className={active ? 'text-accent' : 'text-steel-400 group-hover:text-accent2'}>{n.icon}</span>
                  {n.label}
                </a>
              </li>
            )
          })}
        </ul>
        <div className="m-3 p-3 rounded border border-white/5 bg-black/40 text-[11px] text-steel-400 font-mono leading-relaxed">
          <div className="flex justify-between"><span>NÚCLEO</span><span className="text-ok">ONLINE</span></div>
          <div className="flex justify-between"><span>MOTOR</span><span className="text-accent2">REGLAS v1</span></div>
          <div className="flex justify-between"><span>DATOS</span><span className="text-steel-300">LOCAL</span></div>
          <div className="mt-2 h-0.5 bg-white/5 overflow-hidden rounded"><div className="h-full w-1/3 bg-accent2/70 scan-bar" /></div>
        </div>
      </nav>
    </>
  )
}

export function Layout({ route, children }: { route: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="cave-bg scanlines h-full flex flex-col">
      <Header onMenu={() => setOpen(true)} />
      <div className="flex-1 flex min-h-0">
        <Sidebar route={route} open={open} onClose={() => setOpen(false)} />
        <main className="flex-1 min-w-0 overflow-y-auto scroll-thin p-3 md:p-5 xl:p-6">{children}</main>
      </div>
    </div>
  )
}
