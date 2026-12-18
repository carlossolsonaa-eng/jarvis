import { addDays, format, startOfWeek, differenceInCalendarDays, parseISO, isValid } from 'date-fns'
import { es } from 'date-fns/locale'

export const ymd = (d: Date) => format(d, 'yyyy-MM-dd')
export const todayKey = () => ymd(new Date())
export const weekKey = (d: Date = new Date()) => ymd(startOfWeek(d, { weekStartsOn: 1 }))
export const parseYmd = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const fmt = (d: Date, f: string) => format(d, f, { locale: es })
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function dayLabel(key: string): string {
  const d = parseYmd(key)
  const diff = differenceInCalendarDays(d, new Date())
  if (diff === 0) return 'Hoy'
  if (diff === 1) return 'Mañana'
  if (diff === -1) return 'Ayer'
  if (diff > 1 && diff < 7) return cap(fmt(d, 'EEEE d'))
  return cap(fmt(d, "EEE d 'de' MMM"))
}

export function daysUntil(key: string): number {
  return differenceInCalendarDays(parseYmd(key), new Date())
}

export function relDays(n: number): string {
  if (n === 0) return 'hoy'
  if (n === 1) return 'mañana'
  if (n === -1) return 'ayer'
  if (n < 0) return `hace ${-n} días`
  return `en ${n} días`
}

export function timeRange(start: Date, end: Date, allDay: boolean) {
  if (allDay) return 'Todo el día'
  return `${format(start, 'HH:mm')}–${format(end, 'HH:mm')}`
}

export function durationLabel(mins: number) {
  if (mins < 60) return `${Math.round(mins)} min`
  const h = Math.floor(mins / 60)
  const m = Math.round(mins % 60)
  return m ? `${h} h ${m} min` : `${h} h`
}

export function countdown(ms: number) {
  if (ms <= 0) return '00:00:00'
  const s = Math.floor(ms / 1000)
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return d > 0 ? `${d}d ${pad(h)}:${pad(m)}:${pad(sec)}` : `${pad(h)}:${pad(m)}:${pad(sec)}`
}

export function weekDays(base: Date = new Date()) {
  const s = startOfWeek(base, { weekStartsOn: 1 })
  return Array.from({ length: 7 }, (_, i) => addDays(s, i))
}

export function safeIso(s?: string) {
  if (!s) return undefined
  const d = parseISO(s)
  return isValid(d) ? d : undefined
}

export function hmToMin(hm: string) {
  const [h, m] = hm.split(':').map(Number)
  return h * 60 + (m || 0)
}
export function minToHm(min: number) {
  const h = Math.floor(min / 60)
  const m = min % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}
