import { useMemo, useState } from 'react'
import { addHours, format } from 'date-fns'
import { Bell, BellOff, CalendarClock, AlarmClock, GraduationCap, AlertTriangle, Plus, Trash2, Check, X } from 'lucide-react'
import { useStore, uid } from '../lib/store'
import { useEvents, useNow } from '../lib/hooks'
import { buildAlerts, type Alert } from '../lib/logic'
import { fmt, cap } from '../lib/dates'
import { requestNotificationPermission, notificationsSupported } from '../lib/notify'
import { Panel, PageHeader, Empty, ConfirmButton } from '../components/ui'

const ICON: Record<Alert['kind'], React.ReactNode> = {
  evento: <CalendarClock size={16} />, atrasada: <AlarmClock size={16} />, recordatorio: <Bell size={16} />,
  examen: <GraduationCap size={16} />, objetivo: <Check size={16} />, aviso: <AlertTriangle size={16} />,
}
const SEV = { critical: 'border-alert/70 text-alert', warn: 'border-accent/70 text-accent', info: 'border-accent2/60 text-accent2' }

export function Alerts() {
  const data = useStore()
  const events = useEvents()
  const now = useNow(30000)
  const [title, setTitle] = useState('')
  const [at, setAt] = useState(format(addHours(new Date(), 1), "yyyy-MM-dd'T'HH:00"))
  const [showDismissed, setShowDismissed] = useState(false)
  const [perm, setPerm] = useState(notificationsSupported() ? Notification.permission : 'unsupported')
  const alerts = useMemo(() => buildAlerts(data, events, now), [data, events, now])
  const visible = alerts.filter((a) => showDismissed || !data.dismissedAlerts.includes(a.id))
  const reminders = [...data.reminders].sort((a, b) => Number(a.done) - Number(b.done) || a.at.localeCompare(b.at))

  function addReminder(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim() || !at) return
    data.add('reminders', { id: uid(), title: title.trim(), at: new Date(at).toISOString(), done: false })
    setTitle('')
  }

  async function enableBrowser() {
    const r = await requestNotificationPermission()
    setPerm(r as NotificationPermission)
    if (r === 'granted') data.setSettings({ notifications: { ...data.settings.notifications, browser: true } })
  }

  return (
    <div>
      <PageHeader title="Centro de avisos" subtitle="Próximos eventos, tareas atrasadas, recordatorios y avisos importantes" actions={
        data.settings.notifications.browser && perm === 'granted'
          ? <span className="chip text-ok"><Bell size={11} /> Notificaciones activas</span>
          : <button className="btn" onClick={() => void enableBrowser()} disabled={perm === 'unsupported' || perm === 'denied'}><Bell size={15} /> {perm === 'denied' ? 'Notificaciones bloqueadas en el navegador' : 'Activar notificaciones'}</button>
      } />
      <div className="grid gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-7" title={`Avisos activos (${visible.length})`} icon={<AlertTriangle size={14} />} actions={
          <button className="btn btn-ghost btn-sm" onClick={() => setShowDismissed(!showDismissed)}>{showDismissed ? 'Ocultar descartados' : 'Mostrar descartados'}</button>
        }>
          {visible.length ? (
            <ul className="space-y-2">
              {visible.map((a) => {
                const dismissed = data.dismissedAlerts.includes(a.id)
                return (
                  <li key={a.id} className={`flex items-center gap-3 rounded border-l-2 bg-black/30 px-3 py-2 ${SEV[a.severity]} ${dismissed ? 'opacity-40' : ''}`}>
                    <span>{ICON[a.kind]}</span>
                    <a href={`#${a.link}`} className="flex-1 min-w-0">
                      <div className="text-steel-200 truncate">{a.title}</div>
                      <div className="text-[12px] text-steel-400">{cap(a.kind)} · {a.detail}</div>
                    </a>
                    {!dismissed && <button className="btn btn-ghost btn-sm" onClick={() => data.dismissAlert(a.id)} aria-label="Descartar aviso"><X size={14} /></button>}
                  </li>
                )
              })}
            </ul>
          ) : <Empty icon={<BellOff size={30} />} text="Sin avisos. Todo en orden." />}
        </Panel>
        <Panel className="xl:col-span-5" title="Recordatorios" icon={<Bell size={14} />} blue>
          <form onSubmit={addReminder} className="space-y-2 mb-4">
            <input className="input" placeholder="¿Qué te recuerdo?" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Texto del recordatorio" />
            <div className="flex gap-2">
              <input type="datetime-local" className="input" value={at} onChange={(e) => setAt(e.target.value)} aria-label="Fecha y hora" />
              <button className="btn btn-primary"><Plus size={15} /></button>
            </div>
          </form>
          {reminders.length ? (
            <ul className="divide-y divide-white/5">
              {reminders.map((r) => {
                const due = !r.done && new Date(r.at) <= now
                return (
                  <li key={r.id} className={`py-2 flex items-center gap-3 ${r.done ? 'opacity-45' : ''}`}>
                    <input type="checkbox" className="check" checked={r.done} onChange={() => data.update('reminders', r.id, { done: !r.done })} aria-label="Completar" />
                    <div className="flex-1 min-w-0">
                      <div className={`truncate ${r.done ? 'line-through' : 'text-steel-200'}`}>{r.title}</div>
                      <div className={`text-[12px] ${due ? 'text-alert' : 'text-steel-400'}`}>{cap(fmt(new Date(r.at), "EEE d MMM yyyy, HH:mm"))}</div>
                    </div>
                    <ConfirmButton onConfirm={() => data.remove('reminders', r.id)}><Trash2 size={14} /></ConfirmButton>
                  </li>
                )
              })}
            </ul>
          ) : <Empty text="Sin recordatorios." />}
          <p className="text-[11px] text-steel-500 mt-3">Las notificaciones del navegador solo se muestran mientras JARVIS está abierto (no se instala ningún proceso en segundo plano).</p>
        </Panel>
      </div>
    </div>
  )
}
