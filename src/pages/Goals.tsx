import { useState } from 'react'
import { addDays, addWeeks } from 'date-fns'
import { Plus, Minus, Trash2, Target, Archive, ArchiveRestore } from 'lucide-react'
import { useStore, uid, nowIso } from '../lib/store'
import { goalKey, goalValue, goalPct } from '../lib/logic'
import { ymd, weekKey, fmt, parseYmd } from '../lib/dates'
import type { Goal, GoalPeriod } from '../lib/types'
import { Panel, Empty, PageHeader, Meter, ConfirmButton, Ring, Modal } from '../components/ui'

function History({ g }: { g: Goal }) {
  const keys = g.period === 'diaria'
    ? Array.from({ length: 7 }, (_, i) => ymd(addDays(new Date(), i - 6)))
    : Array.from({ length: 6 }, (_, i) => weekKey(addWeeks(new Date(), i - 5)))
  return (
    <div className="flex gap-1 mt-2" aria-label="Historial">
      {keys.map((k) => {
        const v = g.progress[k] ?? 0
        const pct = Math.min(1, v / Math.max(1, g.target))
        return <span key={k} title={`${k}: ${v}/${g.target}`} className="flex-1 h-2 rounded-sm" style={{ background: pct >= 1 ? 'var(--color-ok)' : pct > 0 ? `color-mix(in srgb, var(--accent) ${Math.round(pct * 100)}%, #1c232b)` : '#1c232b' }} />
      })}
    </div>
  )
}

export function Goals() {
  const { goals, add, update, remove } = useStore()
  const [creating, setCreating] = useState(false)
  const [title, setTitle] = useState('')
  const [period, setPeriod] = useState<GoalPeriod>('diaria')
  const [target, setTarget] = useState(1)
  const [unit, setUnit] = useState('')
  const [showArchived, setShowArchived] = useState(false)

  const active = goals.filter((g) => !!g.archived === showArchived)
  const change = (g: Goal, d: number) => {
    const k = goalKey(g)
    update('goals', g.id, { progress: { ...g.progress, [k]: Math.max(0, Math.round(((g.progress[k] ?? 0) + d) * 100) / 100) } })
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    add('goals', { id: uid(), title: title.trim(), period, target: Math.max(1, target), unit: unit || undefined, progress: {}, createdAt: nowIso() })
    setTitle(''); setTarget(1); setUnit(''); setCreating(false)
  }
  const section = (p: GoalPeriod) => {
    const list = active.filter((g) => g.period === p)
    const done = list.filter((g) => goalPct(g) >= 100).length
    return (
      <Panel title={p === 'diaria' ? `Objetivos diarios · ${fmt(new Date(), "d MMM")}` : `Objetivos semanales · semana del ${fmt(parseYmd(weekKey()), 'd MMM')}`} icon={<Target size={14} />} blue={p === 'semanal'}>
        <div className="flex items-center gap-4 mb-4">
          <Ring value={list.length ? (done / list.length) * 100 : 0} size={84} stroke={6} label={`${done}/${list.length}`} color={p === 'semanal' ? 'var(--accent2)' : 'var(--accent)'} />
          <p className="text-sm text-steel-400">{list.length ? `Has cumplido ${done} de ${list.length} objetivos ${p === 'diaria' ? 'de hoy' : 'de esta semana'}.` : 'Sin objetivos.'} El progreso se reinicia cada {p === 'diaria' ? 'día' : 'lunes'} y se guarda el historial.</p>
        </div>
        {list.length ? (
          <ul className="space-y-4">
            {list.map((g) => {
              const v = goalValue(g), pct = goalPct(g)
              const step = g.target >= 10 ? 1 : g.unit === 'h' ? 0.5 : 1
              return (
                <li key={g.id}>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <div className={`font-semibold truncate ${pct >= 100 ? 'text-ok' : 'text-steel-200'}`}>{g.title}</div>
                      <div className="text-[12px] text-steel-400 font-mono">{v} / {g.target}{g.unit ? ` ${g.unit}` : ''} · {pct}%</div>
                    </div>
                    <button className="btn btn-sm" onClick={() => change(g, -step)} aria-label="Restar"><Minus size={14} /></button>
                    <button className="btn btn-sm" onClick={() => change(g, step)} aria-label="Sumar"><Plus size={14} /></button>
                    <button className="btn btn-ghost btn-sm" onClick={() => update('goals', g.id, { archived: !g.archived })} aria-label={g.archived ? 'Restaurar' : 'Archivar'}>{g.archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}</button>
                    <ConfirmButton onConfirm={() => remove('goals', g.id)}><Trash2 size={14} /></ConfirmButton>
                  </div>
                  <Meter className="mt-1.5" value={pct} color={pct >= 100 ? 'var(--color-ok)' : p === 'semanal' ? 'var(--accent2)' : 'var(--accent)'} />
                  <History g={g} />
                </li>
              )
            })}
          </ul>
        ) : <Empty text={showArchived ? 'Sin objetivos archivados.' : 'Crea tu primer objetivo.'} />}
      </Panel>
    )
  }
  return (
    <div>
      <PageHeader title="Objetivos" subtitle="Seguimiento diario y semanal" actions={<>
        <button className="btn" onClick={() => setShowArchived(!showArchived)}>{showArchived ? 'Ver activos' : 'Ver archivados'}</button>
        <button className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={16} /> Nuevo objetivo</button>
      </>} />
      <div className="grid gap-4 xl:grid-cols-2">{section('diaria')}{section('semanal')}</div>
      <Modal open={creating} onClose={() => setCreating(false)} title="Nuevo objetivo">
        <form onSubmit={submit} className="space-y-4">
          <div><label className="label" htmlFor="g-t">Objetivo</label><input id="g-t" className="input" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ej. Estudiar 2 horas" required /></div>
          <div className="grid grid-cols-3 gap-3">
            <div><label className="label" htmlFor="g-p">Periodo</label><select id="g-p" className="input" value={period} onChange={(e) => setPeriod(e.target.value as GoalPeriod)}><option value="diaria">Diario</option><option value="semanal">Semanal</option></select></div>
            <div><label className="label" htmlFor="g-n">Meta</label><input id="g-n" type="number" min={1} className="input" value={target} onChange={(e) => setTarget(Number(e.target.value))} /></div>
            <div><label className="label" htmlFor="g-u">Unidad</label><input id="g-u" className="input" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="h, tareas…" /></div>
          </div>
          <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={() => setCreating(false)}>Cancelar</button><button className="btn btn-primary">Crear</button></div>
        </form>
      </Modal>
    </div>
  )
}
