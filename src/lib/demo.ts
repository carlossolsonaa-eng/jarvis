/** Datos de ejemplo. Todos llevan demo: true y se eliminan desde Configuración › Datos. */
import { addDays, setHours, setMinutes, startOfDay } from 'date-fns'
import { useStore, uid, nowIso } from './store'
import { ymd, todayKey, weekKey } from './dates'
import type { Subject, Task, Evaluation, StudySession, Note, Goal, Reminder, LocalEvent } from './types'

export function loadDemoData() {
  const st = useStore.getState()
  const d = (n: number) => ymd(addDays(new Date(), n))
  const at = (n: number, h: number, m = 0) => setMinutes(setHours(addDays(startOfDay(new Date()), n), h), m)

  const est: Subject = {
    id: uid(), name: 'Estadística', color: '#FFC72C', weeklyGoalHours: 5, demo: true,
    topics: [
      { id: uid(), title: 'Estadística descriptiva', status: 'estudiado' },
      { id: uid(), title: 'Probabilidad', status: 'estudiado' },
      { id: uid(), title: 'Variables aleatorias', status: 'estudiando' },
      { id: uid(), title: 'Inferencia', status: 'pendiente' },
      { id: uid(), title: 'Regresión lineal', status: 'pendiente' },
    ],
  }
  const prog: Subject = {
    id: uid(), name: 'Programación', color: '#2EC5FF', weeklyGoalHours: 4, demo: true,
    topics: [
      { id: uid(), title: 'Estructuras de datos', status: 'estudiado' },
      { id: uid(), title: 'Recursividad', status: 'estudiando' },
      { id: uid(), title: 'Grafos', status: 'pendiente' },
    ],
  }
  const eco: Subject = {
    id: uid(), name: 'Economía', color: '#7CE38B', weeklyGoalHours: 3, demo: true,
    topics: [
      { id: uid(), title: 'Oferta y demanda', status: 'estudiado' },
      { id: uid(), title: 'Elasticidad', status: 'pendiente' },
      { id: uid(), title: 'Mercados', status: 'pendiente' },
    ],
  }
  ;[est, prog, eco].forEach((s) => st.add('subjects', s))

  const evals: Evaluation[] = [
    { id: uid(), subjectId: est.id, type: 'examen', title: 'Parcial de Estadística', date: d(6), time: '10:00', demo: true },
    { id: uid(), subjectId: prog.id, type: 'entrega', title: 'Práctica 3: grafos', date: d(3), time: '23:59', demo: true },
    { id: uid(), subjectId: eco.id, type: 'examen', title: 'Examen final de Economía', date: d(20), demo: true },
  ]
  evals.forEach((e) => st.add('evaluations', e))

  const sessions: StudySession[] = [
    { id: uid(), subjectId: est.id, date: d(-1), minutes: 90, planned: false, demo: true },
    { id: uid(), subjectId: prog.id, date: d(-2), minutes: 60, planned: false, demo: true },
    { id: uid(), subjectId: est.id, date: d(-3), minutes: 45, planned: false, demo: true },
    { id: uid(), subjectId: eco.id, date: d(-4), minutes: 50, planned: false, demo: true },
  ]
  sessions.forEach((s) => st.add('sessions', s))

  const mk = (p: Partial<Task> & { title: string }): Task => ({
    id: uid(), priority: 'media', category: 'Personal', done: false, createdAt: nowIso(), subtasks: [], demo: true, ...p,
  })
  const tasks: Task[] = [
    mk({ title: 'Repasar variables aleatorias', category: 'Universidad', priority: 'alta', dueDate: d(0), dueTime: '17:00', subjectId: est.id,
      subtasks: [{ id: uid(), title: 'Teoría', done: true }, { id: uid(), title: 'Ejercicios 1-10', done: false }] }),
    mk({ title: 'Enviar informe semanal', category: 'Trabajo', priority: 'alta', dueDate: d(-1) }),
    mk({ title: 'Comprar material de oficina', category: 'Personal', priority: 'baja', dueDate: d(2) }),
    mk({ title: 'Implementar algoritmo de Dijkstra', category: 'Universidad', priority: 'alta', dueDate: d(3), subjectId: prog.id }),
    mk({ title: 'Actualizar portfolio', category: 'Proyectos', priority: 'media' }),
    mk({ title: 'Llamar al dentista', category: 'Personal', priority: 'media', dueDate: d(1), dueTime: '10:00' }),
    mk({ title: 'Leer capítulo 4 de Economía', category: 'Universidad', done: true, completedAt: nowIso(), dueDate: d(0), subjectId: eco.id }),
    mk({ title: 'Ordenar escritorio', category: 'Otros', priority: 'baja', done: true, completedAt: addDays(new Date(), -1).toISOString() }),
    mk({ title: 'Preparar reunión de equipo', category: 'Trabajo', done: true, completedAt: addDays(new Date(), -2).toISOString() }),
  ]
  tasks.forEach((t) => st.add('tasks', t))

  const events: LocalEvent[] = [
    { id: uid(), title: 'Clase de Estadística', start: at(0, 18).toISOString(), end: at(0, 19, 30).toISOString(), allDay: false, demo: true },
    { id: uid(), title: 'Reunión de proyecto', start: at(1, 11).toISOString(), end: at(1, 12).toISOString(), allDay: false, location: 'Sala 2', demo: true },
    { id: uid(), title: 'Gimnasio', start: at(2, 19).toISOString(), end: at(2, 20).toISOString(), allDay: false, demo: true },
    { id: uid(), title: 'Tutoría de Programación', start: at(3, 12).toISOString(), end: at(3, 13).toISOString(), allDay: false, demo: true },
  ]
  events.forEach((e) => st.add('localEvents', e))

  const notes: Note[] = [
    { id: uid(), title: 'Ideas para el TFG', content: 'Visualización de datos en tiempo real.\nComparar librerías de grafos.\nPreguntar al tutor por el alcance.', folder: 'Universidad', tags: ['tfg', 'ideas'], pinned: true, createdAt: nowIso(), updatedAt: nowIso(), demo: true },
    { id: uid(), title: 'Fórmulas clave', content: 'Var(X) = E[X²] − E[X]²\nCov(X,Y) = E[XY] − E[X]E[Y]', folder: 'Universidad', tags: ['estadística'], pinned: false, createdAt: nowIso(), updatedAt: nowIso(), demo: true },
    { id: uid(), title: 'Lista de lectura', content: '- Clean Code\n- The Pragmatic Programmer', folder: 'Personal', tags: ['libros'], pinned: false, createdAt: nowIso(), updatedAt: nowIso(), demo: true },
  ]
  notes.forEach((n) => st.add('notes', n))

  const goals: Goal[] = [
    { id: uid(), title: 'Estudiar 2 horas', period: 'diaria', target: 2, unit: 'h', progress: { [todayKey()]: 1 }, createdAt: nowIso(), demo: true },
    { id: uid(), title: 'Hacer ejercicio', period: 'diaria', target: 1, progress: {}, createdAt: nowIso(), demo: true },
    { id: uid(), title: 'Completar 15 tareas', period: 'semanal', target: 15, unit: 'tareas', progress: { [weekKey()]: 6 }, createdAt: nowIso(), demo: true },
    { id: uid(), title: 'Leer 3 capítulos', period: 'semanal', target: 3, unit: 'cap.', progress: { [weekKey()]: 1 }, createdAt: nowIso(), demo: true },
  ]
  goals.forEach((g) => st.add('goals', g))

  const reminders: Reminder[] = [
    { id: uid(), title: 'Pagar la matrícula', at: at(1, 9).toISOString(), done: false, demo: true },
  ]
  reminders.forEach((r) => st.add('reminders', r))
}

export const hasDemo = () => {
  const s = useStore.getState()
  return [s.tasks, s.subjects, s.notes, s.goals, s.localEvents, s.reminders, s.evaluations, s.sessions].some((a) =>
    (a as { demo?: boolean }[]).some((x) => x.demo))
}
