import { useEffect, useMemo, useState } from 'react'
import {
  addDays, addMonths, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, startOfMonth, startOfWeek, differenceInMinutes, addHours,
} from 'date-fns'
import { ChevronLeft, ChevronRight, Plus, RefreshCw, Star, Trash2, ExternalLink, MapPin, CalendarDays } from 'lucide-react'
import { useStore } from '../lib/store'
import { useEvents } from '../lib/hooks'
import { useGoogle, ensureRange, refreshEvents, createEvent, deleteGoogleEvent, connectGoogle } from '../lib/google'
import { eventsOn, freeSlots, busyMinutes, tasksForDay } from '../lib/logic'
import { fmt, cap, ymd, durationLabel, timeRange, todayKey } from '../lib/dates'
import type { CalEvent } from '../lib/types'
import { Panel, Modal, Empty, PageHeader, ConfirmButton, PriorityChip, Tabs } from '../components/ui'

function EventForm({ day, onClose }: { day: Date; onClose: () => void }) {
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(ymd(day))
  const [start, setStart] = useState('10:00')
  const [end, setEnd] = useState('11:00')
  const [allDay, setAllDay] = useState(false)
  const [description, setDescription] = useState('')
  const [location, setLocation] = useState('')
  const [important, setImportant] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const status = useGoogle((s) => s.status)
  const { settings, setSettings } = useStore()

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    const s = allDay ? new Date(`${date}T00:00`) : new Date(`${date}T${start}`)
    let en = allDay ? addDays(s, 1) : new Date(`${date}T${end}`)
    if (en <= s) en = addHours(s, 1)
    setBusy(true); setError('')
    try {
      const r = await createEvent({ title: title.trim(), start: s, end: en, allDay, description: description || undefined, location: location || undefined })
      if (important) setSettings({ importantEventIds: [...settings.importantEventIds, r.id] })
      onClose()
    } catch (err) {
      setError((err as Error).message)
    } finally { setBusy(false) }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <p className={`text-sm ${status === 'connected' ? 'text-ok' : 'text-accent'}`}>
        {status === 'connected' ? 'Se creará en tu Google Calendar principal.' : 'Google no está conectado: el evento se guardará solo en JARVIS.'}
      </p>
      <div><label className="label" htmlFor="e-t">Título</label><input id="e-t" className="input" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} required /></div>
      <div className="grid grid-cols-3 gap-3">
        <div className="col-span-3 sm:col-span-1"><label className="label" htmlFor="e-d">Fecha</label><input id="e-d" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} required /></div>
        <div><label className="label" htmlFor="e-s">Inicio</label><input id="e-s" type="time" className="input" value={start} disabled={allDay} onChange={(e) => setStart(e.target.value)} /></div>
        <div><label className="label" htmlFor="e-e">Fin</label><input id="e-e" type="time" className="input" value={end} disabled={allDay} onChange={(e) => setEnd(e.target.value)} /></div>
      </div>
      <div className="flex gap-5">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="check" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} /> Todo el día</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="check" checked={important} onChange={(e) => setImportant(e.target.checked)} /> Importante</label>
      </div>
      <div><label className="label" htmlFor="e-l">Ubicación</label><input id="e-l" className="input" value={location} onChange={(e) => setLocation(e.target.value)} /></div>
      <div><label className="label" htmlFor="e-desc">Descripción</label><textarea id="e-desc" className="input min-h-16" value={description} onChange={(e) => setDescription(e.target.value)} /></div>
      {error && <p className="text-alert text-sm">{error}</p>}
      <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn btn-primary" disabled={busy}>{busy ? 'Guardando…' : 'Crear evento'}</button></div>
    </form>
  )
}

function EventCard({ e }: { e: CalEvent }) {
  const { settings, setSettings, remove } = useStore()
  const important = settings.importantEventIds.includes(e.id)
  const toggleImportant = () => setSettings({
    importantEventIds: important ? settings.importantEventIds.filter((x) => x !== e.id) : [...settings.importantEventIds, e.id],
  })
  const [err, setErr] = useState('')
  return (
    <li className={`rounded border-l-2 bg-black/30 px-3 py-2 ${important ? 'border-accent' : 'border-accent2/60'}`} style={e.color && !important ? { borderColor: e.color } : undefined}>
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <div className="font-mono text-[12px] text-accent2">{timeRange(e.start, e.end, e.allDay)}{!e.allDay && ` · ${durationLabel(differenceInMinutes(e.end, e.start))}`}</div>
          <div className="text-steel-200 font-semibold">{e.title}</div>
          {e.location && <div className="text-[12px] text-steel-400 flex items-center gap-1"><MapPin size={11} />{e.location}</div>}
          {e.description && <p className="text-[12px] text-steel-400 line-clamp-3 whitespace-pre-line mt-0.5">{e.description}</p>}
          <div className="text-[10px] uppercase tracking-widest text-steel-500 mt-1">{e.source === 'google' ? 'Google Calendar' : 'JARVIS (local)'}</div>
          {err && <div className="text-alert text-xs">{err}</div>}
        </div>
        <div className="flex flex-col gap-1">
          <button className="btn btn-ghost btn-sm" onClick={toggleImportant} aria-label={important ? 'Quitar de importantes' : 'Marcar como importante'} title="Importante">
            <Star size={15} className={important ? 'text-accent fill-accent' : ''} />
          </button>
          {e.htmlLink && <a className="btn btn-ghost btn-sm" href={e.htmlLink} target="_blank" rel="noreferrer" aria-label="Abrir en Google Calendar"><ExternalLink size={15} /></a>}
          <ConfirmButton onConfirm={() => {
            if (e.source === 'local') remove('localEvents', e.id)
            else deleteGoogleEvent(e).catch((x) => setErr((x as Error).message))
          }}><Trash2 size={15} /></ConfirmButton>
        </div>
      </div>
    </li>
  )
}

export function Calendar() {
  const events = useEvents()
  const g = useGoogle()
  const { tasks, settings } = useStore()
  const [cursor, setCursor] = useState(new Date())
  const [selected, setSelected] = useState(new Date())
  const [view, setView] = useState<'mes' | 'semana'>('mes')
  const [creating, setCreating] = useState(false)

  const gridStart = view === 'mes' ? startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 }) : startOfWeek(cursor, { weekStartsOn: 1 })
  const gridEnd = view === 'mes' ? endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 }) : endOfWeek(cursor, { weekStartsOn: 1 })
  const days = useMemo(() => {
    const out: Date[] = []
    for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) out.push(d)
    return out
  }, [gridStart.getTime(), gridEnd.getTime()]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { void ensureRange(gridStart, addDays(gridEnd, 1)) }, [gridStart.getTime(), gridEnd.getTime(), g.status]) // eslint-disable-line react-hooks/exhaustive-deps

  const dayEvents = eventsOn(events, selected)
  const dayTasks = ymd(selected) < todayKey() ? tasks.filter((t) => !t.done && t.dueDate === ymd(selected)) : tasksForDay(tasks, ymd(selected))
  const slots = freeSlots(events, selected, settings, 30)
  const busy = busyMinutes(events, selected)
  const upcoming7 = useMemo(() => {
    const now = new Date()
    return events.filter((e) => e.start >= now && e.start <= addDays(now, 7)).slice(0, 30)
  }, [events])

  const move = (n: number) => setCursor((c) => (view === 'mes' ? addMonths(c, n) : addDays(c, 7 * n)))

  return (
    <div>
      <PageHeader
        title="Calendario"
        subtitle={g.status === 'connected' ? `Google Calendar enlazado${g.lastFetch ? ` · actualizado ${format(new Date(g.lastFetch), 'HH:mm')}` : ''}` : 'Google Calendar no conectado: se muestran solo los eventos de JARVIS.'}
        actions={<>
          {g.status === 'connected' && <button className="btn" onClick={() => void refreshEvents(gridStart, addDays(gridEnd, 1))} disabled={g.loading}><RefreshCw size={15} className={g.loading ? 'animate-spin' : ''} /> Actualizar</button>}
          {g.status === 'expired' && <button className="btn" onClick={() => void connectGoogle(false)}><RefreshCw size={15} /> Reconectar Google</button>}
          {(g.status === 'disconnected' || g.status === 'unconfigured') && <a className="btn" href="#/configuracion">Conectar Google</a>}
          <button className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={16} /> Nuevo evento</button>
        </>}
      />
      {g.error && <div className="mb-3 text-sm text-alert">Google: {g.error}</div>}
      <div className="grid gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-8" bodyClass="p-3 md:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-1">
              <button className="btn btn-ghost btn-sm" onClick={() => move(-1)} aria-label="Anterior"><ChevronLeft size={18} /></button>
              <button className="btn btn-sm" onClick={() => { setCursor(new Date()); setSelected(new Date()) }}>Hoy</button>
              <button className="btn btn-ghost btn-sm" onClick={() => move(1)} aria-label="Siguiente"><ChevronRight size={18} /></button>
              <h2 className="font-display tracking-[.15em] text-steel-200 ml-2 uppercase text-sm md:text-base">
                {view === 'mes' ? cap(fmt(cursor, 'MMMM yyyy')) : `${fmt(gridStart, 'd MMM')} – ${fmt(gridEnd, 'd MMM yyyy')}`}
              </h2>
            </div>
            <Tabs value={view} onChange={setView} options={[{ value: 'mes', label: 'Mes' }, { value: 'semana', label: 'Semana' }]} />
          </div>
          <div className="grid grid-cols-7 gap-px text-center text-[11px] tracking-widest uppercase text-steel-500 mb-1">
            {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => <div key={d}>{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((d) => {
              const evs = eventsOn(events, d)
              const tk = tasks.filter((t) => !t.done && t.dueDate === ymd(d)).length
              const isSel = isSameDay(d, selected)
              const isToday = isSameDay(d, new Date())
              const out = view === 'mes' && !isSameMonth(d, cursor)
              return (
                <button
                  key={d.toISOString()}
                  onClick={() => setSelected(d)}
                  className={`text-left rounded border p-1.5 transition-all ${view === 'mes' ? 'min-h-[64px] md:min-h-[92px]' : 'min-h-[220px]'} ${isSel ? 'border-accent bg-accent/8 shadow-[0_0_14px_-4px_var(--accent)]' : 'border-white/5 bg-black/25 hover:border-accent2/40'} ${out ? 'opacity-40' : ''}`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`font-mono text-xs ${isToday ? 'bg-accent text-black px-1 rounded-sm font-bold' : 'text-steel-300'}`}>{format(d, 'd')}</span>
                    {tk > 0 && <span className="text-[10px] text-accent font-mono">{tk}✓</span>}
                  </div>
                  <ul className="mt-1 space-y-0.5 hidden sm:block">
                    {evs.slice(0, view === 'mes' ? 3 : 10).map((e) => (
                      <li key={e.id} className="truncate text-[11px] leading-tight rounded-sm px-1 py-px bg-accent2/10 text-accent2" style={e.color ? { background: `${e.color}22`, color: e.color } : undefined}>
                        {settings.importantEventIds.includes(e.id) && '★ '}{!e.allDay && format(e.start, 'HH:mm') + ' '}{e.title}
                      </li>
                    ))}
                    {evs.length > (view === 'mes' ? 3 : 10) && <li className="text-[10px] text-steel-500">+{evs.length - (view === 'mes' ? 3 : 10)} más</li>}
                  </ul>
                  {evs.length > 0 && <div className="sm:hidden mt-1 flex gap-0.5">{evs.slice(0, 4).map((e) => <span key={e.id} className="w-1.5 h-1.5 rounded-full bg-accent2" />)}</div>}
                </button>
              )
            })}
          </div>
        </Panel>

        <div className="xl:col-span-4 space-y-4">
          <Panel title={cap(fmt(selected, "EEEE d 'de' MMMM"))} icon={<CalendarDays size={14} />} blue>
            <div className="grid grid-cols-3 gap-2 text-center mb-3">
              <div className="rounded bg-black/30 py-2"><div className="font-display text-lg text-accent2">{dayEvents.length}</div><div className="text-[10px] uppercase tracking-widest text-steel-400">Eventos</div></div>
              <div className="rounded bg-black/30 py-2"><div className="font-display text-lg text-accent">{durationLabel(busy)}</div><div className="text-[10px] uppercase tracking-widest text-steel-400">Ocupado</div></div>
              <div className="rounded bg-black/30 py-2"><div className="font-display text-lg text-ok">{dayTasks.length}</div><div className="text-[10px] uppercase tracking-widest text-steel-400">Tareas</div></div>
            </div>
            {dayEvents.length ? <ul className="space-y-2">{dayEvents.map((e) => <EventCard key={e.id} e={e} />)}</ul> : <Empty text="Sin eventos este día." />}
            {dayTasks.length > 0 && (
              <div className="mt-4">
                <div className="label">Tareas</div>
                <ul className="space-y-1">{dayTasks.map((t) => <li key={t.id} className="flex items-center justify-between gap-2 text-sm"><span className="truncate">{t.title}</span><PriorityChip p={t.priority} /></li>)}</ul>
              </div>
            )}
            <div className="mt-4">
              <div className="label">Huecos libres ({settings.workday.start}–{settings.workday.end})</div>
              {slots.length ? (
                <div className="flex flex-wrap gap-1.5">{slots.map((s, i) => <span key={i} className="chip text-ok">{format(s.start, 'HH:mm')}–{format(s.end, 'HH:mm')}</span>)}</div>
              ) : <div className="text-sm text-steel-500">Sin huecos.</div>}
            </div>
          </Panel>
          <Panel title="Próximos 7 días">
            {upcoming7.length ? (
              <ul className="space-y-1.5 max-h-80 overflow-y-auto scroll-thin">
                {upcoming7.map((e) => (
                  <li key={e.id} className="flex gap-3 text-sm">
                    <span className="font-mono text-[12px] text-accent2 w-24 shrink-0">{cap(fmt(e.start, 'EEE d'))} {!e.allDay && format(e.start, 'HH:mm')}</span>
                    <span className="truncate text-steel-200">{settings.importantEventIds.includes(e.id) && <Star size={11} className="inline text-accent fill-accent mr-1" />}{e.title}</span>
                  </li>
                ))}
              </ul>
            ) : <Empty text="Nada en los próximos 7 días." />}
          </Panel>
        </div>
      </div>
      <Modal open={creating} onClose={() => setCreating(false)} title="Nuevo evento">
        {creating && <EventForm day={selected} onClose={() => setCreating(false)} />}
      </Modal>
    </div>
  )
}
