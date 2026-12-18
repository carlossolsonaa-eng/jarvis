import { useMemo, useState } from 'react'
import { differenceInMinutes, format } from 'date-fns'
import { Plus, Pencil, Trash2, GraduationCap, BookOpen, Clock, Sparkles, Check, X, CalendarPlus } from 'lucide-react'
import { useStore, uid } from '../lib/store'
import { useEvents } from '../lib/hooks'
import {
  subjectProgress, weekStudyMinutes, upcomingEvaluations, studyRecommendations, buildStudyPlan, dailyStudy, type PlannedBlock,
} from '../lib/logic'
import { createEvent } from '../lib/google'
import { todayKey, dayLabel, daysUntil, durationLabel, fmt } from '../lib/dates'
import type { Subject, Evaluation, StudySession, TopicStatus } from '../lib/types'
import { Panel, Modal, Empty, PageHeader, Tabs, Ring, Meter, Bars, ConfirmButton, Stat } from '../components/ui'

const STATUS_NEXT: Record<TopicStatus, TopicStatus> = { pendiente: 'estudiando', estudiando: 'estudiado', estudiado: 'pendiente' }
const STATUS_STYLE: Record<TopicStatus, string> = { pendiente: 'text-steel-400', estudiando: 'text-accent2', estudiado: 'text-ok' }
const COLORS = ['#FFC72C', '#2EC5FF', '#7CE38B', '#FF7A59', '#B98CFF', '#FF5DA2', '#5EEAD4', '#F5F5F5']

function SubjectForm({ initial, onClose }: { initial: Subject; onClose: () => void }) {
  const { add, update } = useStore()
  const [s, setS] = useState(initial)
  const [topic, setTopic] = useState('')
  function save(e: React.FormEvent) {
    e.preventDefault()
    if (!s.name.trim()) return
    if (s.id) update('subjects', s.id, { ...s, name: s.name.trim() })
    else add('subjects', { ...s, id: uid(), name: s.name.trim() })
    onClose()
  }
  const addTopic = () => { if (topic.trim()) { setS({ ...s, topics: [...s.topics, { id: uid(), title: topic.trim(), status: 'pendiente' }] }); setTopic('') } }
  return (
    <form onSubmit={save} className="space-y-4">
      <div><label className="label" htmlFor="s-n">Nombre</label><input id="s-n" className="input" autoFocus value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} required /></div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="label" htmlFor="s-h">Objetivo semanal (horas)</label><input id="s-h" type="number" min={0} step={0.5} className="input" value={s.weeklyGoalHours} onChange={(e) => setS({ ...s, weeklyGoalHours: Number(e.target.value) })} /></div>
        <div>
          <div className="label">Color</div>
          <div className="flex flex-wrap gap-1.5">{COLORS.map((c) => <button type="button" key={c} onClick={() => setS({ ...s, color: c })} className={`w-6 h-6 rounded-sm border-2 ${s.color === c ? 'border-white' : 'border-transparent'}`} style={{ background: c }} aria-label={`Color ${c}`} />)}</div>
        </div>
      </div>
      <div>
        <div className="label">Temas</div>
        <ul className="space-y-1 mb-2 max-h-56 overflow-y-auto scroll-thin">
          {s.topics.map((t) => (
            <li key={t.id} className="flex items-center gap-2">
              <input className="input py-1" value={t.title} onChange={(e) => setS({ ...s, topics: s.topics.map((x) => x.id === t.id ? { ...x, title: e.target.value } : x) })} />
              <select className="input py-1 w-36" value={t.status} onChange={(e) => setS({ ...s, topics: s.topics.map((x) => x.id === t.id ? { ...x, status: e.target.value as TopicStatus } : x) })}>
                <option value="pendiente">Pendiente</option><option value="estudiando">Estudiando</option><option value="estudiado">Estudiado</option>
              </select>
              <button type="button" className="btn btn-ghost btn-sm btn-danger" onClick={() => setS({ ...s, topics: s.topics.filter((x) => x.id !== t.id) })} aria-label="Quitar tema"><X size={14} /></button>
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <input className="input py-1.5" placeholder="Nuevo tema…" value={topic} onChange={(e) => setTopic(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTopic() } }} />
          <button type="button" className="btn btn-sm" onClick={addTopic}><Plus size={14} /></button>
        </div>
      </div>
      <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn btn-primary">Guardar</button></div>
    </form>
  )
}

function EvalForm({ initial, onClose }: { initial: Evaluation; onClose: () => void }) {
  const { add, update, subjects } = useStore()
  const [e, setE] = useState(initial)
  function save(ev: React.FormEvent) {
    ev.preventDefault()
    if (!e.title.trim() || !e.subjectId || !e.date) return
    if (e.id) update('evaluations', e.id, e)
    else add('evaluations', { ...e, id: uid() })
    onClose()
  }
  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div><label className="label" htmlFor="v-s">Asignatura</label>
          <select id="v-s" className="input" value={e.subjectId} onChange={(x) => setE({ ...e, subjectId: x.target.value })} required>
            <option value="">—</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select></div>
        <div><label className="label" htmlFor="v-t">Tipo</label>
          <select id="v-t" className="input" value={e.type} onChange={(x) => setE({ ...e, type: x.target.value as Evaluation['type'] })}><option value="examen">Examen</option><option value="entrega">Entrega</option></select></div>
      </div>
      <div><label className="label" htmlFor="v-ti">Título</label><input id="v-ti" className="input" value={e.title} onChange={(x) => setE({ ...e, title: x.target.value })} required /></div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="label" htmlFor="v-d">Fecha</label><input id="v-d" type="date" className="input" value={e.date} onChange={(x) => setE({ ...e, date: x.target.value })} required /></div>
        <div><label className="label" htmlFor="v-h">Hora</label><input id="v-h" type="time" className="input" value={e.time ?? ''} onChange={(x) => setE({ ...e, time: x.target.value || undefined })} /></div>
      </div>
      <div><label className="label" htmlFor="v-n">Notas</label><textarea id="v-n" className="input min-h-16" value={e.notes ?? ''} onChange={(x) => setE({ ...e, notes: x.target.value })} /></div>
      <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn btn-primary">Guardar</button></div>
    </form>
  )
}

function SessionForm({ initial, onClose }: { initial: StudySession; onClose: () => void }) {
  const { add, update, subjects } = useStore()
  const [s, setS] = useState(initial)
  const subj = subjects.find((x) => x.id === s.subjectId)
  function save(e: React.FormEvent) {
    e.preventDefault()
    if (!s.subjectId || s.minutes <= 0) return
    if (s.id) update('sessions', s.id, s)
    else add('sessions', { ...s, id: uid() })
    onClose()
  }
  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div><label className="label" htmlFor="ss-s">Asignatura</label>
          <select id="ss-s" className="input" value={s.subjectId} onChange={(e) => setS({ ...s, subjectId: e.target.value, topicId: undefined })} required>
            <option value="">—</option>{subjects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select></div>
        <div><label className="label" htmlFor="ss-t">Tema</label>
          <select id="ss-t" className="input" value={s.topicId ?? ''} onChange={(e) => setS({ ...s, topicId: e.target.value || undefined })}>
            <option value="">—</option>{subj?.topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select></div>
        <div><label className="label" htmlFor="ss-d">Fecha</label><input id="ss-d" type="date" className="input" value={s.date} onChange={(e) => setS({ ...s, date: e.target.value })} required /></div>
        <div><label className="label" htmlFor="ss-h">Hora</label><input id="ss-h" type="time" className="input" value={s.time ?? ''} onChange={(e) => setS({ ...s, time: e.target.value || undefined })} /></div>
        <div><label className="label" htmlFor="ss-m">Duración (min)</label><input id="ss-m" type="number" min={5} step={5} className="input" value={s.minutes} onChange={(e) => setS({ ...s, minutes: Number(e.target.value) })} /></div>
        <div className="flex items-end pb-2"><label className="flex items-center gap-2 text-sm"><input type="checkbox" className="check" checked={s.planned} onChange={(e) => setS({ ...s, planned: e.target.checked })} /> Planificada (aún no realizada)</label></div>
      </div>
      <div><label className="label" htmlFor="ss-n">Notas</label><input id="ss-n" className="input" value={s.notes ?? ''} onChange={(e) => setS({ ...s, notes: e.target.value })} /></div>
      <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn btn-primary">Guardar</button></div>
    </form>
  )
}

type Tab = 'panel' | 'asignaturas' | 'evaluaciones' | 'sesiones' | 'plan'

export function Studies() {
  const st = useStore()
  const { subjects, evaluations, sessions, settings } = st
  const events = useEvents()
  const [tab, setTab] = useState<Tab>('panel')
  const [editSubject, setEditSubject] = useState<Subject | null>(null)
  const [editEval, setEditEval] = useState<Evaluation | null>(null)
  const [editSession, setEditSession] = useState<StudySession | null>(null)
  const [plan, setPlan] = useState<PlannedBlock[] | null>(null)
  const [planMsg, setPlanMsg] = useState('')

  const weekTotal = weekStudyMinutes(sessions)
  const weekGoal = subjects.reduce((a, s) => a + s.weeklyGoalHours * 60, 0)
  const avgProgress = subjects.length ? Math.round(subjects.reduce((a, s) => a + subjectProgress(s), 0) / subjects.length) : 0
  const upcoming = upcomingEvaluations(evaluations, 120)
  const recs = useMemo(() => studyRecommendations({ subjects, evaluations, sessions }), [subjects, evaluations, sessions])
  const daily = dailyStudy(sessions)
  const planned = sessions.filter((s) => s.planned && s.date >= todayKey()).sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')))
  const history = sessions.filter((s) => !s.planned).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40)
  const sName = (id: string) => subjects.find((s) => s.id === id)?.name ?? '—'
  const sColor = (id: string) => subjects.find((s) => s.id === id)?.color ?? 'var(--accent)'

  const newSubject = (): Subject => ({ id: '', name: '', color: COLORS[subjects.length % COLORS.length], topics: [], weeklyGoalHours: 4 })
  const newEval = (): Evaluation => ({ id: '', subjectId: subjects[0]?.id ?? '', type: 'examen', title: '', date: todayKey() })
  const newSession = (): StudySession => ({ id: '', subjectId: subjects[0]?.id ?? '', date: todayKey(), minutes: 60, planned: false })

  function savePlan(toCalendar: boolean) {
    if (!plan) return
    for (const b of plan) {
      st.add('sessions', {
        id: uid(), subjectId: b.subject.id, date: b.date, time: format(b.start, 'HH:mm'), minutes: differenceInMinutes(b.end, b.start),
        planned: true, topicId: b.subject.topics.find((t) => t.title === b.topic)?.id, notes: 'Plan generado por JARVIS',
      })
      if (toCalendar) void createEvent({ title: `Estudio: ${b.subject.name}${b.topic ? ` · ${b.topic}` : ''}`, start: b.start, end: b.end, allDay: false })
    }
    setPlanMsg(`Guardadas ${plan.length} sesiones planificadas${toCalendar ? ' y añadidas al calendario' : ''}.`)
    setPlan(null)
  }

  return (
    <div>
      <PageHeader
        title="Estudios"
        subtitle="Asignaturas, temario, exámenes, entregas y horas de estudio"
        actions={<>
          <button className="btn" onClick={() => setEditSession(newSession())} disabled={!subjects.length}><Clock size={15} /> Registrar sesión</button>
          <button className="btn" onClick={() => setEditEval(newEval())} disabled={!subjects.length}><Plus size={15} /> Examen / entrega</button>
          <button className="btn btn-primary" onClick={() => setEditSubject(newSubject())}><Plus size={15} /> Asignatura</button>
        </>}
      />
      <div className="mb-4">
        <Tabs value={tab} onChange={setTab} options={[
          { value: 'panel', label: 'Panel' }, { value: 'asignaturas', label: 'Asignaturas' }, { value: 'evaluaciones', label: 'Exámenes y entregas' },
          { value: 'sesiones', label: 'Sesiones' }, { value: 'plan', label: 'Plan de estudio' },
        ]} />
      </div>

      {subjects.length === 0 && tab !== 'asignaturas' ? (
        <Panel><Empty icon={<GraduationCap size={34} />} text="Empieza añadiendo tus asignaturas y sus temas."><button className="btn btn-primary mt-2" onClick={() => setEditSubject(newSubject())}><Plus size={15} /> Añadir asignatura</button></Empty></Panel>
      ) : tab === 'panel' ? (
        <div className="grid gap-4 xl:grid-cols-12">
          <Panel className="xl:col-span-4" title="Estado general" icon={<GraduationCap size={14} />}>
            <div className="flex items-center gap-4">
              <Ring value={avgProgress} size={120} sub="temario" />
              <div className="flex-1 grid gap-2">
                <Stat label="Horas esta semana" value={`${(weekTotal / 60).toFixed(1)} / ${(weekGoal / 60).toFixed(0)}`} tone="accent2" />
                <Stat label="Próximas evaluaciones" value={upcoming.length} tone={upcoming.some((e) => daysUntil(e.date) <= 3) ? 'alert' : 'accent'} />
              </div>
            </div>
            <div className="mt-4">
              <div className="label">Horas de estudio · últimos 7 días</div>
              <Bars data={daily.map((d) => ({ label: fmt(d.date, 'EEEEE'), value: Math.round(d.value / 6) / 10, highlight: d.key === todayKey() }))} color="var(--accent2)" format={(v) => `${v} h`} />
            </div>
          </Panel>
          <Panel className="xl:col-span-8" title="Asignaturas" icon={<BookOpen size={14} />}>
            <div className="grid sm:grid-cols-2 gap-3">
              {subjects.map((s) => {
                const p = subjectProgress(s)
                const wm = weekStudyMinutes(sessions, s.id)
                const next = upcoming.find((e) => e.subjectId === s.id)
                return (
                  <div key={s.id} className="rounded border border-white/5 bg-black/30 p-3 flex gap-3 items-center">
                    <Ring value={p} size={72} stroke={6} color={s.color} />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-steel-200 truncate">{s.name}</div>
                      <div className="text-[12px] text-steel-400">{s.topics.filter((t) => t.status === 'estudiado').length}/{s.topics.length} temas · {(wm / 60).toFixed(1)}/{s.weeklyGoalHours} h</div>
                      <Meter className="my-1.5" value={s.weeklyGoalHours ? (wm / (s.weeklyGoalHours * 60)) * 100 : 0} color={s.color} />
                      {next && <div className={`text-[12px] ${daysUntil(next.date) <= 3 ? 'text-alert' : 'text-accent'}`}>{next.type === 'examen' ? 'Examen' : 'Entrega'} {dayLabel(next.date).toLowerCase()} · T-{daysUntil(next.date)}d</div>}
                    </div>
                  </div>
                )
              })}
            </div>
          </Panel>
          <Panel className="xl:col-span-6" title="¿Qué estudiar ahora?" icon={<Sparkles size={14} />} blue>
            {recs.length ? (
              <ol className="space-y-2">
                {recs.slice(0, 4).map((r, i) => (
                  <li key={r.subject.id} className="flex gap-3 items-start">
                    <span className={`font-display text-lg ${i === 0 ? 'text-accent' : 'text-steel-500'}`}>{i + 1}</span>
                    <div><div className="text-steel-200 font-semibold">{r.subject.name}</div><div className="text-[12px] text-steel-400">{r.reasons.join(' · ')}</div></div>
                  </li>
                ))}
              </ol>
            ) : <Empty text="Nada urgente: temario al día y sin exámenes cercanos." />}
            <p className="text-[11px] text-steel-500 mt-3">Prioridad calculada por reglas: cercanía del examen/entrega, temario pendiente y horas semanales frente al objetivo.</p>
          </Panel>
          <Panel className="xl:col-span-6" title="Calendario académico">
            {upcoming.length ? (
              <ul className="space-y-2">{upcoming.slice(0, 8).map((e) => {
                const d = daysUntil(e.date)
                return (
                  <li key={e.id} className="flex items-center gap-3">
                    <span className="w-1 self-stretch rounded" style={{ background: sColor(e.subjectId) }} />
                    <div className="flex-1 min-w-0"><div className="text-steel-200 truncate">{e.title}</div><div className="text-[12px] text-steel-400">{sName(e.subjectId)} · {e.type} · {dayLabel(e.date)}{e.time ? ` ${e.time}` : ''}</div></div>
                    <span className={`font-display ${d <= 3 ? 'text-alert' : d <= 7 ? 'text-accent' : 'text-accent2'}`}>{d === 0 ? 'HOY' : `${d}d`}</span>
                  </li>
                )
              })}</ul>
            ) : <Empty text="Sin exámenes ni entregas registrados." />}
          </Panel>
        </div>
      ) : tab === 'asignaturas' ? (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {subjects.length === 0 && <Panel><Empty text="Sin asignaturas todavía." /></Panel>}
          {subjects.map((s) => (
            <Panel key={s.id} title={<span style={{ color: s.color }}>{s.name}</span>} actions={<>
              <button className="btn btn-ghost btn-sm" onClick={() => setEditSubject(s)} aria-label="Editar"><Pencil size={14} /></button>
              <ConfirmButton onConfirm={() => {
                st.remove('subjects', s.id)
                evaluations.filter((e) => e.subjectId === s.id).forEach((e) => st.remove('evaluations', e.id))
                sessions.filter((x) => x.subjectId === s.id).forEach((x) => st.remove('sessions', x.id))
              }}><Trash2 size={14} /></ConfirmButton>
            </>}>
              <div className="flex items-center gap-3 mb-3">
                <Meter className="flex-1" value={subjectProgress(s)} color={s.color} /><span className="font-mono text-sm">{subjectProgress(s)}%</span>
              </div>
              {s.topics.length ? (
                <ul className="space-y-1">
                  {s.topics.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-2">
                      <span className={`text-sm ${t.status === 'estudiado' ? 'text-steel-400' : 'text-steel-200'}`}>{t.title}</span>
                      <button
                        className={`chip ${STATUS_STYLE[t.status]} hover:opacity-100`}
                        onClick={() => st.update('subjects', s.id, { topics: s.topics.map((x) => x.id === t.id ? { ...x, status: STATUS_NEXT[x.status] } : x) })}
                        title="Cambiar estado"
                      >{t.status === 'estudiado' && <Check size={10} />}{t.status}</button>
                    </li>
                  ))}
                </ul>
              ) : <div className="text-sm text-steel-500">Sin temas. Edita la asignatura para añadirlos.</div>}
            </Panel>
          ))}
        </div>
      ) : tab === 'evaluaciones' ? (
        <Panel>
          {evaluations.length ? (
            <ul className="divide-y divide-white/5">
              {[...evaluations].sort((a, b) => a.date.localeCompare(b.date)).map((e) => {
                const d = daysUntil(e.date)
                return (
                  <li key={e.id} className={`py-2.5 flex items-center gap-3 ${e.done || d < 0 ? 'opacity-50' : ''}`}>
                    <input type="checkbox" className="check" checked={!!e.done} onChange={() => st.update('evaluations', e.id, { done: !e.done })} aria-label="Marcar como realizada" />
                    <span className="w-1 self-stretch rounded" style={{ background: sColor(e.subjectId) }} />
                    <div className="flex-1 min-w-0">
                      <div className="text-steel-200">{e.title} <span className="chip text-steel-400 ml-1">{e.type}</span></div>
                      <div className="text-[12px] text-steel-400">{sName(e.subjectId)} · {dayLabel(e.date)}{e.time ? ` ${e.time}` : ''}{e.notes ? ` · ${e.notes}` : ''}</div>
                    </div>
                    {d >= 0 && !e.done && <span className={`font-display text-sm ${d <= 3 ? 'text-alert' : 'text-accent'}`}>T-{d}d</span>}
                    <button className="btn btn-ghost btn-sm" onClick={() => setEditEval(e)} aria-label="Editar"><Pencil size={14} /></button>
                    <ConfirmButton onConfirm={() => st.remove('evaluations', e.id)}><Trash2 size={14} /></ConfirmButton>
                  </li>
                )
              })}
            </ul>
          ) : <Empty text="Registra exámenes y fechas de entrega." />}
        </Panel>
      ) : tab === 'sesiones' ? (
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel title="Sesiones planificadas" icon={<CalendarPlus size={14} />} blue>
            {planned.length ? (
              <ul className="divide-y divide-white/5">
                {planned.map((s) => (
                  <li key={s.id} className="py-2 flex items-center gap-3">
                    <span className="w-1 self-stretch rounded" style={{ background: sColor(s.subjectId) }} />
                    <div className="flex-1"><div className="text-steel-200">{sName(s.subjectId)}</div><div className="text-[12px] text-steel-400">{dayLabel(s.date)}{s.time ? ` · ${s.time}` : ''} · {durationLabel(s.minutes)}</div></div>
                    <button className="btn btn-sm" onClick={() => st.update('sessions', s.id, { planned: false })} title="Marcar como realizada"><Check size={14} /> Hecha</button>
                    <ConfirmButton onConfirm={() => st.remove('sessions', s.id)}><Trash2 size={14} /></ConfirmButton>
                  </li>
                ))}
              </ul>
            ) : <Empty text="Sin sesiones planificadas. Genera un plan en la pestaña «Plan de estudio»." />}
          </Panel>
          <Panel title="Historial de estudio" icon={<Clock size={14} />}>
            {history.length ? (
              <ul className="divide-y divide-white/5">
                {history.map((s) => (
                  <li key={s.id} className="py-2 flex items-center gap-3">
                    <span className="w-1 self-stretch rounded" style={{ background: sColor(s.subjectId) }} />
                    <div className="flex-1"><div className="text-steel-200">{sName(s.subjectId)}</div><div className="text-[12px] text-steel-400">{dayLabel(s.date)} · {durationLabel(s.minutes)}{s.notes ? ` · ${s.notes}` : ''}</div></div>
                    <button className="btn btn-ghost btn-sm" onClick={() => setEditSession(s)} aria-label="Editar"><Pencil size={14} /></button>
                    <ConfirmButton onConfirm={() => st.remove('sessions', s.id)}><Trash2 size={14} /></ConfirmButton>
                  </li>
                ))}
              </ul>
            ) : <Empty text="Aún no has registrado horas de estudio." />}
          </Panel>
        </div>
      ) : (
        <Panel title="Generador de plan semanal" icon={<Sparkles size={14} />}>
          <p className="text-sm text-steel-400 mb-3">
            JARVIS busca huecos libres en tu calendario entre {settings.workday.start} y {settings.workday.end} durante los próximos 7 días
            y reparte bloques de {settings.studyBlockMinutes} min (máx. 2 al día) según la urgencia de cada asignatura. Puedes cambiar el horario en Configuración.
          </p>
          <div className="flex flex-wrap gap-2 mb-4">
            <button className="btn btn-primary" onClick={() => { setPlanMsg(''); setPlan(buildStudyPlan({ subjects, evaluations, sessions }, events, settings, 7)) }}><Sparkles size={15} /> Generar plan</button>
            {plan && plan.length > 0 && <>
              <button className="btn" onClick={() => savePlan(false)}><Check size={15} /> Guardar como sesiones</button>
              <button className="btn" onClick={() => savePlan(true)}><CalendarPlus size={15} /> Guardar y añadir al calendario</button>
            </>}
          </div>
          {planMsg && <p className="text-ok text-sm mb-3">{planMsg}</p>}
          {plan && (plan.length ? (
            <ul className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2">
              {plan.map((b, i) => (
                <li key={i} className="rounded border border-white/5 bg-black/30 p-3 border-l-2" style={{ borderLeftColor: b.subject.color }}>
                  <div className="text-[12px] font-mono text-accent2">{dayLabel(b.date)} · {format(b.start, 'HH:mm')}–{format(b.end, 'HH:mm')}</div>
                  <div className="text-steel-200 font-semibold">{b.subject.name}</div>
                  {b.topic && <div className="text-sm text-steel-300">{b.topic}</div>}
                  <div className="text-[11px] text-steel-500">{b.reason}</div>
                </li>
              ))}
            </ul>
          ) : <Empty text="No hay asignaturas con trabajo pendiente o no hay huecos libres en tu horario." />)}
        </Panel>
      )}

      <Modal open={!!editSubject} onClose={() => setEditSubject(null)} title={editSubject?.id ? 'Editar asignatura' : 'Nueva asignatura'} wide>
        {editSubject && <SubjectForm initial={editSubject} onClose={() => setEditSubject(null)} />}
      </Modal>
      <Modal open={!!editEval} onClose={() => setEditEval(null)} title={editEval?.id ? 'Editar evaluación' : 'Nuevo examen o entrega'}>
        {editEval && <EvalForm initial={editEval} onClose={() => setEditEval(null)} />}
      </Modal>
      <Modal open={!!editSession} onClose={() => setEditSession(null)} title={editSession?.id ? 'Editar sesión' : 'Sesión de estudio'}>
        {editSession && <SessionForm initial={editSession} onClose={() => setEditSession(null)} />}
      </Modal>
    </div>
  )
}
