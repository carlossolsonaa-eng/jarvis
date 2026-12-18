export type Priority = 'baja' | 'media' | 'alta'
export type GoalPeriod = 'diaria' | 'semanal'
export type TopicStatus = 'pendiente' | 'estudiando' | 'estudiado'
export type EvaluationType = 'examen' | 'entrega'

export interface Subtask {
  id: string
  title: string
  done: boolean
}

export interface Task {
  id: string
  title: string
  description?: string
  priority: Priority
  category: string
  /** YYYY-MM-DD */
  dueDate?: string
  /** HH:mm */
  dueTime?: string
  done: boolean
  completedAt?: string
  createdAt: string
  subtasks: Subtask[]
  eventId?: string
  eventTitle?: string
  subjectId?: string
  demo?: boolean
}

export interface Topic {
  id: string
  title: string
  status: TopicStatus
}

export interface Subject {
  id: string
  name: string
  color: string
  topics: Topic[]
  /** Objetivo semanal de horas de estudio */
  weeklyGoalHours: number
  demo?: boolean
}

export interface Evaluation {
  id: string
  subjectId: string
  type: EvaluationType
  title: string
  date: string
  time?: string
  notes?: string
  done?: boolean
  demo?: boolean
}

export interface StudySession {
  id: string
  subjectId: string
  topicId?: string
  date: string
  time?: string
  minutes: number
  /** planificada (aún no realizada) o registrada */
  planned: boolean
  notes?: string
  demo?: boolean
}

export interface Note {
  id: string
  title: string
  content: string
  folder: string
  tags: string[]
  pinned: boolean
  createdAt: string
  updatedAt: string
  demo?: boolean
}

export interface Goal {
  id: string
  title: string
  period: GoalPeriod
  target: number
  unit?: string
  /** progreso por periodo: clave = fecha (diaria) o lunes de la semana (semanal) */
  progress: Record<string, number>
  createdAt: string
  archived?: boolean
  demo?: boolean
}

export interface Reminder {
  id: string
  title: string
  /** ISO datetime */
  at: string
  done: boolean
  notified?: boolean
  demo?: boolean
}

/** Evento local (cuando no hay Google conectado o se crea sin conexión). */
export interface LocalEvent {
  id: string
  title: string
  start: string
  end: string
  allDay: boolean
  description?: string
  location?: string
  demo?: boolean
}

/** Evento normalizado (Google o local). */
export interface CalEvent {
  id: string
  source: 'google' | 'local'
  calendarId?: string
  title: string
  start: Date
  end: Date
  allDay: boolean
  description?: string
  location?: string
  htmlLink?: string
  color?: string
}

export interface ChatBlockItem {
  label: string
  meta?: string
  tone?: 'gold' | 'blue' | 'red' | 'green' | 'dim'
}

export interface ChatSection {
  title: string
  items: ChatBlockItem[]
  empty?: string
}

export interface ChatAction {
  label: string
  command: string
}

export interface ChatMessage {
  id: string
  role: 'user' | 'jarvis'
  text: string
  sections?: ChatSection[]
  actions?: ChatAction[]
  at: string
}

export interface Conversation {
  id: string
  title: string
  createdAt: string
  messages: ChatMessage[]
}

export type ModuleKey = 'calendar' | 'studies' | 'tasks' | 'notes' | 'goals' | 'stats' | 'assistant' | 'notifications'

export interface Settings {
  userName: string
  assistantName: string
  accent: string
  accent2: string
  modules: Record<ModuleKey, boolean>
  notifications: {
    browser: boolean
    eventMinutesBefore: number
    overdue: boolean
    exams: boolean
  }
  google: {
    clientId: string
    calendarIds: string[]
    autoReconnect: boolean
    driveSync: boolean
  }
  workday: { start: string; end: string }
  studyBlockMinutes: number
  importantEventIds: string[]
  onboarded: boolean
}

export interface DataMeta {
  updatedAt: string
  lastSyncAt?: string
}
