/**
 * Integración con Google (Calendar + Drive appDataFolder) 100 % en el navegador.
 *
 * - OAuth 2.0 con Google Identity Services (flujo de token). La contraseña de Google
 *   solo se introduce en la ventana oficial de Google, nunca en JARVIS.
 * - El Client ID es público por diseño (no es un secreto). No se usa client secret.
 * - Los tokens de acceso duran ~1 h. Para renovarlos sin backend hace falta un gesto
 *   del usuario (un clic), por eso existe la opción "reconexión automática al primer clic".
 */
import { create } from 'zustand'
import { useStore, exportData, nowIso } from './store'
import type { CalEvent, LocalEvent } from './types'
import { addDays, startOfDay } from 'date-fns'

const SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/drive.appdata',
].join(' ')

const TOKEN_KEY = 'jarvis-google-token'
const AUTH_FLAG = 'jarvis-google-authorized'
const CACHE_KEY = 'jarvis-calendar-cache'
const SYNC_FILE = 'jarvis-data.json'

type Status = 'unconfigured' | 'disconnected' | 'connecting' | 'connected' | 'expired' | 'error'

export interface GCalendar { id: string; summary: string; backgroundColor?: string; primary?: boolean }

interface GoogleState {
  status: Status
  error?: string
  calendars: GCalendar[]
  events: CalEvent[]
  lastFetch?: string
  loading: boolean
  sync: 'idle' | 'syncing' | 'ok' | 'error'
  syncMessage?: string
}

function loadCache(): CalEvent[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CACHE_KEY) ?? '[]') as (Omit<CalEvent, 'start' | 'end'> & { start: string; end: string })[]
    return raw.map((e) => ({ ...e, start: new Date(e.start), end: new Date(e.end) }))
  } catch {
    return []
  }
}

export const useGoogle = create<GoogleState>(() => ({
  status: 'disconnected',
  calendars: [],
  events: loadCache(),
  loading: false,
  sync: 'idle',
}))

// ---------- Token ----------
interface StoredToken { token: string; exp: number }
let tokenClient: google.accounts.oauth2.TokenClient | null = null
let pendingResolve: ((t: string | null) => void) | null = null

function getStoredToken(): string | null {
  try {
    const t = JSON.parse(localStorage.getItem(TOKEN_KEY) ?? 'null') as StoredToken | null
    if (t && t.exp > Date.now() + 60_000) return t.token
  } catch { /* ignore */ }
  return null
}

export const wasAuthorized = () => localStorage.getItem(AUTH_FLAG) === '1'

function loadGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-gis]')
    if (existing) {
      existing.addEventListener('load', () => resolve())
      existing.addEventListener('error', () => reject(new Error('No se pudo cargar Google Identity Services')))
      return
    }
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.dataset.gis = '1'
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('No se pudo cargar Google Identity Services (¿sin conexión?)'))
    document.head.appendChild(s)
  })
}

function clientId() {
  return useStore.getState().settings.google.clientId.trim()
}

async function ensureClient() {
  await loadGis()
  if (tokenClient) return tokenClient
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: clientId(),
    scope: SCOPES,
    callback: (resp) => {
      if (resp.error || !resp.access_token) {
        useGoogle.setState({ status: 'error', error: resp.error_description || resp.error || 'Autorización cancelada' })
        pendingResolve?.(null)
      } else {
        const exp = Date.now() + (Number(resp.expires_in) || 3600) * 1000
        localStorage.setItem(TOKEN_KEY, JSON.stringify({ token: resp.access_token, exp }))
        localStorage.setItem(AUTH_FLAG, '1')
        useGoogle.setState({ status: 'connected', error: undefined })
        pendingResolve?.(resp.access_token)
      }
      pendingResolve = null
    },
    error_callback: (err) => {
      useGoogle.setState({
        status: wasAuthorized() ? 'expired' : 'error',
        error: err.type === 'popup_closed' ? 'Ventana de Google cerrada' : err.type === 'popup_failed_to_open' ? 'El navegador bloqueó la ventana emergente de Google' : err.message,
      })
      pendingResolve?.(null)
      pendingResolve = null
    },
  })
  return tokenClient
}

/** Debe llamarse desde un gesto del usuario (clic) para que el navegador no bloquee la ventana. */
export async function connectGoogle(interactive = true): Promise<boolean> {
  if (!clientId()) {
    useGoogle.setState({ status: 'unconfigured', error: 'Falta el Client ID de Google (Configuración › Conexiones)' })
    return false
  }
  useGoogle.setState({ status: 'connecting', error: undefined })
  try {
    const client = await ensureClient()
    const token = await new Promise<string | null>((resolve) => {
      pendingResolve = resolve
      client.requestAccessToken({ prompt: interactive && !wasAuthorized() ? 'consent' : '' })
    })
    if (!token) return false
    await afterConnect()
    return true
  } catch (e) {
    useGoogle.setState({ status: 'error', error: (e as Error).message })
    return false
  }
}

export function disconnectGoogle() {
  const t = getStoredToken()
  if (t && window.google?.accounts?.oauth2) google.accounts.oauth2.revoke(t, () => {})
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(AUTH_FLAG)
  localStorage.removeItem(CACHE_KEY)
  useGoogle.setState({ status: 'disconnected', calendars: [], events: [], lastFetch: undefined, sync: 'idle' })
}

/** Inicializa el estado al arrancar sin abrir ventanas. */
export async function initGoogle() {
  if (!clientId()) {
    useGoogle.setState({ status: 'unconfigured' })
    return
  }
  if (getStoredToken()) {
    useGoogle.setState({ status: 'connected' })
    await afterConnect()
  } else if (wasAuthorized()) {
    useGoogle.setState({ status: 'expired' })
    loadGis().catch(() => {})
  } else {
    useGoogle.setState({ status: 'disconnected' })
  }
}

async function afterConnect() {
  await Promise.allSettled([loadCalendars(), refreshEvents()])
  if (useStore.getState().settings.google.driveSync) await syncFromDrive()
}

class AuthError extends Error {}

async function gfetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = getStoredToken()
  if (!token) {
    useGoogle.setState({ status: wasAuthorized() ? 'expired' : 'disconnected' })
    throw new AuthError('Sesión de Google caducada')
  }
  const res = await fetch(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` } })
  if (res.status === 401) {
    localStorage.removeItem(TOKEN_KEY)
    useGoogle.setState({ status: 'expired' })
    throw new AuthError('Sesión de Google caducada')
  }
  if (!res.ok) {
    let msg = `Error ${res.status}`
    try { msg = (await res.json()).error?.message ?? msg } catch { /* ignore */ }
    throw new Error(msg)
  }
  return res
}

// ---------- Calendar ----------
const CAL = 'https://www.googleapis.com/calendar/v3'

async function loadCalendars() {
  try {
    const r = await gfetch(`${CAL}/users/me/calendarList?minAccessRole=reader`)
    const data = await r.json()
    useGoogle.setState({
      calendars: (data.items ?? []).map((c: GCalendar) => ({
        id: c.id, summary: c.summary, backgroundColor: c.backgroundColor, primary: c.primary,
      })),
    })
  } catch { /* se muestra el error en refreshEvents */ }
}

interface GEvent {
  id: string; summary?: string; description?: string; location?: string; htmlLink?: string; status?: string
  start: { date?: string; dateTime?: string }; end: { date?: string; dateTime?: string }
}

function normalize(e: GEvent, calendarId: string, color?: string): CalEvent {
  const allDay = !!e.start.date
  const start = allDay ? new Date(`${e.start.date}T00:00:00`) : new Date(e.start.dateTime!)
  const end = allDay ? new Date(`${e.end.date}T00:00:00`) : new Date(e.end.dateTime!)
  return {
    id: e.id, source: 'google', calendarId, title: e.summary || '(Sin título)', start, end, allDay,
    description: e.description, location: e.location, htmlLink: e.htmlLink, color,
  }
}

let fetchedFrom: Date | null = null
let fetchedTo: Date | null = null

export async function refreshEvents(from?: Date, to?: Date) {
  if (!getStoredToken()) return
  const f = from ?? addDays(startOfDay(new Date()), -35)
  const t = to ?? addDays(startOfDay(new Date()), 70)
  useGoogle.setState({ loading: true })
  try {
    const ids = useStore.getState().settings.google.calendarIds
    const calendars = useGoogle.getState().calendars
    const all: CalEvent[] = []
    for (const id of ids.length ? ids : ['primary']) {
      let pageToken = ''
      do {
        const q = new URLSearchParams({
          timeMin: f.toISOString(), timeMax: t.toISOString(), singleEvents: 'true',
          orderBy: 'startTime', maxResults: '250',
        })
        if (pageToken) q.set('pageToken', pageToken)
        const r = await gfetch(`${CAL}/calendars/${encodeURIComponent(id)}/events?${q}`)
        const data = await r.json()
        const color = calendars.find((c) => c.id === id || (id === 'primary' && c.primary))?.backgroundColor
        for (const e of (data.items ?? []) as GEvent[]) if (e.status !== 'cancelled') all.push(normalize(e, id, color))
        pageToken = data.nextPageToken ?? ''
      } while (pageToken)
    }
    // conservar eventos fuera del rango pedido
    const keep = useGoogle.getState().events.filter((e) => e.end < f || e.start > t)
    const events = [...keep, ...all].sort((a, b) => a.start.getTime() - b.start.getTime())
    fetchedFrom = !fetchedFrom || f < fetchedFrom ? f : fetchedFrom
    fetchedTo = !fetchedTo || t > fetchedTo ? t : fetchedTo
    localStorage.setItem(CACHE_KEY, JSON.stringify(events))
    useGoogle.setState({ events, lastFetch: nowIso(), loading: false, error: undefined, status: 'connected' })
  } catch (e) {
    useGoogle.setState({ loading: false, error: e instanceof AuthError ? undefined : (e as Error).message })
  }
}

/** Asegura que el rango visible del calendario está descargado. */
export async function ensureRange(from: Date, to: Date) {
  if (!getStoredToken()) return
  if (fetchedFrom && fetchedTo && from >= fetchedFrom && to <= fetchedTo) return
  await refreshEvents(from, to)
}

export interface NewEvent {
  title: string; start: Date; end: Date; allDay: boolean; description?: string; location?: string
}

/** Crea el evento en Google si hay conexión; si no, lo guarda como evento local. */
export async function createEvent(ev: NewEvent): Promise<{ source: 'google' | 'local'; id: string }> {
  if (getStoredToken()) {
    const body = ev.allDay
      ? { summary: ev.title, description: ev.description, location: ev.location,
          start: { date: ymdLocal(ev.start) }, end: { date: ymdLocal(addDays(ev.start, 1)) } }
      : { summary: ev.title, description: ev.description, location: ev.location,
          start: { dateTime: ev.start.toISOString() }, end: { dateTime: ev.end.toISOString() } }
    const r = await gfetch(`${CAL}/calendars/primary/events`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    const created = (await r.json()) as GEvent
    const ne = normalize(created, 'primary')
    const events = [...useGoogle.getState().events, ne].sort((a, b) => a.start.getTime() - b.start.getTime())
    localStorage.setItem(CACHE_KEY, JSON.stringify(events))
    useGoogle.setState({ events })
    return { source: 'google', id: created.id }
  }
  const le: LocalEvent = {
    id: crypto.randomUUID(), title: ev.title, start: ev.start.toISOString(), end: ev.end.toISOString(),
    allDay: ev.allDay, description: ev.description, location: ev.location,
  }
  useStore.getState().add('localEvents', le)
  return { source: 'local', id: le.id }
}

export async function deleteGoogleEvent(e: CalEvent) {
  await gfetch(`${CAL}/calendars/${encodeURIComponent(e.calendarId ?? 'primary')}/events/${e.id}`, { method: 'DELETE' })
  const events = useGoogle.getState().events.filter((x) => x.id !== e.id)
  localStorage.setItem(CACHE_KEY, JSON.stringify(events))
  useGoogle.setState({ events })
}

function ymdLocal(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// ---------- Drive (copia de seguridad / sincronización entre dispositivos) ----------
const DRIVE = 'https://www.googleapis.com/drive/v3'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3'
let driveFileId: string | null = null

async function findSyncFile(): Promise<{ id: string } | null> {
  if (driveFileId) return { id: driveFileId }
  const q = new URLSearchParams({ spaces: 'appDataFolder', q: `name='${SYNC_FILE}'`, fields: 'files(id,modifiedTime)' })
  const r = await gfetch(`${DRIVE}/files?${q}`)
  const data = await r.json()
  const f = data.files?.[0]
  if (f) driveFileId = f.id
  return f ?? null
}

export async function pushToDrive() {
  if (!getStoredToken()) return
  useGoogle.setState({ sync: 'syncing' })
  try {
    const payload = JSON.stringify(exportData())
    const file = await findSyncFile()
    if (file) {
      await gfetch(`${UPLOAD}/files/${file.id}?uploadType=media`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: payload,
      })
    } else {
      const boundary = 'jarvis' + Date.now()
      const body =
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
        JSON.stringify({ name: SYNC_FILE, parents: ['appDataFolder'] }) +
        `\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${payload}\r\n--${boundary}--`
      const r = await gfetch(`${UPLOAD}/files?uploadType=multipart&fields=id`, {
        method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body,
      })
      driveFileId = (await r.json()).id
    }
    const at = nowIso()
    useStore.getState().markSynced(at)
    useGoogle.setState({ sync: 'ok', syncMessage: `Guardado en Google Drive · ${new Date(at).toLocaleTimeString('es-ES')}` })
  } catch (e) {
    useGoogle.setState({ sync: 'error', syncMessage: (e as Error).message })
  }
}

/** Descarga los datos de Drive. Si son más recientes, sustituyen a los locales (con copia de seguridad previa). */
export async function syncFromDrive(force = false) {
  if (!getStoredToken()) return
  useGoogle.setState({ sync: 'syncing' })
  try {
    const file = await findSyncFile()
    if (!file) {
      await pushToDrive()
      return
    }
    const r = await gfetch(`${DRIVE}/files/${file.id}?alt=media`)
    const remote = await r.json()
    const local = useStore.getState()
    const remoteAt = remote?.meta?.updatedAt ?? ''
    const localAt = local.meta.updatedAt ?? ''
    if (force || remoteAt > localAt) {
      localStorage.setItem('jarvis-backup-before-sync', JSON.stringify(exportData()))
      const clientIdKeep = local.settings.google.clientId
      useStore.getState().replaceAll(remote)
      if (!useStore.getState().settings.google.clientId) {
        useStore.getState().setSettings({ google: { ...useStore.getState().settings.google, clientId: clientIdKeep } })
      }
      useStore.getState().markSynced(nowIso())
      useGoogle.setState({ sync: 'ok', syncMessage: 'Datos descargados de Google Drive' })
    } else if (localAt > remoteAt) {
      await pushToDrive()
    } else {
      useGoogle.setState({ sync: 'ok', syncMessage: 'Todo sincronizado' })
    }
  } catch (e) {
    useGoogle.setState({ sync: 'error', syncMessage: (e as Error).message })
  }
}

let pushTimer: number | undefined
/** Sube los cambios a Drive unos segundos después de cada modificación. */
export function startAutoSync() {
  let last = useStore.getState().meta.updatedAt
  return useStore.subscribe((s) => {
    if (s.meta.updatedAt === last) return
    last = s.meta.updatedAt
    if (!s.settings.google.driveSync || !getStoredToken()) return
    window.clearTimeout(pushTimer)
    pushTimer = window.setTimeout(() => void pushToDrive(), 4000)
  })
}

export function resetGoogleClient() {
  tokenClient = null
}
