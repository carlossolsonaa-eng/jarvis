import { useMemo, useState } from 'react'
import { addDays } from 'date-fns'
import { Plus, Pencil, Trash2, CalendarCheck, ListChecks, Search, X } from 'lucide-react'
import { useStore, uid, nowIso, CATEGORIES } from '../lib/store'
import { useEvents } from '../lib/hooks'
import { isOverdue, sortTasks } from '../lib/logic'
import { todayKey, dayLabel, ymd, weekDays, fmt } from '../lib/dates'
import type { Task, Priority, Subtask } from '../lib/types'
import { Panel, Modal, Empty, PriorityChip, PageHeader, Tabs, ConfirmButton, Meter } from '../components/ui'

type StatusFilter = 'pendientes' | 'completadas' | 'atrasadas' | 'todas'
type DateFilter = 'todas' | 'hoy' | 'semana' | 'sinfecha'

const blank = (): Task => ({ id: '', title: '', priority: 'media', category: 'Personal', done: false, createdAt: '', subtasks: [] })

export function TaskForm({ initial, onClose }: { initial: Task; onClose: () => void }) {
  const { add, update, subjects } = useStore()
  const events = useEvents()
  const [t, setT] = useState<Task>(initial)
  const [sub, setSub] = useState('')
  const upcoming = useMemo(() => {
    const from = addDays(new Date(), -1), to = addDays(new Date(), 45)
    return events.filter((e) => e.start >= from && e.start <= to).slice(0, 80)
  }, [events])
  const set = (p: Partial<Task>) => setT((x) => ({ ...x, ...p }))

  function save(e: React.FormEvent) {
    e.preventDefault()
    if (!t.title.trim()) return
    const clean = { ...t, title: t.title.trim(), dueTime: t.dueDate ? t.dueTime || undefined : undefined }
    if (t.id) update('tasks', t.id, clean)
    else add('tasks', { ...clean, id: uid(), createdAt: nowIso() })
    onClose()
  }
  function addSub() {
    if (!sub.trim()) return
    set({ subtasks: [...t.subtasks, { id: uid(), title: sub.trim(), done: false }] })
    setSub('')
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div>
        <label className="label" htmlFor="t-title">Título</label>
        <input id="t-title" className="input" autoFocus value={t.title} onChange={(e) => set({ title: e.target.value })} required maxLength={200} />
      </div>
      <div>
        <label className="label" htmlFor="t-desc">Descripción</label>
        <textarea id="t-desc" className="input min-h-20" value={t.description ?? ''} onChange={(e) => set({ description: e.target.value })} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="t-prio">Prioridad</label>
          <select id="t-prio" className="input" value={t.priority} onChange={(e) => set({ priority: e.target.value as Priority })}>
            <option value="alta">Alta</option><option value="media">Media</option><option value="baja">Baja</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="t-cat">Categoría</label>
          <select id="t-cat" className="input" value={t.category} onChange={(e) => set({ category: e.target.value })}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="t-date">Fecha límite</label>
          <input id="t-date" type="date" className="input" value={t.dueDate ?? ''} onChange={(e) => set({ dueDate: e.target.value || undefined })} />
        </div>
        <div>
          <label className="label" htmlFor="t-time">Hora</label>
          <input id="t-time" type="time" className="input" value={t.dueTime ?? ''} disabled={!t.dueDate} onChange={(e) => set({ dueTime: e.target.value || undefined })} />
        </div>
      </div>
      {subjects.length > 0 && (
        <div>
          <label className="label" htmlFor="t-subj">Asignatura (opcional)</label>
          <select id="t-subj" className="input" value={t.subjectId ?? ''} onChange={(e) => set({ subjectId: e.target.value || undefined })}>
            <option value="">—</option>
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
      )}
      <div>
        <label className="label" htmlFor="t-ev">Asociar a evento del calendario</label>
        <select
          id="t-ev" className="input" value={t.eventId ?? ''}
          onChange={(e) => {
            const ev = upcoming.find((x) => x.id === e.target.value)
            set({ eventId: ev?.id, eventTitle: ev?.title, dueDate: ev && !t.dueDate ? ymd(ev.start) : t.dueDate })
          }}
        >
          <option value="">— Ninguno —</option>
          {t.eventId && !upcoming.some((e) => e.id === t.eventId) && <option value={t.eventId}>{t.eventTitle}</option>}
          {upcoming.map((e) => <option key={e.id} value={e.id}>{fmt(e.start, 'dd/MM HH:mm')} · {e.title}</option>)}
        </select>
      </div>
      <div>
        <div className="label">Subtareas</div>
        <ul className="space-y-1 mb-2">
          {t.subtasks.map((s: Subtask) => (
            <li key={s.id} className="flex items-center gap-2">
              <input type="checkbox" className="check" checked={s.done} onChange={() => set({ subtasks: t.subtasks.map((x) => x.id === s.id ? { ...x, done: !x.done } : x) })} />
              <input className="input py-1" value={s.title} onChange={(e) => set({ subtasks: t.subtasks.map((x) => x.id === s.id ? { ...x, title: e.target.value } : x) })} />
              <button type="button" className="btn btn-ghost btn-sm btn-danger" onClick={() => set({ subtasks: t.subtasks.filter((x) => x.id !== s.id) })} aria-label="Quitar subtarea"><X size={14} /></button>
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <input className="input py-1.5" placeholder="Nueva subtarea…" value={sub} onChange={(e) => setSub(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSub() } }} />
          <button type="button" className="btn btn-sm" onClick={addSub}><Plus size={14} /></button>
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" className="btn" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary">{t.id ? 'Guardar cambios' : 'Crear tarea'}</button>
      </div>
    </form>
  )
}

export function Tasks() {
  const { tasks, toggleTask, remove, update } = useStore()
  const [status, setStatus] = useState<StatusFilter>('pendientes')
  const [dateF, setDateF] = useState<DateFilter>('todas')
  const [prio, setPrio] = useState<'' | Priority>('')
  const [cat, setCat] = useState('')
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<Task | null>(null)

  const today = todayKey()
  const week = weekDays()
  const weekEnd = ymd(week[6])

  const list = useMemo(() => sortTasks(tasks.filter((t) => {
    if (status === 'pendientes' && t.done) return false
    if (status === 'completadas' && !t.done) return false
    if (status === 'atrasadas' && !isOverdue(t)) return false
    if (dateF === 'hoy' && t.dueDate !== today) return false
    if (dateF === 'semana' && !(t.dueDate && t.dueDate >= today && t.dueDate <= weekEnd)) return false
    if (dateF === 'sinfecha' && t.dueDate) return false
    if (prio && t.priority !== prio) return false
    if (cat && t.category !== cat) return false
    if (q && !(t.title + ' ' + (t.description ?? '')).toLowerCase().includes(q.toLowerCase())) return false
    return true
  })), [tasks, status, dateF, prio, cat, q, today, weekEnd])

  const counts = {
    pendientes: tasks.filter((t) => !t.done).length,
    completadas: tasks.filter((t) => t.done).length,
    atrasadas: tasks.filter((t) => isOverdue(t)).length,
  }

  return (
    <div>
      <PageHeader
        title="Tareas"
        subtitle={`${counts.pendientes} pendientes · ${counts.completadas} completadas · ${counts.atrasadas} atrasadas`}
        actions={<button className="btn btn-primary" onClick={() => setEditing(blank())}><Plus size={16} /> Nueva tarea</button>}
      />
      <Panel bodyClass="space-y-3">
        <div className="flex flex-wrap gap-2 items-center">
          <Tabs value={status} onChange={setStatus} options={[
            { value: 'pendientes', label: `Pendientes (${counts.pendientes})` },
            { value: 'atrasadas', label: `Atrasadas (${counts.atrasadas})` },
            { value: 'completadas', label: `Completadas (${counts.completadas})` },
            { value: 'todas', label: 'Todas' },
          ]} />
          <Tabs value={dateF} onChange={setDateF} options={[
            { value: 'todas', label: 'Cualquier fecha' }, { value: 'hoy', label: 'Hoy' }, { value: 'semana', label: 'Esta semana' }, { value: 'sinfecha', label: 'Sin fecha' },
          ]} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="relative">
            <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-steel-500" />
            <input className="input pl-8" placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar tareas" />
          </div>
          <select className="input" value={prio} onChange={(e) => setPrio(e.target.value as '' | Priority)} aria-label="Filtrar por prioridad">
            <option value="">Todas las prioridades</option><option value="alta">Alta</option><option value="media">Media</option><option value="baja">Baja</option>
          </select>
          <select className="input" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filtrar por categoría">
            <option value="">Todas las categorías</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        {list.length === 0 ? (
          <Empty icon={<ListChecks size={30} />} text="No hay tareas con estos filtros." />
        ) : (
          <ul className="divide-y divide-white/5">
            {list.map((t) => {
              const late = isOverdue(t)
              const subDone = t.subtasks.filter((s) => s.done).length
              return (
                <li key={t.id} className="py-3 flex gap-3 items-start group">
                  <input type="checkbox" className="check mt-1" checked={t.done} onChange={() => toggleTask(t.id)} aria-label={`Completar ${t.title}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`font-semibold ${t.done ? 'line-through text-steel-500' : 'text-steel-200'}`}>{t.title}</span>
                      <PriorityChip p={t.priority} />
                      <span className="chip text-steel-400">{t.category}</span>
                      {t.demo && <span className="chip text-steel-500">ejemplo</span>}
                    </div>
                    {t.description && <p className="text-sm text-steel-400 mt-0.5 line-clamp-2">{t.description}</p>}
                    <div className="flex flex-wrap gap-x-3 text-[12px] mt-1">
                      <span className={late ? 'text-alert' : 'text-steel-400'}>{t.dueDate ? `${late ? 'Atrasada · ' : ''}${dayLabel(t.dueDate)}${t.dueTime ? ` · ${t.dueTime}` : ''}` : 'Sin fecha'}</span>
                      {t.eventTitle && <span className="text-accent2 flex items-center gap-1"><CalendarCheck size={12} />{t.eventTitle}</span>}
                    </div>
                    {t.subtasks.length > 0 && (
                      <div className="mt-2 max-w-md">
                        <Meter value={(subDone / t.subtasks.length) * 100} color="var(--accent2)" />
                        <ul className="mt-1.5 space-y-0.5">
                          {t.subtasks.map((s) => (
                            <li key={s.id} className="flex items-center gap-2 text-sm">
                              <input type="checkbox" className="check" style={{ width: 15, height: 15 }} checked={s.done}
                                onChange={() => update('tasks', t.id, { subtasks: t.subtasks.map((x) => x.id === s.id ? { ...x, done: !x.done } : x) })} aria-label={`Subtarea ${s.title}`} />
                              <span className={s.done ? 'line-through text-steel-500' : 'text-steel-300'}>{s.title}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                  <div className="flex gap-1 opacity-70 group-hover:opacity-100">
                    {late && <button className="btn btn-ghost btn-sm" title="Mover a hoy" onClick={() => update('tasks', t.id, { dueDate: today })}>Hoy</button>}
                    <button className="btn btn-ghost btn-sm" onClick={() => setEditing(t)} aria-label="Editar"><Pencil size={15} /></button>
                    <ConfirmButton onConfirm={() => remove('tasks', t.id)}><Trash2 size={15} /></ConfirmButton>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Panel>
      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Editar tarea' : 'Nueva tarea'} wide>
        {editing && <TaskForm initial={editing} onClose={() => setEditing(null)} />}
      </Modal>
    </div>
  )
}
