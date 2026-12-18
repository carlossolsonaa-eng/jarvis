/**
 * Intérprete de instrucciones basado en reglas. Consulta y modifica los datos reales.
 */
import { addDays, addMinutes, differenceInMinutes, format, startOfDay, endOfDay, startOfWeek } from 'date-fns'
import { useStore, uid, nowIso, CATEGORIES } from '../store'
import { useGoogle, refreshEvents, createEvent } from '../google'
import {
  mergeEvents, eventsOn, eventsBetween, nextEvent, tasksForDay, completedOn, isOverdue, sortTasks, productivity,
  upcomingEvaluations, subjectProgress, studyRecommendations, buildStudyPlan, organizeWeek, weekStudyMinutes,
  goalValue, goalPct, freeSlots, type PlannedBlock,
} from '../logic'
import { ymd, todayKey, weekKey, fmt, cap, dayLabel, daysUntil, durationLabel, timeRange } from '../dates'
import type { CalEvent, ChatBlockItem, ChatSection, Task, Priority } from '../types'
import type { AssistantBrain, ChatReply } from './model'
import {
  norm, findDate, findTime, findDuration, findPriority, findCategory, cutSpans, applyTime, bestMatch, toNum,
} from './nlp'

// ---------- Estado de confirmaciones pendientes ----------
type Pending = { describe: string; run: () => ChatReply | Promise<ChatReply> }
let pending: Pending | null = null

const S = () => useStore.getState()
const allEvents = () => mergeEvents(useGoogle.getState().events, S().localEvents)

const prioTone = (p: Priority): ChatBlockItem['tone'] => (p === 'alta' ? 'red' : p === 'media' ? 'gold' : 'dim')
const taskItem = (t: Task): ChatBlockItem => ({
  label: t.title,
  meta: [
    t.dueDate ? dayLabel(t.dueDate) + (t.dueTime ? ` ${t.dueTime}` : '') : 'Sin fecha',
    t.category, `prioridad ${t.priority}`,
    t.subtasks.length ? `${t.subtasks.filter((s) => s.done).length}/${t.subtasks.length} subtareas` : '',
  ].filter(Boolean).join(' · '),
  tone: isOverdue(t) ? 'red' : prioTone(t.priority),
})
const eventItem = (e: CalEvent, withDay = false): ChatBlockItem => ({
  label: e.title,
  meta: [
    withDay ? dayLabel(ymd(e.start)) : '',
    timeRange(e.start, e.end, e.allDay),
    e.allDay ? '' : durationLabel(differenceInMinutes(e.end, e.start)),
    e.location ?? '',
    S().settings.importantEventIds.includes(e.id) ? '★ importante' : '',
  ].filter(Boolean).join(' · '),
  tone: S().settings.importantEventIds.includes(e.id) ? 'gold' : 'blue',
})

const sec = (title: string, items: ChatBlockItem[], empty?: string): ChatSection => ({ title, items, empty })

async function freshCalendar() {
  const g = useGoogle.getState()
  if (g.status === 'connected' && (!g.lastFetch || Date.now() - new Date(g.lastFetch).getTime() > 5 * 60000)) {
    await refreshEvents()
  }
}

function calendarNote(): string {
  const st = useGoogle.getState().status
  if (st === 'connected') return ''
  if (st === 'expired') return ' (La sesión de Google ha caducado: pulsa «Reconectar» para ver los eventos actualizados de Google Calendar.)'
  return ' (Google Calendar no está conectado: solo veo los eventos guardados en JARVIS.)'
}

// ---------- Rangos de consulta ----------
interface Range { from: Date; to: Date; label: string }
function parseRange(n: string): Range | null {
  const today = startOfDay(new Date())
  if (/\bpasado manana\b/.test(n)) return { from: addDays(today, 2), to: endOfDay(addDays(today, 2)), label: 'pasado mañana' }
  if (/(?<!(?:la|esta)\s)\bmanana\b/.test(n)) return { from: addDays(today, 1), to: endOfDay(addDays(today, 1)), label: 'mañana' }
  if (/\bhoy\b/.test(n)) return { from: today, to: endOfDay(today), label: 'hoy' }
  if (/\b(proxima semana|semana que viene)\b/.test(n)) {
    const s = addDays(startOfWeek(today, { weekStartsOn: 1 }), 7)
    return { from: s, to: endOfDay(addDays(s, 6)), label: 'la próxima semana' }
  }
  if (/\b(fin de semana|finde)\b/.test(n)) {
    const sat = addDays(startOfWeek(today, { weekStartsOn: 1 }), 5)
    return { from: sat < today ? today : sat, to: endOfDay(addDays(sat, 1)), label: 'el fin de semana' }
  }
  const nd = /\bproximos?\s+(\d+|dos|tres|cuatro|cinco|seis|siete|diez|quince|treinta)\s+dias\b/.exec(n)
  if (nd) { const k = toNum(nd[1]); return { from: today, to: endOfDay(addDays(today, k - 1)), label: `los próximos ${k} días` } }
  if (/\b(esta semana|semana|semanal)\b/.test(n)) {
    const s = startOfWeek(today, { weekStartsOn: 1 })
    return { from: today, to: endOfDay(addDays(s, 6)), label: 'esta semana' }
  }
  if (/\b(este mes|mes)\b/.test(n)) return { from: today, to: endOfDay(new Date(today.getFullYear(), today.getMonth() + 1, 0)), label: 'este mes' }
  const d = findDate(n)
  if (d) return { from: startOfDay(d.date), to: endOfDay(d.date), label: cap(fmt(d.date, "EEEE d 'de' MMMM")) }
  return null
}

// ---------- Respuestas de consulta ----------
function daySummary(day: Date, label: string): ChatReply {
  const key = ymd(day)
  const events = eventsOn(allEvents(), day)
  const tasks = tasksForDay(S().tasks, key)
  const isToday = key === todayKey()
  const overdue = isToday ? tasks.filter((t) => isOverdue(t)) : []
  const exams = upcomingEvaluations(S().evaluations, 60).filter((e) => e.date === key)
  const done = isToday ? completedOn(S().tasks, key) : []
  const rems = S().reminders.filter((r) => !r.done && ymd(new Date(r.at)) === key)
  const parts: string[] = []
  parts.push(events.length ? `${events.length} evento${events.length > 1 ? 's' : ''}` : 'ningún evento')
  parts.push(tasks.length ? `${tasks.length} tarea${tasks.length > 1 ? 's' : ''} pendiente${tasks.length > 1 ? 's' : ''}` : 'ninguna tarea pendiente')
  let text = `Para ${label} tienes ${parts.join(' y ')}.`
  if (overdue.length) text += ` Atención: ${overdue.length} ${overdue.length > 1 ? 'están atrasadas' : 'está atrasada'}.`
  if (exams.length) text += ` Hay ${exams.length} examen/entrega ese día.`
  if (isToday) {
    const p = productivity(S().tasks)
    if (p.total) text += ` Productividad actual: ${p.pct}%.`
    const study = studyRecommendations(S())[0]
    if (study) text += ` Sugerencia de estudio: ${study.subject.name}.`
  }
  text += calendarNote()
  const sections = [
    sec('Agenda', events.map((e) => eventItem(e)), 'Sin eventos'),
    sec('Tareas', tasks.map(taskItem), 'Nada pendiente'),
  ]
  if (exams.length) sections.push(sec('Exámenes y entregas', exams.map((e) => ({ label: e.title, meta: `${subjectName(e.subjectId)}${e.time ? ` · ${e.time}` : ''}`, tone: 'red' }))))
  if (rems.length) sections.push(sec('Recordatorios', rems.map((r) => ({ label: r.title, meta: format(new Date(r.at), 'HH:mm'), tone: 'blue' }))))
  if (done.length) sections.push(sec('Completadas hoy', done.map((t) => ({ label: t.title, tone: 'green' }))))
  return {
    text, sections,
    actions: isToday ? [{ label: 'Organizar mi semana', command: 'Organiza mi semana' }, { label: '¿Qué estudio hoy?', command: '¿Qué debería estudiar hoy?' }] : undefined,
  }
}

const subjectName = (id: string) => S().subjects.find((s) => s.id === id)?.name ?? '—'

function eventsReply(range: Range): ChatReply {
  const evs = eventsBetween(allEvents(), range.from, range.to)
  const multi = differenceInMinutes(range.to, range.from) > 24 * 60
  if (!evs.length) return { text: `No tienes eventos ${range.label}.${calendarNote()}` }
  const total = evs.filter((e) => !e.allDay).reduce((a, e) => a + differenceInMinutes(e.end, e.start), 0)
  if (!multi) return { text: `Tienes ${evs.length} evento(s) ${range.label}, ${durationLabel(total)} ocupados.${calendarNote()}`, sections: [sec('Eventos', evs.map((e) => eventItem(e)))] }
  const byDay = new Map<string, CalEvent[]>()
  for (const e of evs) { const k = ymd(e.start < range.from ? range.from : e.start); byDay.set(k, [...(byDay.get(k) ?? []), e]) }
  return {
    text: `Tienes ${evs.length} evento(s) ${range.label}, con ${durationLabel(total)} ocupados en total.${calendarNote()}`,
    sections: [...byDay.entries()].map(([k, list]) => sec(dayLabel(k), list.map((e) => eventItem(e)))),
  }
}

function nextEventReply(): ChatReply {
  const e = nextEvent(allEvents())
  if (!e) return { text: `No tienes eventos próximos.${calendarNote()}` }
  const mins = differenceInMinutes(e.start, new Date())
  const when = mins < 60 ? `en ${mins} minutos` : mins < 24 * 60 ? `en ${Math.floor(mins / 60)} h ${mins % 60} min` : dayLabel(ymd(e.start)).toLowerCase()
  return { text: `Tu próximo compromiso es «${e.title}», ${when}.${calendarNote()}`, sections: [sec('Próximo evento', [eventItem(e, true)])] }
}

function tasksReply(n: string): ChatReply {
  const range = parseRange(n)
  let tasks = S().tasks.filter((t) => !t.done)
  const cat = CATEGORIES.find((c) => n.includes(norm(c)))
  if (cat) tasks = tasks.filter((t) => t.category === cat)
  const pr = findPriority(n)
  if (pr) tasks = tasks.filter((t) => t.priority === pr.priority)
  if (/\bcompletad|\bhechas|\bterminad/.test(n)) {
    const k = range ? ymd(range.from) : todayKey()
    const done = completedOn(S().tasks, k)
    return { text: done.length ? `Has completado ${done.length} tarea(s) ${range?.label ?? 'hoy'}.` : `No has completado tareas ${range?.label ?? 'hoy'} todavía.`, sections: [sec('Completadas', done.map((t) => ({ label: t.title, meta: t.category, tone: 'green' })))] }
  }
  if (range) {
    const from = ymd(range.from), to = ymd(range.to)
    const isFromToday = from === todayKey()
    tasks = tasks.filter((t) => (t.dueDate && t.dueDate >= from && t.dueDate <= to) || (isFromToday && isOverdue(t)))
  }
  tasks = sortTasks(tasks)
  const label = [range?.label, cat ? `de ${cat}` : '', pr ? `de prioridad ${pr.priority}` : ''].filter(Boolean).join(' ')
  if (!tasks.length) return { text: `No tienes tareas pendientes${label ? ' ' + label : ''}. Buen trabajo.` }
  const overdue = tasks.filter((t) => isOverdue(t)).length
  return {
    text: `Tienes ${tasks.length} tarea(s) pendiente(s)${label ? ' ' + label : ''}${overdue ? `, ${overdue} atrasada(s)` : ''}.`,
    sections: [sec('Pendientes', tasks.slice(0, 25).map(taskItem))],
    actions: [{ label: 'Ver atrasadas', command: '¿Qué tareas tengo atrasadas?' }],
  }
}

function overdueReply(): ChatReply {
  const tasks = sortTasks(S().tasks.filter((t) => isOverdue(t)))
  if (!tasks.length) return { text: 'No tienes ninguna tarea atrasada. Todo bajo control.' }
  return {
    text: `Tienes ${tasks.length} tarea(s) atrasada(s). Te recomiendo empezar por las de prioridad alta o reprogramarlas.`,
    sections: [sec('Atrasadas', tasks.map((t) => ({ ...taskItem(t), meta: `venció ${dayLabel(t.dueDate!).toLowerCase()} · ${t.category} · ${t.priority}` })))],
    actions: [{ label: 'Pasar todas a hoy', command: 'Mueve las tareas atrasadas a hoy' }],
  }
}

function examsReply(n: string): ChatReply {
  let list = upcomingEvaluations(S().evaluations, 120)
  if (/\bentregas?\b/.test(n) && !/\bexamen/.test(n)) list = list.filter((e) => e.type === 'entrega')
  else if (/\bexamen/.test(n) && !/\bentregas?\b/.test(n)) list = list.filter((e) => e.type === 'examen')
  if (!list.length) return { text: 'No tienes exámenes ni entregas registrados próximamente. Puedes añadirlos en Estudios o escribiendo, por ejemplo, «Añade examen de Estadística el 20 de enero».' }
  const first = list[0]
  const d = daysUntil(first.date)
  return {
    text: `Tienes ${list.length} evaluación(es) próximas. La más cercana: «${first.title}» (${subjectName(first.subjectId)}) ${d === 0 ? 'hoy' : d === 1 ? 'mañana' : `en ${d} días`}.`,
    sections: [sec('Próximas evaluaciones', list.map((e) => {
      const k = daysUntil(e.date)
      return { label: `${e.type === 'examen' ? 'Examen' : 'Entrega'} · ${e.title}`, meta: `${subjectName(e.subjectId)} · ${dayLabel(e.date)}${e.time ? ` ${e.time}` : ''} · ${k === 0 ? 'hoy' : `faltan ${k} días`}`, tone: k <= 3 ? 'red' : k <= 7 ? 'gold' : 'blue' }
    }))],
  }
}

function subjectsReply(): ChatReply {
  const subs = S().subjects
  if (!subs.length) return { text: 'Aún no has añadido asignaturas. Ve a Estudios para crearlas.' }
  const pending = subs.filter((s) => subjectProgress(s) < 100)
  const items = subs
    .map((s) => ({ s, p: subjectProgress(s) }))
    .sort((a, b) => a.p - b.p)
    .map(({ s, p }) => {
      const left = s.topics.filter((t) => t.status !== 'estudiado').length
      const h = Math.round((weekStudyMinutes(S().sessions, s.id) / 60) * 10) / 10
      return { label: s.name, meta: `${p}% · ${left} tema(s) por estudiar · ${h}/${s.weeklyGoalHours} h esta semana`, tone: (p < 40 ? 'red' : p < 80 ? 'gold' : 'green') as ChatBlockItem['tone'] }
    })
  return {
    text: pending.length ? `Tienes ${pending.length} asignatura(s) con temario pendiente.` : '¡Has completado el temario de todas tus asignaturas!',
    sections: [sec('Asignaturas', items)],
    actions: [{ label: 'Plan de estudio semanal', command: 'Hazme un plan de estudio para esta semana' }],
  }
}

function studyTodayReply(): ChatReply {
  const recs = studyRecommendations(S())
  if (!recs.length) return { text: S().subjects.length ? 'No hay nada urgente: temario completado y sin exámenes cercanos. Puedes repasar lo que prefieras.' : 'Aún no has añadido asignaturas. Créalas en Estudios y podré recomendarte qué estudiar.' }
  const slots = freeSlots(allEvents(), new Date(), S().settings, 45)
  const top = recs.slice(0, 3)
  const best = top[0]
  const topic = best.subject.topics.find((t) => t.status === 'estudiando') ?? best.subject.topics.find((t) => t.status === 'pendiente')
  let text = `Hoy te recomiendo estudiar ${best.subject.name}${topic ? `, en concreto «${topic.title}»` : ''}. Motivo: ${best.reasons.join(', ')}.`
  text += slots.length ? ` Tienes ${slots.length} hueco(s) libre(s) hoy en tu calendario.` : ' No veo huecos libres hoy dentro de tu horario; quizá convenga un repaso corto.'
  return {
    text,
    sections: [
      sec('Prioridad de estudio', top.map((r, i) => ({ label: `${i + 1}. ${r.subject.name}`, meta: r.reasons.join(' · '), tone: i === 0 ? 'gold' : 'blue' }))),
      sec('Huecos libres hoy', slots.map((s) => ({ label: `${format(s.start, 'HH:mm')}–${format(s.end, 'HH:mm')}`, meta: durationLabel(differenceInMinutes(s.end, s.start)), tone: 'green' })), 'Sin huecos en tu horario de trabajo'),
    ],
  }
}

function studyPlanReply(): ChatReply {
  const plan = buildStudyPlan(S(), allEvents(), S().settings, 7)
  if (!plan.length) return { text: S().subjects.length ? 'No he podido generar bloques: o no hay asignaturas con trabajo pendiente o no hay huecos libres en tu horario (Configuración › Horario).' : 'Primero añade tus asignaturas en Estudios.' }
  const byDay = new Map<string, PlannedBlock[]>()
  for (const b of plan) byDay.set(b.date, [...(byDay.get(b.date) ?? []), b])
  const totalMin = plan.reduce((a, b) => a + differenceInMinutes(b.end, b.start), 0)
  pending = {
    describe: 'guardar el plan de estudio',
    run: () => {
      for (const b of plan) {
        S().add('sessions', {
          id: uid(), subjectId: b.subject.id, date: b.date, time: format(b.start, 'HH:mm'),
          minutes: differenceInMinutes(b.end, b.start), planned: true,
          topicId: b.subject.topics.find((t) => t.title === b.topic)?.id, notes: 'Plan generado por JARVIS',
        })
      }
      return { text: `Hecho. He guardado ${plan.length} sesiones de estudio planificadas. Las verás en Estudios › Sesiones y podrás marcarlas como realizadas.` }
    },
  }
  return {
    text: `Te propongo ${plan.length} bloques de estudio (${durationLabel(totalMin)}) en los huecos libres de tu calendario, priorizando exámenes cercanos y temario pendiente.${calendarNote()} ¿Lo guardo?`,
    sections: [...byDay.entries()].map(([k, blocks]) => sec(dayLabel(k), blocks.map((b) => ({
      label: `${format(b.start, 'HH:mm')}–${format(b.end, 'HH:mm')} · ${b.subject.name}`, meta: [b.topic, b.reason].filter(Boolean).join(' · '), tone: 'gold' as const,
    })))),
    actions: [{ label: 'Sí, guardar plan', command: 'sí' }, { label: 'No', command: 'no' }],
  }
}

function organizeReply(): ChatReply {
  const { plans, suggestions } = organizeWeek(S().tasks, allEvents(), S().settings, 7)
  const sections = plans.map((p) => sec(
    `${dayLabel(p.key)} · ${durationLabel(p.freeMinutes)} libres`,
    [
      ...p.events.map((e) => ({ label: `${e.allDay ? 'Todo el día' : format(e.start, 'HH:mm')} · ${e.title}`, tone: 'blue' as const })),
      ...p.tasks.map((t) => ({ label: t.title, meta: `${t.priority}${t.dueDate ? '' : ' · propuesta'}${isOverdue(t) ? ' · atrasada' : ''}`, tone: isOverdue(t) ? 'red' as const : prioTone(t.priority) })),
    ],
    'Día libre',
  ))
  const overdue = S().tasks.filter((t) => isOverdue(t)).length
  let text = `Esta es tu semana organizada según tu calendario. He colocado las tareas con fecha en su día${overdue ? (overdue === 1 ? ', la atrasada en hoy' : `, las ${overdue} atrasadas en hoy`) : ''}`
  if (suggestions.length) {
    text += ` y te propongo fechas para ${suggestions.length} tarea(s) sin fecha en los días con más tiempo libre. ¿Aplico esas fechas?`
    pending = {
      describe: 'asignar fechas a las tareas sin fecha',
      run: () => {
        for (const s of suggestions) S().update('tasks', s.task.id, { dueDate: s.key })
        return { text: `Hecho. He asignado fecha a ${suggestions.length} tarea(s).` }
      },
    }
  } else text += '.'
  return {
    text: text + calendarNote(), sections,
    actions: suggestions.length ? [{ label: 'Sí, aplicar fechas', command: 'sí' }, { label: 'No', command: 'no' }] : undefined,
  }
}

function productivityReply(): ChatReply {
  const p = productivity(S().tasks)
  const week = Array.from({ length: 7 }, (_, i) => completedOn(S().tasks, ymd(addDays(new Date(), -i))).length).reduce((a, b) => a + b, 0)
  const studyMin = weekStudyMinutes(S().sessions)
  const pendingAll = S().tasks.filter((t) => !t.done).length
  return {
    text: `Hoy llevas un ${p.pct}% de productividad (${p.done} completadas de ${p.total} previstas). En los últimos 7 días has completado ${week} tareas y esta semana has estudiado ${durationLabel(studyMin)}.`,
    sections: [sec('Resumen', [
      { label: 'Completadas hoy', meta: String(p.done), tone: 'green' },
      { label: 'Pendientes totales', meta: String(pendingAll), tone: 'gold' },
      { label: 'Atrasadas', meta: String(S().tasks.filter((t) => isOverdue(t)).length), tone: 'red' },
      { label: 'Estudio esta semana', meta: durationLabel(studyMin), tone: 'blue' },
    ])],
  }
}

function goalsReply(): ChatReply {
  const goals = S().goals.filter((g) => !g.archived)
  if (!goals.length) return { text: 'No tienes objetivos activos. Prueba: «Añade objetivo semanal: leer 3 capítulos».' }
  const item = (g: typeof goals[number]): ChatBlockItem => ({ label: g.title, meta: `${goalValue(g)}/${g.target}${g.unit ? ' ' + g.unit : ''} · ${goalPct(g)}%`, tone: goalPct(g) >= 100 ? 'green' : 'gold' })
  const daily = goals.filter((g) => g.period === 'diaria'), weekly = goals.filter((g) => g.period === 'semanal')
  const done = goals.filter((g) => goalPct(g) >= 100).length
  return { text: `Has cumplido ${done} de ${goals.length} objetivos del periodo actual.`, sections: [sec('Diarios', daily.map(item), 'Sin objetivos diarios'), sec('Semanales', weekly.map(item), 'Sin objetivos semanales')] }
}

function notesSearchReply(q: string): ChatReply {
  const nq = norm(q)
  const res = S().notes.filter((n) => norm(n.title + ' ' + n.content + ' ' + n.tags.join(' ')).includes(nq))
  if (!res.length) return { text: `No he encontrado notas que contengan «${q}».` }
  return { text: `He encontrado ${res.length} nota(s) con «${q}».`, sections: [sec('Notas', res.slice(0, 10).map((n) => ({ label: n.title, meta: n.content.slice(0, 80), tone: 'blue' })))] }
}

// ---------- Acciones ----------
function parseTaskLike(original: string, n: string, triggerEnd: number) {
  const date = findDate(n)
  const time = findTime(n)
  const prio = findPriority(n)
  const cat = findCategory(n, CATEGORIES, S().subjects.map((s) => s.name))
  const trigger = { start: 0, end: triggerEnd }
  const title = cutSpans(original, [trigger, date, time, prio, cat.span])
  return { date, time, prio, cat, title }
}

function addTask(original: string, n: string, triggerEnd: number): ChatReply {
  const { date, time, prio, cat, title } = parseTaskLike(original, n, triggerEnd)
  if (!title) return { text: 'Necesito saber qué tarea añadir. Ejemplo: «Añade estudiar estadística mañana a las 10».' }
  let dueDate = date ? ymd(date.date) : undefined
  if (!dueDate && time) dueDate = todayKey()
  const subject = S().subjects.find((s) => norm(title).includes(norm(s.name)))
  const task: Task = {
    id: uid(), title, priority: prio?.priority ?? 'media', category: cat.category ?? 'Otros', dueDate,
    dueTime: time ? `${String(time.h).padStart(2, '0')}:${String(time.m).padStart(2, '0')}` : undefined,
    done: false, createdAt: nowIso(), subtasks: [], subjectId: subject?.id,
  }
  S().add('tasks', task)
  return {
    text: `Tarea guardada: «${task.title}»${dueDate ? ` para ${dayLabel(dueDate).toLowerCase()}` : ' sin fecha'}${task.dueTime ? ` a las ${task.dueTime}` : ''}, categoría ${task.category}, prioridad ${task.priority}.`,
    sections: [sec('Nueva tarea', [taskItem(task)])],
    actions: [{ label: 'Deshacer', command: `elimina la tarea ${task.title}` }],
  }
}

function addReminder(original: string, n: string, triggerEnd: number): ChatReply {
  const { date, time, title } = parseTaskLike(original, n, triggerEnd)
  if (!title) return { text: 'Indica qué debo recordarte. Ejemplo: «Recuérdame pagar el alquiler el viernes a las 9».' }
  let at = date ? date.date : new Date()
  if (time) at = applyTime(startOfDay(at), time)
  else if (date) at = applyTime(startOfDay(at), { h: 9, m: 0 })
  else at = addMinutes(new Date(), 60)
  // "a las 8" sin fecha y ya pasada → mañana
  if (!date && time && at < new Date()) at = addDays(at, 1)
  S().add('reminders', { id: uid(), title, at: at.toISOString(), done: false })
  return { text: `Recordatorio creado: «${title}» el ${fmt(at, "EEEE d 'de' MMMM 'a las' HH:mm")}.${S().settings.notifications.browser ? '' : ' Activa las notificaciones del navegador en Configuración para recibir el aviso.'}` }
}

async function addEvent(original: string, n: string, triggerEnd: number): Promise<ChatReply> {
  const date = findDate(n), time = findTime(n), dur = findDuration(n)
  const title = cutSpans(original, [{ start: 0, end: triggerEnd }, date, time, dur])
  if (!title) return { text: 'Dime el título del evento. Ejemplo: «Crea un evento reunión con Ana el jueves de 10 a 11».' }
  const day = date ? date.date : startOfDay(new Date())
  if (!time) {
    const r = await createEvent({ title, start: startOfDay(day), end: addDays(startOfDay(day), 1), allDay: true })
    return { text: `Evento de día completo creado: «${title}» el ${fmt(day, "EEEE d 'de' MMMM")}${r.source === 'google' ? ' en Google Calendar' : ' en JARVIS (Google no está conectado)'}.` }
  }
  const start = applyTime(startOfDay(day), time)
  const end = time.endH !== undefined ? applyTime(startOfDay(day), { h: time.endH, m: time.endM ?? 0 }) : addMinutes(start, dur?.minutes ?? 60)
  try {
    const r = await createEvent({ title, start, end, allDay: false })
    return { text: `Evento creado${r.source === 'google' ? ' en Google Calendar' : ' en JARVIS (Google no está conectado)'}: «${title}», ${fmt(start, "EEEE d 'de' MMMM, HH:mm")}–${format(end, 'HH:mm')}.` }
  } catch (e) {
    return { text: `No he podido crear el evento en Google Calendar: ${(e as Error).message}` }
  }
}

function addNote(original: string, n: string, triggerEnd: number): ChatReply {
  let body = original.slice(triggerEnd).replace(/^[\s:,-]+/, '').trim()
  if (!body) return { text: 'Indica el contenido. Ejemplo: «Anota: comprar el libro de Econometría».' }
  void n
  const title = body.split(/[.\n]/)[0].slice(0, 60)
  body = body.charAt(0).toUpperCase() + body.slice(1)
  S().add('notes', { id: uid(), title: title.charAt(0).toUpperCase() + title.slice(1), content: body, folder: 'General', tags: [], pinned: false, createdAt: nowIso(), updatedAt: nowIso() })
  return { text: `Nota guardada: «${title}». La tienes en Notas.` }
}

function addGoal(original: string, n: string, triggerEnd: number): ChatReply {
  const period = /\bsemanal|\bsemana\b/.test(n.slice(0, triggerEnd + 20)) ? 'semanal' : 'diaria'
  let title = cutSpans(original, [{ start: 0, end: triggerEnd }])
  title = title.replace(/^(semanal|diario|diaria)\s*[:,-]?\s*/i, '').replace(/^(para\s+)?(esta|la)\s+semana\s*[:,-]?\s*/i, '').trim()
  if (!title) return { text: 'Indica el objetivo. Ejemplo: «Añade objetivo semanal: leer 3 capítulos».' }
  const num = /(\d+)\s*(horas?|h|tareas?|capitulos?|cap|paginas?|km|veces|ejercicios?)?/.exec(norm(title))
  const target = num ? Number(num[1]) : 1
  const unit = num?.[2]?.replace(/s$/, '')
  title = title.charAt(0).toUpperCase() + title.slice(1)
  S().add('goals', { id: uid(), title, period, target, unit, progress: {}, createdAt: nowIso() })
  return { text: `Objetivo ${period} creado: «${title}» (meta: ${target}${unit ? ' ' + unit : ''}). Puedes registrar el progreso en Objetivos.` }
}

function addEvaluation(original: string, n: string, triggerEnd: number): ChatReply {
  const type = /\bentrega/.test(n.slice(0, triggerEnd + 12)) ? 'entrega' : 'examen'
  const date = findDate(n)
  const time = findTime(n)
  if (!date) return { text: `¿Para qué fecha es ${type === 'examen' ? 'el examen' : 'la entrega'}? Ejemplo: «Añade examen de Estadística el 20 de enero».` }
  const subj = S().subjects.map((s) => ({ s, i: n.indexOf(norm(s.name)) })).filter((x) => x.i >= 0).sort((a, b) => a.i - b.i)[0]?.s
  if (!subj) return { text: `No reconozco la asignatura. Tus asignaturas: ${S().subjects.map((s) => s.name).join(', ') || 'ninguna'}. Créala primero en Estudios.` }
  let title = cutSpans(original, [{ start: 0, end: triggerEnd }, date, time])
  if (!title || norm(title).replace(/^(de|del)\s+/, '') === norm(subj.name)) title = `${type === 'examen' ? 'Examen' : 'Entrega'} de ${subj.name}`
  S().add('evaluations', { id: uid(), subjectId: subj.id, type, title, date: ymd(date.date), time: time ? `${String(time.h).padStart(2, '0')}:${String(time.m).padStart(2, '0')}` : undefined })
  return { text: `${type === 'examen' ? 'Examen' : 'Entrega'} registrado: «${title}» el ${fmt(date.date, "EEEE d 'de' MMMM")} (${daysUntil(ymd(date.date))} días).` }
}

function logStudy(n: string): ChatReply {
  const dur = findDuration(n)
  if (!dur) return { text: 'Indica cuánto has estudiado. Ejemplo: «He estudiado 2 horas de Estadística».' }
  const subj = S().subjects.find((s) => n.includes(norm(s.name)))
  if (!subj) return { text: `¿De qué asignatura? Tus asignaturas: ${S().subjects.map((s) => s.name).join(', ') || 'ninguna'}.` }
  const date = findDate(n)
  S().add('sessions', { id: uid(), subjectId: subj.id, date: date ? ymd(date.date) : todayKey(), minutes: dur.minutes, planned: false })
  const week = weekStudyMinutes(S().sessions, subj.id)
  return { text: `Registradas ${durationLabel(dur.minutes)} de ${subj.name}. Esta semana llevas ${durationLabel(week)} de ${subj.weeklyGoalHours} h objetivo.` }
}

function findTasks(query: string, onlyPending = true) {
  const pool = S().tasks.filter((t) => !onlyPending || !t.done)
  return bestMatch(query, pool, (t) => t.title)
}

function completeTask(original: string, triggerEnd: number): ChatReply {
  const q = cutSpans(original, [{ start: 0, end: triggerEnd }]).replace(/^(la\s+)?tarea\s+/i, '').replace(/\s+como\s+(hecha|completada|terminada)$/i, '')
  if (!q) return { text: 'Indica qué tarea completar. Ejemplo: «Completa la tarea llamar al dentista».' }
  const m = findTasks(q)
  if (!m.length) return { text: `No encuentro ninguna tarea pendiente parecida a «${q}».` }
  if (m.length > 1 && m[0].score - m[1].score < 0.1) {
    return { text: 'Hay varias tareas parecidas. ¿Cuál quieres completar?', actions: m.slice(0, 4).map((x) => ({ label: x.it.title, command: `completa la tarea ${x.it.title}` })) }
  }
  const t = m[0].it
  S().toggleTask(t.id)
  const p = productivity(S().tasks)
  return { text: `Marcada como completada: «${t.title}». Productividad de hoy: ${p.pct}%.`, actions: [{ label: 'Deshacer', command: `reabre la tarea ${t.title}` }] }
}

function reopenTask(original: string, triggerEnd: number): ChatReply {
  const q = cutSpans(original, [{ start: 0, end: triggerEnd }]).replace(/^(la\s+)?tarea\s+/i, '')
  const m = bestMatch(q, S().tasks.filter((t) => t.done), (t) => t.title)
  if (!m.length) return { text: `No encuentro ninguna tarea completada parecida a «${q}».` }
  S().toggleTask(m[0].it.id)
  return { text: `He vuelto a marcar como pendiente «${m[0].it.title}».` }
}

function deleteTask(original: string, triggerEnd: number): ChatReply {
  const q = cutSpans(original, [{ start: 0, end: triggerEnd }]).replace(/^(la\s+)?tarea\s+/i, '')
  if (!q) return { text: 'Indica qué tarea eliminar.' }
  const m = findTasks(q, false)
  if (!m.length) return { text: `No encuentro ninguna tarea parecida a «${q}».` }
  if (m.length > 1 && m[0].score - m[1].score < 0.1 && m[0].score < 1) {
    return { text: 'Hay varias tareas parecidas. ¿Cuál quieres eliminar?', actions: m.slice(0, 4).map((x) => ({ label: x.it.title, command: `elimina la tarea ${x.it.title}` })) }
  }
  const t = m[0].it
  pending = {
    describe: `eliminar «${t.title}»`,
    run: () => { S().remove('tasks', t.id); return { text: `Tarea «${t.title}» eliminada.` } },
  }
  return { text: `¿Confirmas que quieres eliminar la tarea «${t.title}»? Esta acción no se puede deshacer.`, actions: [{ label: 'Sí, eliminar', command: 'sí' }, { label: 'Cancelar', command: 'no' }] }
}

function moveOverdueToToday(): ChatReply {
  const list = S().tasks.filter((t) => isOverdue(t))
  if (!list.length) return { text: 'No hay tareas atrasadas que mover.' }
  for (const t of list) S().update('tasks', t.id, { dueDate: todayKey() })
  return { text: `He movido ${list.length} tarea(s) atrasada(s) a hoy.` }
}

function help(): ChatReply {
  return {
    text: 'Funciono con un intérprete de instrucciones por reglas (sin IA de pago): entiendo frases concretas sobre tus datos y ejecuto acciones. Algunos ejemplos:',
    sections: [
      sec('Consultar', [
        { label: '¿Qué tengo que hacer hoy?' }, { label: '¿Qué eventos tengo esta semana?' }, { label: 'Resume mis compromisos de mañana' },
        { label: '¿Qué tareas tengo atrasadas?' }, { label: '¿Qué exámenes tengo próximamente?' }, { label: '¿Qué asignaturas tengo pendientes?' },
        { label: '¿Cómo va mi productividad?' }, { label: 'Busca en mis notas TFG' },
      ]),
      sec('Planificar', [{ label: 'Organiza mi semana' }, { label: 'Hazme un plan de estudio para esta semana' }, { label: '¿Qué debería estudiar hoy?' }]),
      sec('Crear y modificar', [
        { label: 'Añade estudiar estadística mañana a las 10' }, { label: 'Añade tarea urgente enviar informe el viernes' },
        { label: 'Recuérdame llamar a mamá a las 8 de la tarde' }, { label: 'Crea un evento reunión de equipo el jueves de 10 a 11' },
        { label: 'Añade examen de Estadística el 20 de enero' }, { label: 'He estudiado 2 horas de Estadística' },
        { label: 'Completa la tarea llamar al dentista' }, { label: 'Elimina la tarea comprar material' },
        { label: 'Anota: idea para el proyecto…' }, { label: 'Añade objetivo semanal: leer 3 capítulos' },
      ]),
    ],
  }
}

// ---------- Enrutador de intenciones ----------
export async function interpret(input: string): Promise<ChatReply> {
  const original = input.trim().replace(/[¿?¡!]+/g, (m) => ' '.repeat(m.length))
  const n = norm(original)
  const t = n.trim()
  const name = S().settings.userName

  // Confirmaciones
  if (pending && /^(si|sí|vale|ok|confirmo|confirmar|adelante|hazlo|claro|de acuerdo|si, .*)\s*$/.test(t)) {
    const p = pending; pending = null
    return await p.run()
  }
  if (pending && /^(no|cancela|cancelar|mejor no|nada)\s*$/.test(t)) {
    const p = pending; pending = null
    return { text: `De acuerdo, no voy a ${p.describe}.` }
  }
  pending = null

  if (!t) return { text: 'Escribe una instrucción. Escribe «ayuda» para ver ejemplos.' }
  if (/^(ayuda|help|comandos|que puedes hacer|que sabes hacer|como funcionas)\b/.test(t)) return help()
  if (/^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey)\b/.test(t) && t.split(/\s+/).length <= 4) {
    const base = daySummary(new Date(), 'hoy')
    return { ...base, text: `Hola${name ? `, ${name}` : ''}. ${base.text}` }
  }
  if (/^(gracias|muchas gracias|genial|perfecto)\b/.test(t)) return { text: 'A tu disposición.' }
  if (/\bque hora es\b/.test(t)) return { text: `Son las ${format(new Date(), 'HH:mm')}.` }
  if (/\bque dia es\b|\bque fecha es\b/.test(t)) return { text: `Hoy es ${fmt(new Date(), "EEEE d 'de' MMMM 'de' yyyy")}.` }

  // --- Acciones de creación ---
  let m: RegExpExecArray | null
  if ((m = /^(?:por favor\s+)?(?:recuerdame|recordatorio(?:\s+para)?|crea(?:r)? un recordatorio(?:\s+para)?|ponme un recordatorio(?:\s+para)?)\s+(?:que\s+)?/.exec(t))) return addReminder(original.trimStart(), n.trimStart(), m[0].length)
  if ((m = /^(?:por favor\s+)?(?:anota(?:me)?|apunta en (?:mis )?notas|(?:crea|anade|agrega|nueva|toma)(?:r)? (?:una )?nota)\s*:?\s*/.exec(t))) return addNote(original.trimStart(), n.trimStart(), m[0].length)
  if ((m = /^(?:por favor\s+)?(?:crea|anade|agrega|programa|agenda|pon|nuevo)(?:me)?\s+(?:un\s+|una\s+)?(?:evento|reunion|cita|quedada)(?:\s+(?:llamad[oa]|de|con))?\s*:?\s*/.exec(t))) {
    const keepWord = /(reunion|cita|quedada)/.exec(m[0])
    // "crea una reunión con Ana" → el título conserva "Reunión"
    if (keepWord) {
      const idx = t.indexOf(keepWord[1])
      return addEvent(original.trimStart(), n.trimStart(), idx)
    }
    return addEvent(original.trimStart(), n.trimStart(), m[0].length)
  }
  if ((m = /^(?:por favor\s+)?(?:crea|anade|agrega|nuevo|pon|ponme)\s+(?:un\s+)?(?:objetivo|meta)(?:\s+(?:semanal|diari[oa]))?\s*:?\s*/.exec(t))) return addGoal(original.trimStart(), n.trimStart(), m[0].length)
  if ((m = /^(?:por favor\s+)?(?:anade|agrega|registra|apunta|crea|nuevo|nueva)\s+(?:un\s+|una\s+|el\s+|la\s+)?(?:examen|entrega)\s*/.exec(t))) return addEvaluation(original.trimStart(), n.trimStart(), m[0].length)
  if ((m = /^(?:he estudiado|estudie|registra(?:r)?\s+(?:una\s+)?sesion(?:\s+de\s+estudio)?(?:\s+de)?)\s+/.exec(t))) return logStudy(t)
  if (/\b(mueve|pasa|traslada)\s+(?:todas\s+)?las\s+(?:tareas\s+)?atrasadas\b/.test(t)) return moveOverdueToToday()
  if ((m = /^(?:por favor\s+)?(?:marca(?:r)?(?:\s+como\s+(?:hecha|completada))?|completa(?:r)?|termina(?:r)?|he terminado|he hecho|he completado|tacha(?:r)?|hecho:?)\s+/.exec(t))) return completeTask(original.trimStart(), m[0].length)
  if ((m = /^(?:reabre|desmarca|reactiva)\s+/.exec(t))) return reopenTask(original.trimStart(), m[0].length)
  if ((m = /^(?:por favor\s+)?(?:elimina(?:r)?|borra(?:r)?|quita(?:r)?|suprime)\s+/.exec(t))) return deleteTask(original.trimStart(), m[0].length)
  if ((m = /^(?:por favor\s+)?(?:anade(?:me)?|agrega(?:me)?|crea(?:me)?|apunta(?:me)?|pon(?:me)?|nueva|tengo que|debo)\s+(?:una\s+|la\s+)?(?:nueva\s+)?(?:tarea\s*(?:de|para|:)?\s*)?/.exec(t))) {
    return addTask(original.trimStart(), n.trimStart(), m[0].length)
  }

  // --- Consultas ---
  if (/\b(atrasad|vencid|retrasad|caducad)/.test(t)) return overdueReply()
  if (/\b(plan de estudio|plan de estudios|planifica(?:me)?\s+(?:el|mi)\s+estudio|planificacion de estudio|horario de estudio)\b/.test(t)) return studyPlanReply()
  if (/\b(que|cual)\s+(?:deberia|debo|tengo que|me toca|puedo)\s+estudiar\b|\bque estudio\b|\brecomienda.*estudi/.test(t)) return studyTodayReply()
  if (/\b(organiza(?:me)?|planifica(?:me)?|ordena(?:me)?)\b.*\b(semana|tareas|dia)\b/.test(t)) return organizeReply()
  if (/\b(examen|examenes|entregas?|evaluacion(?:es)?|parcial(?:es)?)\b/.test(t)) return examsReply(t)
  if (/\b(asignaturas?|temario|como voy con (?:la )?(?:universidad|uni|estudios|carrera))\b/.test(t)) return subjectsReply()
  if (/\b(productividad|estadisticas|rendimiento|como voy|progreso general)\b/.test(t)) return productivityReply()
  if (/\b(objetivos?|metas?)\b/.test(t)) return goalsReply()
  if ((m = /\b(?:busca(?:r)?|encuentra)\s+(?:en\s+)?(?:mis\s+)?notas?\s+(?:sobre\s+|de\s+|con\s+)?(.+)$/.exec(t)) || (m = /\bnotas?\s+sobre\s+(.+)$/.exec(t))) return notesSearchReply(original.slice(original.length - m[1].length).trim())
  if (/\b(proximo|siguiente)\s+(evento|compromiso|reunion|cita)\b/.test(t)) { await freshCalendar(); return nextEventReply() }
  if (/\b(eventos?|compromisos?|reuniones|reunion|citas?|agenda|calendario|clases)\b/.test(t)) {
    await freshCalendar()
    if (/\b(resume|resumen|resumeme)\b/.test(t)) {
      const r = parseRange(t)
      if (r && differenceInMinutes(r.to, r.from) <= 24 * 60) return daySummary(r.from, r.label)
    }
    return eventsReply(parseRange(t) ?? { from: new Date(), to: endOfDay(addDays(new Date(), 6)), label: 'en los próximos 7 días' })
  }
  if (/\btareas?\b|\bpendientes?\b|\bpor hacer\b|\bcompletad/.test(t)) return tasksReply(t)
  if (/\b(que tengo|que hay|que me toca|mi dia|mi jornada|resumen|resume|resumeme|agenda de|planes)\b/.test(t)) {
    await freshCalendar()
    const r = parseRange(t)
    if (r && differenceInMinutes(r.to, r.from) > 24 * 60) return eventsReply(r)
    return daySummary(r?.from ?? new Date(), r?.label ?? 'hoy')
  }

  return {
    text: `No he entendido «${input.trim()}». No soy un modelo de IA: interpreto instrucciones concretas. Prueba con una de estas o escribe «ayuda».`,
    actions: [
      { label: '¿Qué tengo que hacer hoy?', command: '¿Qué tengo que hacer hoy?' },
      { label: 'Eventos de esta semana', command: '¿Qué eventos tengo esta semana?' },
      { label: 'Ayuda', command: 'ayuda' },
    ],
  }
}

export const rulesBrain: AssistantBrain = {
  id: 'rules',
  label: 'Intérprete por reglas (local, gratuito)',
  remote: false,
  handle: (input) => interpret(input),
}

/** Resumen textual del día (usado por el dashboard). */
export function dailyBriefing(): string {
  return daySummary(new Date(), 'hoy').text
}

export { weekKey }
