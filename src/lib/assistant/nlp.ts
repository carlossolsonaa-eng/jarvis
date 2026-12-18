/**
 * Utilidades de interpretación de lenguaje natural en español basadas en reglas.
 * Trabaja sobre una versión normalizada (minúsculas, sin tildes) que mantiene
 * la misma longitud que el texto original, para poder recortar el título original.
 */
import { addDays, addWeeks, nextDay, setHours, setMinutes, startOfDay, startOfWeek, type Day } from 'date-fns'
import type { Priority } from '../types'

const MAP: Record<string, string> = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ü: 'u', ñ: 'n', à: 'a', è: 'e', ì: 'i', ò: 'o', ù: 'u' }
export function norm(s: string) {
  return [...s.toLowerCase()].map((c) => MAP[c] ?? c).join('')
}

const NUM_WORDS: Record<string, number> = {
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, quince: 15, veinte: 20, treinta: 30,
}
export const toNum = (s: string) => (/^\d+$/.test(s) ? Number(s) : NUM_WORDS[s] ?? NaN)
const NUM = '(\\d+|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|veinte|treinta)'

const WEEKDAYS: Record<string, Day> = { domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6 }
const MONTHS: Record<string, number> = {
  enero: 0, febrero: 1, marzo: 2, abril: 3, mayo: 4, junio: 5, julio: 6, agosto: 7,
  septiembre: 8, setiembre: 8, octubre: 9, noviembre: 10, diciembre: 11,
}

export interface Span { start: number; end: number }
export interface DateHit extends Span { date: Date }
export interface TimeHit extends Span { h: number; m: number; endH?: number; endM?: number }

function futureDate(day: number, month: number, year?: number) {
  const now = startOfDay(new Date())
  let d = new Date(year ?? now.getFullYear(), month, day)
  if (!year && d < now) d = new Date(now.getFullYear() + 1, month, day)
  return d
}

/** Busca una referencia de fecha en el texto normalizado. */
export function findDate(n: string): DateHit | null {
  const today = startOfDay(new Date())
  const rules: [RegExp, (m: RegExpExecArray) => Date | null][] = [
    [/\bpasado\s+manana\b/, () => addDays(today, 2)],
    [/(?<!(?:la|esta)\s)\b(?:para\s+)?manana\b/, () => addDays(today, 1)],
    [/\b(?:para\s+)?hoy\b|\besta\s+(?:tarde|noche|manana)\b/, () => today],
    [new RegExp(`\\b(?:dentro\\s+de|en)\\s+${NUM}\\s+(dias?|semanas?)\\b`), (m) => {
      const k = toNum(m[1]); if (isNaN(k)) return null
      return m[2].startsWith('semana') ? addWeeks(today, k) : addDays(today, k)
    }],
    [/\b(?:la\s+)?(?:semana\s+que\s+viene|proxima\s+semana)\b/, () => addDays(startOfWeek(today, { weekStartsOn: 1 }), 7)],
    [/\b(?:este\s+)?(?:fin\s+de\s+semana|finde)\b/, () => (today.getDay() === 6 || today.getDay() === 0 ? today : nextDay(today, 6))],
    [/\b(?:para\s+)?(?:el\s+proximo\s+|el\s+|este\s+|proximo\s+)?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)(?:\s+que\s+viene)?\b/, (m) => {
      const wd = WEEKDAYS[m[1]]
      return today.getDay() === wd ? addDays(today, 7) : nextDay(today, wd)
    }],
    [/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/, (m) => {
      const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : undefined
      return futureDate(Number(m[1]), Number(m[2]) - 1, y)
    }],
    [/\b(?:el\s+)?(?:dia\s+)?(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(?:\s+de\s+(\d{4}))?\b/, (m) =>
      futureDate(Number(m[1]), MONTHS[m[2]], m[3] ? Number(m[3]) : undefined)],
    [/\bel\s+(?:dia\s+)?(\d{1,2})\b(?!\s*(?:h\b|:|horas|minutos))/, (m) => {
      const d = Number(m[1]); if (d < 1 || d > 31) return null
      let date = new Date(today.getFullYear(), today.getMonth(), d)
      if (date < today) date = new Date(today.getFullYear(), today.getMonth() + 1, d)
      return date
    }],
  ]
  for (const [re, fn] of rules) {
    const m = re.exec(n)
    if (m) {
      const date = fn(m)
      if (date) return { date, start: m.index, end: m.index + m[0].length }
    }
  }
  return null
}

function adjust(h: number, qual?: string) {
  if (!qual) return h
  if (/tarde|noche|pm/.test(qual) && h < 12) return h + 12
  if (/manana|madrugada|am/.test(qual) && h === 12) return 0
  return h
}

/** Busca una hora: "a las 10", "10:30", "a las 5 y media de la tarde", "de 10 a 12". */
export function findTime(n: string): TimeHit | null {
  const Q = '(?:\\s+(?:de\\s+la\\s+|por\\s+la\\s+)?(manana|tarde|noche|madrugada)|\\s*(am|pm))?'
  const range = new RegExp(`\\b(?:de|desde\\s+las?)\\s+(\\d{1,2})(?::(\\d{2}))?\\s*(?:h\\s*)?(?:a|hasta)\\s+(?:las?\\s+)?(\\d{1,2})(?::(\\d{2}))?(?:\\s*h\\b)?${Q}`).exec(n)
  if (range) {
    const q = range[5] ?? range[6]
    let h = adjust(Number(range[1]), q), eh = adjust(Number(range[3]), q)
    if (!q && h < 8) { h += 12; eh += 12 }
    if (eh < h) eh += 12
    if (h < 24 && eh < 24) {
      return { h, m: Number(range[2] ?? 0), endH: eh, endM: Number(range[4] ?? 0), start: range.index, end: range.index + range[0].length }
    }
  }
  const at = new RegExp(`\\b(?:a\\s+las?|sobre\\s+las?|hacia\\s+las?)\\s+(\\d{1,2})(?::(\\d{2})|\\s+y\\s+(media|cuarto)|\\s+menos\\s+cuarto)?(?:\\s*(?:h\\b|horas\\b))?${Q}`).exec(n)
  const clock = /\b(\d{1,2}):(\d{2})\s*(?:h\b)?(?:\s*(am|pm))?/.exec(n)
  const hh = /\b(\d{1,2})\s*h\b(?!oras)/.exec(n)
  const noon = /\b(?:al\s+)?mediodia\b/.exec(n)
  if (at) {
    let h = Number(at[1]), m = at[2] ? Number(at[2]) : 0
    if (at[3] === 'media') m = 30
    if (at[3] === 'cuarto') m = 15
    if (/menos cuarto/.test(at[0])) { h -= 1; m = 45 }
    const q = at[4] ?? at[5]
    h = adjust(h, q)
    if (!q && h >= 1 && h < 8) h += 12 // "a las 5" se interpreta como 17:00
    if (h < 24) return { h, m, start: at.index, end: at.index + at[0].length }
  }
  if (clock) {
    const h = adjust(Number(clock[1]), clock[3])
    if (h < 24) return { h, m: Number(clock[2]), start: clock.index, end: clock.index + clock[0].length }
  }
  if (hh && Number(hh[1]) < 24) return { h: Number(hh[1]), m: 0, start: hh.index, end: hh.index + hh[0].length }
  if (noon) return { h: 12, m: 0, start: noon.index, end: noon.index + noon[0].length }
  return null
}

export function findDuration(n: string): (Span & { minutes: number }) | null {
  const m = new RegExp(`\\b(?:durante\\s+|por\\s+)?${NUM}\\s*(?:y\\s+(media)\\s+)?(horas?|h|minutos?|min)\\b(?:\\s+y\\s+media)?`).exec(n)
  if (!m) {
    const half = /\b(?:media\s+hora)\b/.exec(n)
    if (half) return { minutes: 30, start: half.index, end: half.index + half[0].length }
    return null
  }
  const k = toNum(m[1]); if (isNaN(k)) return null
  let minutes = m[3].startsWith('h') ? k * 60 : k
  if (m[2] || /y media$/.test(m[0])) minutes += 30
  return { minutes, start: m.index, end: m.index + m[0].length }
}

export function findPriority(n: string): (Span & { priority: Priority }) | null {
  const rules: [RegExp, Priority][] = [
    [/\b(?:con\s+)?(?:prioridad\s+alta|alta\s+prioridad|urgente|muy\s+importante|importante)\b/, 'alta'],
    [/\b(?:con\s+)?(?:prioridad\s+baja|baja\s+prioridad|sin\s+prisa|poco\s+importante)\b/, 'baja'],
    [/\b(?:con\s+)?(?:prioridad\s+media|media\s+prioridad)\b/, 'media'],
  ]
  for (const [re, p] of rules) {
    const m = re.exec(n)
    if (m) return { priority: p, start: m.index, end: m.index + m[0].length }
  }
  return null
}

export function findCategory(n: string, categories: string[], subjectNames: string[]): { category?: string; span?: Span } {
  const explicit = /\b(?:en\s+(?:la\s+)?categoria|categoria)\s+(\w+)/.exec(n)
  if (explicit) {
    const c = categories.find((c) => norm(c) === explicit[1])
    if (c) return { category: c, span: { start: explicit.index, end: explicit.index + explicit[0].length } }
  }
  const tag = new RegExp(`\\b(?:de|para|en)\\s+(?:la\\s+)?(${categories.map(norm).join('|')})\\b`).exec(n)
  if (tag) {
    const c = categories.find((c) => norm(c) === tag[1])
    // "universidad", "trabajo"... como etiqueta explícita al final de la frase
    if (c && tag.index + tag[0].length >= n.trimEnd().length - 1) return { category: c, span: { start: tag.index, end: tag.index + tag[0].length } }
  }
  const has = (re: RegExp) => re.test(n)
  if (subjectNames.some((s) => s && n.includes(norm(s))) || has(/\b(estudiar|estudio|repasar|examen|clase|asignatura|practica|tema|universidad|uni|apuntes|tfg|tfm|ejercicios|entrega|deberes)\b/)) return { category: 'Universidad' }
  if (has(/\b(trabajo|reunion|informe|cliente|oficina|jefe|correo|email|presupuesto|factura)\b/)) return { category: 'Trabajo' }
  if (has(/\b(proyecto|desarrollar|programar|app|web|portfolio)\b/)) return { category: 'Proyectos' }
  if (has(/\b(comprar|llamar|medico|dentista|gimnasio|casa|limpiar|cocinar|familia|cumpleanos|banco|recoger)\b/)) return { category: 'Personal' }
  return {}
}

/** Elimina los tramos indicados del texto original y limpia conectores sobrantes. */
export function cutSpans(original: string, spans: (Span | null | undefined)[]) {
  const sorted = spans.filter((s): s is Span => !!s).sort((a, b) => b.start - a.start)
  let out = original
  for (const s of sorted) out = out.slice(0, s.start) + ' ' + out.slice(s.end)
  out = out
    .replace(/\s+/g, ' ')
    .replace(/^[\s,:;.-]+|[\s,:;.-]+$/g, '')
    .replace(/\s+(?:para|el|la|a|de|en|y|que)$/i, '')
    .replace(/^(?:que|de|para|a)\s+/i, '')
    .trim()
  return out ? out.charAt(0).toUpperCase() + out.slice(1) : out
}

export function applyTime(date: Date, t: { h: number; m: number }) {
  return setMinutes(setHours(date, t.h), t.m)
}

/** Similitud simple entre textos (0..1) para localizar tareas/notas por su nombre. */
export function similarity(a: string, b: string) {
  const A = norm(a), B = norm(b)
  if (!A || !B) return 0
  if (A === B) return 1
  if (B.includes(A) || A.includes(B)) return 0.85
  const stop = new Set(['de', 'la', 'el', 'los', 'las', 'un', 'una', 'a', 'y', 'en', 'para', 'con', 'mi', 'tarea'])
  const ta = A.split(/\W+/).filter((w) => w.length > 1 && !stop.has(w))
  const tb = new Set(B.split(/\W+/).filter((w) => w.length > 1 && !stop.has(w)))
  if (!ta.length || !tb.size) return 0
  const hits = ta.filter((w) => tb.has(w) || [...tb].some((x) => x.startsWith(w.slice(0, 5)) && w.length >= 4)).length
  return hits / Math.max(ta.length, tb.size) * 0.8
}

export function bestMatch<T>(query: string, items: T[], key: (t: T) => string, min = 0.3) {
  return items
    .map((it) => ({ it, score: similarity(query, key(it)) }))
    .filter((x) => x.score >= min)
    .sort((a, b) => b.score - a.score)
}
