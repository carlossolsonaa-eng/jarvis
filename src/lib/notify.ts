/**
 * Notificaciones del navegador. Solo funcionan mientras JARVIS está abierto
 * (no se instala ningún proceso en segundo plano en Windows).
 */
import { useStore } from './store'
import { useGoogle } from './google'
import { mergeEvents, eventsBetween, isOverdue } from './logic'
import { todayKey } from './dates'

const SENT_KEY = 'jarvis-notified'

function sent(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(SENT_KEY) ?? '[]')) } catch { return new Set() }
}
function markSent(ids: Set<string>) {
  localStorage.setItem(SENT_KEY, JSON.stringify([...ids].slice(-300)))
}

export const notificationsSupported = () => 'Notification' in window

export async function requestNotificationPermission() {
  if (!notificationsSupported()) return 'unsupported'
  return Notification.requestPermission()
}

function show(title: string, body: string, tag: string) {
  if (!notificationsSupported() || Notification.permission !== 'granted') return
  try {
    new Notification(title, { body, tag, icon: './icon-192.png' })
  } catch { /* algunos navegadores móviles solo permiten notificaciones vía service worker */ }
}

export function checkNotifications() {
  const s = useStore.getState()
  if (!s.settings.notifications.browser) return
  const ids = sent()
  const now = new Date()
  const name = s.settings.assistantName
  const events = mergeEvents(useGoogle.getState().events, s.localEvents)
  const lead = s.settings.notifications.eventMinutesBefore
  for (const e of eventsBetween(events, now, new Date(now.getTime() + lead * 60000 + 30000))) {
    if (e.allDay || e.start < now) continue
    const id = `ev-${e.id}-${e.start.toISOString()}`
    if (ids.has(id)) continue
    const mins = Math.max(0, Math.round((e.start.getTime() - now.getTime()) / 60000))
    show(`${name} · Próximo evento`, `${e.title} empieza en ${mins} min`, id)
    ids.add(id)
  }
  for (const r of s.reminders) {
    if (r.done || r.notified || new Date(r.at) > now) continue
    show(`${name} · Recordatorio`, r.title, `rem-${r.id}`)
    s.update('reminders', r.id, { notified: true })
  }
  if (s.settings.notifications.overdue) {
    const id = `overdue-${todayKey()}`
    const overdue = s.tasks.filter((t) => isOverdue(t))
    if (overdue.length && !ids.has(id) && now.getHours() >= 9) {
      show(`${name} · Tareas atrasadas`, `Tienes ${overdue.length} tarea(s) atrasada(s): ${overdue.slice(0, 3).map((t) => t.title).join(', ')}`, id)
      ids.add(id)
    }
  }
  markSent(ids)
}

export function startNotificationLoop() {
  checkNotifications()
  const id = window.setInterval(checkNotifications, 30_000)
  return () => window.clearInterval(id)
}
