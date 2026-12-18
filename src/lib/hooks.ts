import { useEffect, useMemo, useState } from 'react'
import { useStore } from './store'
import { useGoogle } from './google'
import { mergeEvents } from './logic'
import type { CalEvent } from './types'

export function useEvents(): CalEvent[] {
  const google = useGoogle((s) => s.events)
  const local = useStore((s) => s.localEvents)
  return useMemo(() => mergeEvents(google, local), [google, local])
}

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}

// --- Enrutado por hash (compatible con GitHub Pages sin configuración) ---
export function useRoute() {
  const get = () => window.location.hash.replace(/^#/, '') || '/'
  const [route, setRoute] = useState(get)
  useEffect(() => {
    const on = () => setRoute(get())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

export const navigate = (path: string) => {
  window.location.hash = path
}
