/** Lógica derivada: agenda, productividad, planificación de estudio y avisos. */
import { addDays, addMinutes, differenceInMinutes, isSameDay, startOfDay } from 'date-fns'
import type { CalEvent, Task, Subject, Evaluation, StudySession, Goal, Reminder, Settings } from './types'
import type { UserData } from './store'
import { ymd, todayKey, weekKey, parseYmd, hmToMin, daysUntil, weekDays } from './dates'

export const PRIORITY_WEIGHT = { alta: 3, media: 2, baja: 1 } as const

export function mergeEvents(google: CalEvent[], local: UserData['localEvents']): CalEvent[] {
  const l: CalEvent[] = local.map((e) => ({
    id: e.id, source: 'local', title: e.title, start: new Date(e.start), end: new Date(e.end),
    allDay: e.allDay, description: e.description, location: e.location,
  }))
  return [...google, ...l].sort((a, b) => a.start.getTime() - b.start.getTime())
}

export function eventsOn(events: CalEvent[], day: Date) {
  const s = startOfDay(day)
  const e = addDays(s, 1)
  return events.filter((ev) => ev.start < e && ev.end > s)
}

export function eventsBetween(events: CalEvent[], from: Date, to: Date) {
  return events.filter((ev) => ev.start < to && ev.end > from)
}

export function nextEvent(events: CalEvent[], now = new Date()) {
  return events.find((e) => !e.allDay && e.start > now) ?? events.find((e) => e.start > now)
}

export function currentEvent(events: CalEvent[], now = new Date()) {
  return events.find((e) => !e.allDay && e.start <= now && e.end > now)
}

export const isOverdue = (t: Task, today = todayKey()) => !t.done && !!t.dueDate && t.dueDate < today

export function sortTasks(tasks: Task[]) {
  return [...tasks].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1
    const ad = a.dueDate ?? '9999', bd = b.dueDate ?? '9999'
    if (ad !== bd) return ad < bd ? -1 : 1
    const pw = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority]
    if (pw) return pw
    return (a.dueTime ?? '99') < (b.dueTime ?? '99') ? -1 : 1
  })
}

/** Tareas relevantes para un día: vencen ese día (o atrasadas si es hoy). */
export function tasksForDay(tasks: Task[], key: string) {
  const today = todayKey()
  return sortTasks(tasks.filter((t) => !t.done && (t.dueDate === key || (key === today && isOverdue(t, today)))))
}

export function completedOn(tasks: Task[], key: string) {
  return tasks.filter((t) => t.done && t.completedAt && ymd(new Date(t.completedAt)) === key)
}

/** % productividad de hoy = completadas hoy / (completadas hoy + pendientes para hoy y atrasadas). */
export function productivity(tasks: Task[], key = todayKey()) {
  const done = completedOn(tasks, key).length
  const pending = tasks.filter((t) => !t.done && t.dueDate && t.dueDate <= key).length
  const total = done + pending
  return { done, pending, total, pct: total ? Math.round((done / total) * 100) : 0 }
}

export function weeklyCompletion(tasks: Task[], days = 7) {
  return Array.from({ length: days }, (_, i) => {
    const d = addDays(new Date(), i - days + 1)
    const k = ymd(d)
    return { key: k, date: d, value: completedOn(tasks, k).length }
  })
}

// ---------- Estudios ----------
export function subjectProgress(s: Subject) {
  if (!s.topics.length) return 0
  const score = s.topics.reduce((acc, t) => acc + (t.status === 'estudiado' ? 1 : t.status === 'estudiando' ? 0.5 : 0), 0)
  return Math.round((score / s.topics.length) * 100)
}

export function studyMinutes(sessions: StudySession[], from: string, to: string, subjectId?: string) {
  return sessions
    .filter((s) => !s.planned && s.date >= from && s.date <= to && (!subjectId || s.subjectId === subjectId))
    .reduce((a, s) => a + s.minutes, 0)
}

export function weekStudyMinutes(sessions: StudySession[], subjectId?: string) {
  const days = weekDays()
  return studyMinutes(sessions, ymd(days[0]), ymd(days[6]), subjectId)
}

export function dailyStudy(sessions: StudySession[], days = 7) {
  return Array.from({ length: days }, (_, i) => {
    const d = addDays(new Date(), i - days + 1)
    const k = ymd(d)
    return { key: k, date: d, value: studyMinutes(sessions, k, k) }
  })
}

export function upcomingEvaluations(evals: Evaluation[], withinDays = 60) {
  const today = todayKey()
  return evals
    .filter((e) => !e.done && e.date >= today && daysUntil(e.date) <= withinDays)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
}

/** Puntuación de urgencia de una asignatura para recomendar qué estudiar. */
export function subjectUrgency(s: Subject, evals: Evaluation[], sessions: StudySession[]) {
  const next = upcomingEvaluations(evals.filter((e) => e.subjectId === s.id), 120)[0]
  const progress = subjectProgress(s)
  const weekMin = weekStudyMinutes(sessions, s.id)
  const goalMin = s.weeklyGoalHours * 60
  let score = 0
  const reasons: string[] = []
  if (next) {
    const d = Math.max(0, daysUntil(next.date))
    score += Math.max(0, 40 - d * 2) + (next.type === 'examen' ? 10 : 5)
    reasons.push(`${next.type === 'examen' ? 'examen' : 'entrega'} ${d === 0 ? 'hoy' : d === 1 ? 'mañana' : `en ${d} días`}`)
  }
  score += (100 - progress) * 0.3
  if (progress < 100) reasons.push(`${progress}% del temario`)
  if (goalMin > 0 && weekMin < goalMin) {
    score += ((goalMin - weekMin) / goalMin) * 20
    reasons.push(`${Math.round((weekMin / 60) * 10) / 10}/${s.weeklyGoalHours} h esta semana`)
  }
  if (progress >= 100 && !next) score = 0
  return { subject: s, score, reasons, next }
}

export function studyRecommendations(d: Pick<UserData, 'subjects' | 'evaluations' | 'sessions'>) {
  return d.subjects
    .map((s) => subjectUrgency(s, d.evaluations, d.sessions))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
}

// ---------- Huecos libres ----------
export interface Slot { start: Date; end: Date }

export function freeSlots(events: CalEvent[], day: Date, settings: Settings, minMinutes = 30): Slot[] {
  const base = startOfDay(day)
  let from = addMinutes(base, hmToMin(settings.workday.start))
  const to = addMinutes(base, hmToMin(settings.workday.end))
  const now = new Date()
  if (isSameDay(day, now) && now > from) {
    from = new Date(Math.ceil(now.getTime() / (15 * 60000)) * 15 * 60000)
  }
  const busy = eventsOn(events, day)
    .filter((e) => !e.allDay)
    .map((e) => ({ start: e.start < base ? base : e.start, end: e.end }))
    .sort((a, b) => a.start.getTime() - b.start.getTime())
  const slots: Slot[] = []
  let cursor = from
  for (const b of busy) {
    if (b.end <= cursor) continue
    if (b.start > cursor) {
      const end = b.start < to ? b.start : to
      if (differenceInMinutes(end, cursor) >= minMinutes) slots.push({ start: cursor, end })
    }
    if (b.end > cursor) cursor = b.end
    if (cursor >= to) break
  }
  if (cursor < to && differenceInMinutes(to, cursor) >= minMinutes) slots.push({ start: cursor, end: to })
  return slots
}

export function busyMinutes(events: CalEvent[], day: Date) {
  return eventsOn(events, day)
    .filter((e) => !e.allDay)
    .reduce((a, e) => a + differenceInMinutes(e.end, e.start), 0)
}

// ---------- Plan de estudio semanal ----------
export interface PlannedBlock { date: string; start: Date; end: Date; subject: Subject; topic?: string; reason: string }

export function buildStudyPlan(
  d: Pick<UserData, 'subjects' | 'evaluations' | 'sessions'>,
  events: CalEvent[],
  settings: Settings,
  days = 7,
): PlannedBlock[] {
  const recs = studyRecommendations(d)
  if (!recs.length) return []
  const block = settings.studyBlockMinutes
  // reparto: peso proporcional a urgencia, máximo 2 bloques al día
  const weights = recs.map((r) => ({ ...r, remaining: Math.max(1, Math.round(r.score / 15)) }))
  const plan: PlannedBlock[] = []
  for (let i = 0; i < days; i++) {
    const day = addDays(startOfDay(new Date()), i)
    const slots = freeSlots(events, day, settings, Math.min(block, 45))
    let perDay = 0
    for (const slot of slots) {
      let cursor = slot.start
      while (perDay < 2 && differenceInMinutes(slot.end, cursor) >= Math.min(block, 45)) {
        const candidate = weights
          .filter((w) => w.remaining > 0 && (!w.next || w.next.date >= ymd(day)))
          .sort((a, b) => b.remaining - a.remaining || b.score - a.score)
          .find((w) => !plan.some((p) => p.date === ymd(day) && p.subject.id === w.subject.id))
        if (!candidate) break
        const len = Math.min(block, differenceInMinutes(slot.end, cursor))
        const topic = candidate.subject.topics.find((t) => t.status !== 'estudiado')?.title
        plan.push({
          date: ymd(day), start: cursor, end: addMinutes(cursor, len), subject: candidate.subject, topic,
          reason: candidate.reasons.join(' · '),
        })
        candidate.remaining--
        perDay++
        cursor = addMinutes(cursor, len + 15)
      }
      if (perDay >= 2) break
    }
  }
  return plan
}

// ---------- Organización de la semana ----------
export interface DayPlan { key: string; date: Date; events: CalEvent[]; tasks: Task[]; freeMinutes: number }

export function organizeWeek(tasks: Task[], events: CalEvent[], settings: Settings, days = 7) {
  const plans: DayPlan[] = Array.from({ length: days }, (_, i) => {
    const date = addDays(startOfDay(new Date()), i)
    const free = freeSlots(events, date, settings, 15).reduce((a, s) => a + differenceInMinutes(s.end, s.start), 0)
    return { key: ymd(date), date, events: eventsOn(events, date), tasks: [], freeMinutes: free }
  })
  const lastKey = plans[plans.length - 1].key
  const pending = sortTasks(tasks.filter((t) => !t.done))
  const suggestions: { task: Task; key: string }[] = []
  for (const t of pending) {
    if (t.dueDate && t.dueDate >= plans[0].key && t.dueDate <= lastKey) {
      plans.find((p) => p.key === t.dueDate)!.tasks.push(t)
    } else if (!t.dueDate || t.dueDate < plans[0].key) {
      // sin fecha o atrasada: proponer el día con más tiempo libre y menos carga
      const target = [...plans]
        .filter((p) => !t.dueDate || p.key === plans[0].key || PRIORITY_WEIGHT[t.priority] < 3)
        .sort((a, b) => b.freeMinutes - b.tasks.length * 45 - (a.freeMinutes - a.tasks.length * 45))[0]
      const day = t.dueDate ? plans[0] : target
      day.tasks.push(t)
      if (!t.dueDate) suggestions.push({ task: t, key: day.key })
    }
  }
  return { plans, suggestions }
}

// ---------- Objetivos ----------
export const goalKey = (g: Pick<Goal, 'period'>) => (g.period === 'diaria' ? todayKey() : weekKey())
export const goalValue = (g: Goal) => g.progress[goalKey(g)] ?? 0
export const goalPct = (g: Goal) => Math.min(100, Math.round((goalValue(g) / Math.max(1, g.target)) * 100))

// ---------- Avisos ----------
export interface Alert {
  id: string
  kind: 'evento' | 'atrasada' | 'recordatorio' | 'examen' | 'objetivo' | 'aviso'
  title: string
  detail: string
  at?: Date
  severity: 'info' | 'warn' | 'critical'
  link: string
}

export function buildAlerts(d: UserData, events: CalEvent[], now = new Date()): Alert[] {
  const alerts: Alert[] = []
  const today = todayKey()
  for (const e of eventsBetween(events, now, addDays(now, 1))) {
    if (e.allDay) continue
    const mins = differenceInMinutes(e.start, now)
    if (mins < 0) continue
    alerts.push({
      id: `ev-${e.id}-${ymd(e.start)}`, kind: 'evento', title: e.title,
      detail: mins < 60 ? `Empieza en ${mins} min` : `Empieza a las ${e.start.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}${isSameDay(e.start, now) ? '' : ' (mañana)'}`,
      at: e.start, severity: mins <= d.settings.notifications.eventMinutesBefore ? 'critical' : 'info', link: '/calendario',
    })
  }
  if (d.settings.notifications.overdue) {
    for (const t of d.tasks.filter((t) => isOverdue(t, today))) {
      alerts.push({
        id: `ov-${t.id}-${today}`, kind: 'atrasada', title: t.title,
        detail: `Venció ${daysUntil(t.dueDate!) === -1 ? 'ayer' : `hace ${-daysUntil(t.dueDate!)} días`}`,
        severity: t.priority === 'alta' ? 'critical' : 'warn', link: '/tareas',
      })
    }
  }
  for (const r of d.reminders.filter((r) => !r.done)) {
    const at = new Date(r.at)
    if (at <= addDays(now, 1)) {
      alerts.push({
        id: `rem-${r.id}`, kind: 'recordatorio', title: r.title,
        detail: at <= now ? 'Ahora' : at.toLocaleString('es-ES', { weekday: 'short', hour: '2-digit', minute: '2-digit' }),
        at, severity: at <= now ? 'critical' : 'info', link: '/avisos',
      })
    }
  }
  if (d.settings.notifications.exams) {
    for (const ev of upcomingEvaluations(d.evaluations, 7)) {
      const s = d.subjects.find((s) => s.id === ev.subjectId)
      const n = daysUntil(ev.date)
      alerts.push({
        id: `exam-${ev.id}-${today}`, kind: 'examen', title: `${ev.type === 'examen' ? 'Examen' : 'Entrega'}: ${ev.title}`,
        detail: `${s?.name ?? ''} · ${n === 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`}`,
        severity: n <= 2 ? 'critical' : 'warn', link: '/estudios',
      })
    }
  }
  const dueToday = d.tasks.filter((t) => !t.done && t.dueDate === today && t.priority === 'alta')
  if (dueToday.length) {
    alerts.push({
      id: `hp-${today}-${dueToday.length}`, kind: 'aviso', title: `${dueToday.length} tarea(s) de prioridad alta para hoy`,
      detail: dueToday.map((t) => t.title).slice(0, 3).join(', '), severity: 'warn', link: '/tareas',
    })
  }
  const order = { critical: 0, warn: 1, info: 2 }
  return alerts.sort((a, b) => order[a.severity] - order[b.severity] || (a.at?.getTime() ?? 0) - (b.at?.getTime() ?? 0))
}

export function dueReminders(reminders: Reminder[], now = new Date()) {
  return reminders.filter((r) => !r.done && !r.notified && new Date(r.at) <= now)
}

export { parseYmd }
