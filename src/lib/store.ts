import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type {
  Task, Subject, Evaluation, StudySession, Note, Goal, Reminder, LocalEvent,
  Conversation, Settings, DataMeta, ChatMessage,
} from './types'

export const uid = () =>
  (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36))
export const nowIso = () => new Date().toISOString()

export const CATEGORIES = ['Universidad', 'Trabajo', 'Personal', 'Proyectos', 'Otros']

export const defaultSettings: Settings = {
  userName: '',
  assistantName: 'JARVIS',
  accent: '#FFC72C',
  accent2: '#2EC5FF',
  modules: {
    calendar: true, studies: true, tasks: true, notes: true, goals: true,
    stats: true, assistant: true, notifications: true,
  },
  notifications: { browser: false, eventMinutesBefore: 15, overdue: true, exams: true },
  google: {
    clientId: import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '',
    calendarIds: ['primary'],
    autoReconnect: true,
    driveSync: true,
  },
  workday: { start: '09:00', end: '21:00' },
  studyBlockMinutes: 90,
  importantEventIds: [],
  onboarded: false,
}

/** Datos del usuario: todo lo que se guarda, exporta y sincroniza. */
export interface UserData {
  tasks: Task[]
  subjects: Subject[]
  evaluations: Evaluation[]
  sessions: StudySession[]
  notes: Note[]
  goals: Goal[]
  reminders: Reminder[]
  localEvents: LocalEvent[]
  conversations: Conversation[]
  activeConversationId: string | null
  dismissedAlerts: string[]
  settings: Settings
  meta: DataMeta
}

type Coll = 'tasks' | 'subjects' | 'evaluations' | 'sessions' | 'notes' | 'goals' | 'reminders' | 'localEvents'
type ItemOf<K extends Coll> = UserData[K][number]

interface Actions {
  add: <K extends Coll>(coll: K, item: ItemOf<K>) => void
  update: <K extends Coll>(coll: K, id: string, patch: Partial<ItemOf<K>>) => void
  remove: <K extends Coll>(coll: K, id: string) => void
  setSettings: (patch: Partial<Settings>) => void
  toggleTask: (id: string) => void
  pushMessage: (msg: ChatMessage) => void
  newConversation: () => string
  selectConversation: (id: string) => void
  deleteConversation: (id: string) => void
  dismissAlert: (id: string) => void
  replaceAll: (data: Partial<UserData>) => void
  clearDemo: () => void
  wipe: () => void
  markSynced: (at: string) => void
}

export const emptyData = (): UserData => ({
  tasks: [], subjects: [], evaluations: [], sessions: [], notes: [], goals: [],
  reminders: [], localEvents: [], conversations: [], activeConversationId: null,
  dismissedAlerts: [], settings: { ...defaultSettings }, meta: { updatedAt: nowIso() },
})

const touch = () => ({ updatedAt: nowIso() })

export const useStore = create<UserData & Actions>()(
  persist(
    (set, get) => ({
      ...emptyData(),
      add: (coll, item) =>
        set((s) => ({ [coll]: [...(s[coll] as unknown[]), item], meta: { ...s.meta, ...touch() } }) as Partial<UserData>),
      update: (coll, id, patch) =>
        set((s) => ({
          [coll]: (s[coll] as { id: string }[]).map((x) => (x.id === id ? { ...x, ...patch } : x)),
          meta: { ...s.meta, ...touch() },
        }) as Partial<UserData>),
      remove: (coll, id) =>
        set((s) => ({
          [coll]: (s[coll] as { id: string }[]).filter((x) => x.id !== id),
          meta: { ...s.meta, ...touch() },
        }) as Partial<UserData>),
      setSettings: (patch) =>
        set((s) => ({ settings: { ...s.settings, ...patch }, meta: { ...s.meta, ...touch() } })),
      toggleTask: (id) =>
        set((s) => ({
          tasks: s.tasks.map((t) =>
            t.id === id ? { ...t, done: !t.done, completedAt: !t.done ? nowIso() : undefined } : t),
          meta: { ...s.meta, ...touch() },
        })),
      pushMessage: (msg) => {
        let id = get().activeConversationId
        if (!id || !get().conversations.some((c) => c.id === id)) id = get().newConversation()
        set((s) => ({
          conversations: s.conversations.map((c) =>
            c.id === id
              ? {
                  ...c,
                  title: c.messages.length === 0 && msg.role === 'user' ? msg.text.slice(0, 48) : c.title,
                  messages: [...c.messages, msg].slice(-200),
                }
              : c),
          meta: { ...s.meta, ...touch() },
        }))
      },
      newConversation: () => {
        const c: Conversation = { id: uid(), title: 'Nueva conversación', createdAt: nowIso(), messages: [] }
        set((s) => ({ conversations: [c, ...s.conversations].slice(0, 50), activeConversationId: c.id }))
        return c.id
      },
      selectConversation: (id) => set({ activeConversationId: id }),
      deleteConversation: (id) =>
        set((s) => {
          const conversations = s.conversations.filter((c) => c.id !== id)
          return {
            conversations,
            activeConversationId: s.activeConversationId === id ? conversations[0]?.id ?? null : s.activeConversationId,
            meta: { ...s.meta, ...touch() },
          }
        }),
      dismissAlert: (id) => set((s) => ({ dismissedAlerts: [...s.dismissedAlerts, id].slice(-500) })),
      replaceAll: (data) =>
        set(() => ({
          ...emptyData(),
          ...data,
          settings: { ...defaultSettings, ...(data.settings ?? {}) },
        })),
      clearDemo: () =>
        set((s) => ({
          tasks: s.tasks.filter((x) => !x.demo),
          subjects: s.subjects.filter((x) => !x.demo),
          evaluations: s.evaluations.filter((x) => !x.demo),
          sessions: s.sessions.filter((x) => !x.demo),
          notes: s.notes.filter((x) => !x.demo),
          goals: s.goals.filter((x) => !x.demo),
          reminders: s.reminders.filter((x) => !x.demo),
          localEvents: s.localEvents.filter((x) => !x.demo),
          meta: { ...s.meta, ...touch() },
        })),
      wipe: () => set(() => ({ ...emptyData(), settings: { ...get().settings } })),
      markSynced: (at) => set((s) => ({ meta: { ...s.meta, lastSyncAt: at } })),
    }),
    {
      name: 'jarvis-data',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      // Las migraciones conservan los datos al actualizar la aplicación.
      migrate: (persisted) => {
        const p = (persisted ?? {}) as Partial<UserData>
        return { ...emptyData(), ...p, settings: { ...defaultSettings, ...(p.settings ?? {}) } }
      },
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<UserData>
        const settings = { ...defaultSettings, ...(p.settings ?? {}) }
        settings.modules = { ...defaultSettings.modules, ...(p.settings?.modules ?? {}) }
        settings.notifications = { ...defaultSettings.notifications, ...(p.settings?.notifications ?? {}) }
        settings.google = { ...defaultSettings.google, ...(p.settings?.google ?? {}) }
        if (!settings.google.clientId) settings.google.clientId = defaultSettings.google.clientId
        return { ...current, ...p, settings }
      },
    },
  ),
)

export function exportData(): UserData {
  const s = useStore.getState()
  const keys: (keyof UserData)[] = [
    'tasks', 'subjects', 'evaluations', 'sessions', 'notes', 'goals', 'reminders',
    'localEvents', 'conversations', 'activeConversationId', 'dismissedAlerts', 'settings', 'meta',
  ]
  return Object.fromEntries(keys.map((k) => [k, s[k]])) as unknown as UserData
}

export function validateImport(raw: unknown): Partial<UserData> {
  if (!raw || typeof raw !== 'object') throw new Error('Archivo no válido')
  const d = raw as Partial<UserData>
  const arrays: (keyof UserData)[] = ['tasks', 'subjects', 'evaluations', 'sessions', 'notes', 'goals', 'reminders', 'localEvents', 'conversations']
  for (const k of arrays) if (d[k] !== undefined && !Array.isArray(d[k])) throw new Error(`Campo ${k} no válido`)
  return d
}
