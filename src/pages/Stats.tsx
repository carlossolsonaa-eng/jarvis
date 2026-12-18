import { useMemo } from 'react'
import { addDays } from 'date-fns'
import { BarChart3, CheckCircle2, ListTodo, AlarmClock, GraduationCap, Flame, PieChart } from 'lucide-react'
import { useStore, CATEGORIES } from '../lib/store'
import { completedOn, productivity, isOverdue, dailyStudy, weekStudyMinutes, studyMinutes } from '../lib/logic'
import { ymd, fmt, todayKey, durationLabel, weekKey } from '../lib/dates'
import { Panel, PageHeader, Bars, Stat, Meter, Ring } from '../components/ui'

export function Stats() {
  const { tasks, sessions, subjects } = useStore()
  const prod = productivity(tasks)
  const days14 = useMemo(() => Array.from({ length: 14 }, (_, i) => {
    const d = addDays(new Date(), i - 13)
    const k = ymd(d)
    const done = completedOn(tasks, k).length
    const due = tasks.filter((t) => t.dueDate === k).length
    return { d, k, done, due }
  }), [tasks])
  const study = dailyStudy(sessions, 14)
  const weekDone = days14.slice(-7).reduce((a, x) => a + x.done, 0)
  const prevWeekDone = days14.slice(0, 7).reduce((a, x) => a + x.done, 0)
  const trend = prevWeekDone ? Math.round(((weekDone - prevWeekDone) / prevWeekDone) * 100) : weekDone ? 100 : 0
  let streak = 0
  for (let i = 0; i < 365; i++) {
    if (completedOn(tasks, ymd(addDays(new Date(), -i))).length) streak++
    else if (i > 0) break
  }
  const byCat = CATEGORIES.map((c) => ({ c, pending: tasks.filter((t) => !t.done && t.category === c).length, done: tasks.filter((t) => t.done && t.category === c).length }))
  const maxCat = Math.max(1, ...byCat.map((x) => x.pending + x.done))
  const totalStudy = studyMinutes(sessions, '0000-00-00', todayKey())
  const ws = weekKey()

  return (
    <div>
      <PageHeader title="Productividad" subtitle="Estadísticas calculadas con tus datos reales" />
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 mb-4">
        <Stat label="Productividad hoy" value={`${prod.pct}%`} icon={<BarChart3 size={18} />} />
        <Stat label="Completadas 7 días" value={weekDone} tone="ok" icon={<CheckCircle2 size={18} />} />
        <Stat label="Pendientes" value={tasks.filter((t) => !t.done).length} icon={<ListTodo size={18} />} />
        <Stat label="Atrasadas" value={tasks.filter((t) => isOverdue(t)).length} tone="alert" icon={<AlarmClock size={18} />} />
        <Stat label="Estudio semana" value={durationLabel(weekStudyMinutes(sessions))} tone="accent2" icon={<GraduationCap size={18} />} />
        <Stat label="Racha (días)" value={streak} icon={<Flame size={18} />} />
      </div>
      <div className="grid gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-8" title="Evolución · tareas completadas (14 días)" icon={<BarChart3 size={14} />}>
          <Bars height={180} data={days14.map((x) => ({ label: fmt(x.d, 'd'), value: x.done, highlight: x.k === todayKey() }))} format={(v) => `${v} tareas`} />
          <p className="text-sm text-steel-400 mt-3">
            Esta semana: <span className="text-steel-200">{weekDone}</span> completadas · semana anterior: <span className="text-steel-200">{prevWeekDone}</span> ·
            tendencia <span className={trend >= 0 ? 'text-ok' : 'text-alert'}>{trend >= 0 ? '+' : ''}{trend}%</span>
          </p>
        </Panel>
        <Panel className="xl:col-span-4" title="Hoy" icon={<PieChart size={14} />}>
          <div className="flex flex-col items-center gap-3">
            <Ring value={prod.pct} size={150} sub="productividad" />
            <p className="text-sm text-steel-400 text-center">{prod.done} completadas de {prod.total} tareas previstas para hoy (incluye atrasadas).</p>
          </div>
        </Panel>
        <Panel className="xl:col-span-8" title="Tiempo de estudio (14 días)" icon={<GraduationCap size={14} />} blue>
          <Bars height={160} color="var(--accent2)" data={study.map((x) => ({ label: fmt(x.date, 'd'), value: Math.round(x.value / 6) / 10, highlight: x.key === todayKey() }))} format={(v) => `${v} h`} />
          <p className="text-sm text-steel-400 mt-3">Total registrado: <span className="text-steel-200">{durationLabel(totalStudy)}</span></p>
        </Panel>
        <Panel className="xl:col-span-4" title="Estudio por asignatura · semana" blue>
          {subjects.length ? (
            <ul className="space-y-3">
              {subjects.map((s) => {
                const m = studyMinutes(sessions, ws, todayKey(), s.id)
                return (
                  <li key={s.id}>
                    <div className="flex justify-between text-sm"><span>{s.name}</span><span className="font-mono text-steel-400">{(m / 60).toFixed(1)}/{s.weeklyGoalHours} h</span></div>
                    <Meter value={s.weeklyGoalHours ? (m / (s.weeklyGoalHours * 60)) * 100 : 0} color={s.color} />
                  </li>
                )
              })}
            </ul>
          ) : <p className="text-sm text-steel-500">Sin asignaturas.</p>}
        </Panel>
        <Panel className="xl:col-span-12" title="Tareas por categoría">
          <ul className="grid sm:grid-cols-2 xl:grid-cols-5 gap-4">
            {byCat.map((x) => (
              <li key={x.c} className="rounded bg-black/30 p-3">
                <div className="flex justify-between"><span className="font-semibold text-steel-200">{x.c}</span><span className="font-mono text-sm text-steel-400">{x.done}/{x.pending + x.done}</span></div>
                <div className="flex h-2 mt-2 rounded overflow-hidden bg-white/5" title={`${x.done} completadas, ${x.pending} pendientes`}>
                  <div style={{ width: `${(x.done / maxCat) * 100}%` }} className="bg-ok" />
                  <div style={{ width: `${(x.pending / maxCat) * 100}%` }} className="bg-accent/70" />
                </div>
                <div className="text-[11px] text-steel-500 mt-1">{x.pending} pendientes · {x.done} completadas</div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  )
}
