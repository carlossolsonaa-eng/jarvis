import { useMemo, useState } from 'react'
import { differenceInMinutes, format } from 'date-fns'
import {
  Activity, AlarmClock, CalendarClock, CheckCircle2, CircleDashed, GraduationCap, ListTodo, Radar, Terminal, Target, BellRing, Plus, Star,
} from 'lucide-react'
import { useStore, uid, nowIso } from '../lib/store'
import { useEvents, useNow } from '../lib/hooks'
import { useGoogle, connectGoogle } from '../lib/google'
import {
  tasksForDay, completedOn, productivity, nextEvent, currentEvent, eventsOn, isOverdue, weeklyCompletion,
  upcomingEvaluations, studyRecommendations, goalPct, goalValue, weekStudyMinutes, subjectProgress,
} from '../lib/logic'
import { todayKey, countdown, dayLabel, daysUntil, durationLabel, timeRange, fmt, cap } from '../lib/dates'
import { dailyBriefing } from '../lib/assistant/rules'
import { Panel, Ring, Bars, Meter, Empty, PriorityChip, Stat } from '../components/ui'
import { Chat } from '../components/Chat'

function TaskRow({ id }: { id: string }) {
  const t = useStore((s) => s.tasks.find((x) => x.id === id))
  const toggle = useStore((s) => s.toggleTask)
  if (!t) return null
  const late = isOverdue(t)
  return (
    <li className="flex items-center gap-3 py-1.5 group">
      <input type="checkbox" className="check" checked={t.done} onChange={() => toggle(t.id)} aria-label={`Completar ${t.title}`} />
      <div className="min-w-0 flex-1">
        <div className={`truncate ${t.done ? 'line-through text-steel-500' : 'text-steel-200'}`}>{t.title}</div>
        <div className="text-[12px] text-steel-400 flex gap-2">
          <span className={late ? 'text-alert' : ''}>{t.dueDate ? `${late ? 'Atrasada · ' : ''}${dayLabel(t.dueDate)}${t.dueTime ? ` ${t.dueTime}` : ''}` : 'Sin fecha'}</span>
          <span>· {t.category}</span>
        </div>
      </div>
      <PriorityChip p={t.priority} />
    </li>
  )
}

export function Dashboard() {
  const now = useNow(1000)
  const data = useStore()
  const { tasks, settings, reminders, goals, evaluations, sessions, subjects } = data
  const modules = settings.modules
  const events = useEvents()
  const gStatus = useGoogle((s) => s.status)
  const [quick, setQuick] = useState('')

  const today = todayKey()
  const todays = tasksForDay(tasks, today)
  const done = completedOn(tasks, today)
  const prod = productivity(tasks)
  const next = nextEvent(events, now)
  const current = currentEvent(events, now)
  const agenda = eventsOn(events, now)
  const week = weeklyCompletion(tasks)
  const evals = upcomingEvaluations(evaluations, 30).slice(0, 4)
  const rec = useMemo(() => studyRecommendations({ subjects, evaluations, sessions })[0], [subjects, evaluations, sessions])
  const briefing = useMemo(() => dailyBriefing(), [tasks, events, evaluations, reminders, subjects, sessions]) // eslint-disable-line react-hooks/exhaustive-deps
  const activeReminders = reminders.filter((r) => !r.done).sort((a, b) => a.at.localeCompare(b.at)).slice(0, 4)
  const activeGoals = goals.filter((g) => !g.archived).slice(0, 4)
  const weekStudy = weekStudyMinutes(sessions)
  const important = settings.importantEventIds

  function quickAdd(e: React.FormEvent) {
    e.preventDefault()
    if (!quick.trim()) return
    data.add('tasks', { id: uid(), title: quick.trim(), priority: 'media', category: 'Otros', dueDate: today, done: false, createdAt: nowIso(), subtasks: [] })
    setQuick('')
  }

  return (
    <div className="grid gap-4 xl:gap-5 grid-cols-1 md:grid-cols-2 xl:grid-cols-12 auto-rows-min">
      {/* Briefing */}
      <Panel className="md:col-span-2 xl:col-span-8" title="Informe del día" icon={<Radar size={14} />}>
        <div className="flex flex-col lg:flex-row gap-5">
          <div className="flex-1 min-w-0">
            <div className="font-display text-[13px] tracking-[.3em] text-accent2 uppercase glow-blue">{cap(fmt(now, "EEEE · d MMMM yyyy"))}</div>
            <p className="mt-2 text-lg leading-snug text-steel-200">{briefing}</p>
            <div className="grid grid-cols-2 2xl:grid-cols-4 gap-2 mt-4">
              <Stat label="Pendientes hoy" value={todays.length} icon={<ListTodo size={18} />} />
              <Stat label="Completadas" value={done.length} tone="ok" icon={<CheckCircle2 size={18} />} />
              <Stat label="Atrasadas" value={tasks.filter((t) => isOverdue(t)).length} tone="alert" icon={<AlarmClock size={18} />} />
              <Stat label="Estudio semana" value={durationLabel(weekStudy)} tone="accent2" icon={<GraduationCap size={18} />} />
            </div>
          </div>
          {/* Próximo evento + cuenta atrás */}
          <div className="lg:w-72 shrink-0 rounded border border-accent2/20 bg-accent2/5 p-4 relative overflow-hidden">
            <div className="panel-title text-accent2 flex items-center gap-2"><CalendarClock size={14} /> {current ? 'En curso' : 'Próximo evento'}</div>
            {current || next ? (
              <>
                <div className="mt-2 text-lg font-semibold text-steel-200 leading-tight line-clamp-2">{(current ?? next)!.title}</div>
                <div className="text-sm text-steel-400">
                  {dayLabel(format((current ?? next)!.start, 'yyyy-MM-dd'))} · {timeRange((current ?? next)!.start, (current ?? next)!.end, (current ?? next)!.allDay)}
                </div>
                <div className="mt-3 font-display text-3xl text-accent2 glow-blue tabular-nums">
                  {current ? countdown(current.end.getTime() - now.getTime()) : countdown(next!.start.getTime() - now.getTime())}
                </div>
                <div className="text-[11px] tracking-widest uppercase text-steel-400">{current ? 'para terminar' : 'para empezar'}</div>
                {current && next && <div className="mt-2 text-xs text-steel-400 truncate">Después: {next.title} · {format(next.start, 'HH:mm')}</div>}
              </>
            ) : (
              <div className="mt-3 text-sm text-steel-400">
                Sin eventos próximos.
                {gStatus !== 'connected' && (
                  <div className="mt-2">
                    {gStatus === 'expired'
                      ? <button className="btn btn-sm" onClick={() => void connectGoogle(false)}>Reconectar Google</button>
                      : <a className="btn btn-sm" href="#/configuracion">Conectar Google Calendar</a>}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </Panel>

      {/* Productividad */}
      <Panel className="xl:col-span-4" title="Productividad diaria" icon={<Activity size={14} />}>
        <div className="flex items-center gap-5">
          <Ring value={prod.pct} size={132} sub="hoy" />
          <div className="flex-1 min-w-0">
            <div className="text-sm text-steel-400 mb-2">{prod.done} de {prod.total || 0} tareas previstas completadas</div>
            <Bars height={96} data={week.map((d) => ({ label: fmt(d.date, 'EEEEE'), value: d.value, highlight: d.key === today }))} format={(v) => `${v} tareas`} />
          </div>
        </div>
      </Panel>

      {/* Tareas */}
      {modules.tasks && (
        <Panel className="xl:col-span-4" title="Tareas para hoy" icon={<ListTodo size={14} />} actions={<a href="#/tareas" className="btn btn-ghost btn-sm">Ver todas</a>}>
          <form onSubmit={quickAdd} className="flex gap-2 mb-2">
            <input className="input py-1.5" placeholder="Tarea rápida para hoy…" value={quick} onChange={(e) => setQuick(e.target.value)} aria-label="Nueva tarea rápida" />
            <button className="btn btn-sm" aria-label="Añadir"><Plus size={16} /></button>
          </form>
          {todays.length ? (
            <ul className="divide-y divide-white/5 max-h-72 overflow-y-auto scroll-thin pr-1">{todays.map((t) => <TaskRow key={t.id} id={t.id} />)}</ul>
          ) : <Empty icon={<CheckCircle2 size={28} />} text="Nada pendiente para hoy." />}
          {done.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-[12px] tracking-widest uppercase text-ok/80">Completadas hoy ({done.length})</summary>
              <ul className="mt-1">{done.map((t) => <TaskRow key={t.id} id={t.id} />)}</ul>
            </details>
          )}
        </Panel>
      )}

      {/* Agenda */}
      {modules.calendar && (
        <Panel className="xl:col-span-4" title="Agenda de hoy" icon={<CalendarClock size={14} />} blue actions={<a href="#/calendario" className="btn btn-ghost btn-sm">Calendario</a>}>
          {agenda.length ? (
            <ol className="relative border-l border-accent2/20 ml-2 space-y-3 max-h-80 overflow-y-auto scroll-thin">
              {agenda.map((e) => {
                const past = e.end < now
                const live = e.start <= now && e.end > now
                return (
                  <li key={e.id} className={`pl-4 relative ${past ? 'opacity-45' : ''}`}>
                    <span className={`absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full ${live ? 'bg-accent2 pulse-dot shadow-[0_0_8px_var(--accent2)]' : 'bg-steel-500'}`} />
                    <div className="font-mono text-[12px] text-accent2">{timeRange(e.start, e.end, e.allDay)}{!e.allDay && <span className="text-steel-500"> · {durationLabel(differenceInMinutes(e.end, e.start))}</span>}</div>
                    <div className="text-steel-200 flex items-center gap-1.5">{important.includes(e.id) && <Star size={13} className="text-accent fill-accent" />}{e.title}</div>
                    {e.location && <div className="text-[12px] text-steel-400">{e.location}</div>}
                  </li>
                )
              })}
            </ol>
          ) : <Empty icon={<CircleDashed size={28} />} text={gStatus === 'connected' ? 'Sin eventos hoy.' : 'Sin eventos hoy (Google Calendar no conectado).'} />}
        </Panel>
      )}

      {/* Asistente */}
      {modules.assistant && (
        <Panel className="md:col-span-2 xl:col-span-4" title={`Consola ${settings.assistantName}`} icon={<Terminal size={14} />} actions={<a href="#/asistente" className="btn btn-ghost btn-sm">Historial</a>}>
          <Chat compact />
        </Panel>
      )}

      {/* Estudios */}
      {modules.studies && (
        <Panel className="xl:col-span-4" title="Estado académico" icon={<GraduationCap size={14} />} actions={<a href="#/estudios" className="btn btn-ghost btn-sm">Estudios</a>}>
          {rec && (
            <div className="mb-3 rounded border border-accent/25 bg-accent/5 p-3">
              <div className="text-[11px] tracking-widest uppercase text-accent">Recomendación de hoy</div>
              <div className="text-steel-200 font-semibold">{rec.subject.name}</div>
              <div className="text-[12px] text-steel-400">{rec.reasons.join(' · ')}</div>
            </div>
          )}
          <ul className="space-y-2 mb-3">
            {subjects.slice(0, 4).map((s) => (
              <li key={s.id}>
                <div className="flex justify-between text-sm"><span className="text-steel-200">{s.name}</span><span className="font-mono text-steel-400">{subjectProgress(s)}%</span></div>
                <Meter value={subjectProgress(s)} color={s.color} />
              </li>
            ))}
          </ul>
          {evals.length ? (
            <ul className="space-y-1.5">
              {evals.map((e) => {
                const d = daysUntil(e.date)
                return (
                  <li key={e.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate text-steel-300">{e.type === 'examen' ? 'Examen' : 'Entrega'} · {e.title}</span>
                    <span className={`font-mono text-[12px] shrink-0 ${d <= 3 ? 'text-alert' : d <= 7 ? 'text-accent' : 'text-accent2'}`}>{d === 0 ? 'HOY' : `T-${d}d`}</span>
                  </li>
                )
              })}
            </ul>
          ) : subjects.length === 0 ? <Empty text="Añade tus asignaturas en Estudios." /> : <div className="text-sm text-steel-500">Sin exámenes ni entregas en 30 días.</div>}
        </Panel>
      )}

      {/* Recordatorios */}
      <Panel className="xl:col-span-4" title="Recordatorios" icon={<BellRing size={14} />} blue actions={<a href="#/avisos" className="btn btn-ghost btn-sm">Gestionar</a>}>
        {activeReminders.length ? (
          <ul className="space-y-2">
            {activeReminders.map((r) => {
              const due = new Date(r.at) <= now
              return (
                <li key={r.id} className="flex items-center gap-3">
                  <input type="checkbox" className="check" checked={false} onChange={() => data.update('reminders', r.id, { done: true })} aria-label={`Completar recordatorio ${r.title}`} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-steel-200">{r.title}</div>
                    <div className={`text-[12px] ${due ? 'text-alert' : 'text-steel-400'}`}>{due ? 'Vencido · ' : ''}{cap(fmt(new Date(r.at), "EEE d MMM, HH:mm"))}</div>
                  </div>
                </li>
              )
            })}
          </ul>
        ) : <Empty text="Sin recordatorios activos." />}
      </Panel>

      {/* Objetivos */}
      {modules.goals && (
        <Panel className="xl:col-span-4" title="Objetivos" icon={<Target size={14} />} actions={<a href="#/objetivos" className="btn btn-ghost btn-sm">Objetivos</a>}>
          {activeGoals.length ? (
            <ul className="space-y-3">
              {activeGoals.map((g) => (
                <li key={g.id}>
                  <div className="flex justify-between text-sm gap-2">
                    <span className="text-steel-200 truncate">{g.title} <span className="text-[11px] text-steel-500 uppercase">· {g.period}</span></span>
                    <span className="font-mono text-steel-400 shrink-0">{goalValue(g)}/{g.target}</span>
                  </div>
                  <Meter value={goalPct(g)} color={goalPct(g) >= 100 ? 'var(--color-ok)' : 'var(--accent)'} />
                </li>
              ))}
            </ul>
          ) : <Empty text="Define objetivos diarios o semanales." />}
        </Panel>
      )}
    </div>
  )
}
