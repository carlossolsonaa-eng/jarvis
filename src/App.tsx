import { useEffect } from 'react'
import { useStore } from './lib/store'
import { useRoute } from './lib/hooks'
import { initGoogle, startAutoSync, connectGoogle, useGoogle, refreshEvents } from './lib/google'
import { startNotificationLoop } from './lib/notify'
import { Layout } from './components/Layout'
import { Onboarding } from './components/Onboarding'
import { Dashboard } from './pages/Dashboard'
import { Calendar } from './pages/Calendar'
import { Tasks } from './pages/Tasks'
import { Studies } from './pages/Studies'
import { Notes } from './pages/Notes'
import { Goals } from './pages/Goals'
import { Stats } from './pages/Stats'
import { Assistant } from './pages/Assistant'
import { Alerts } from './pages/Alerts'
import { Settings } from './pages/Settings'

const PAGES: Record<string, () => React.JSX.Element> = {
  '/': Dashboard, '/calendario': Calendar, '/tareas': Tasks, '/estudios': Studies, '/notas': Notes,
  '/objetivos': Goals, '/estadisticas': Stats, '/asistente': Assistant, '/avisos': Alerts, '/configuracion': Settings,
}

export default function App() {
  const route = useRoute()
  const accent = useStore((s) => s.settings.accent)
  const accent2 = useStore((s) => s.settings.accent2)
  const onboarded = useStore((s) => s.settings.onboarded)
  const assistantName = useStore((s) => s.settings.assistantName)

  useEffect(() => {
    document.documentElement.style.setProperty('--accent', accent)
    document.documentElement.style.setProperty('--accent2', accent2)
  }, [accent, accent2])

  useEffect(() => { document.title = `${assistantName} · Centro de Control` }, [assistantName])

  useEffect(() => {
    void initGoogle()
    const stopSync = startAutoSync()
    const stopNotif = startNotificationLoop()
    // Renovación del token de Google con el primer gesto del usuario (los navegadores
    // bloquean ventanas de Google abiertas sin interacción).
    const onFirstClick = () => {
      const { status } = useGoogle.getState()
      if (status === 'expired' && useStore.getState().settings.google.autoReconnect) void connectGoogle(false)
    }
    window.addEventListener('pointerdown', onFirstClick, { once: true })
    // refrescar eventos al volver a la pestaña
    const onVis = () => {
      if (document.visibilityState === 'visible' && useGoogle.getState().status === 'connected') void refreshEvents()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      stopSync(); stopNotif()
      window.removeEventListener('pointerdown', onFirstClick)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  const base = '/' + (route.split('/')[1] ?? '')
  const Page = PAGES[base] ?? Dashboard

  return (
    <>
      <Layout route={base}>
        <Page />
      </Layout>
      {!onboarded && <Onboarding />}
    </>
  )
}
