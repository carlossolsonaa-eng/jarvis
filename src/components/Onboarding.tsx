import { useState } from 'react'
import { useStore } from '../lib/store'
import { loadDemoData } from '../lib/demo'
import { Emblem } from './ui'

export function Onboarding() {
  const setSettings = useStore((s) => s.setSettings)
  const [name, setName] = useState('')
  const [demo, setDemo] = useState(false)
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4 bg-black/85 backdrop-blur">
      <form
        className="panel w-full max-w-md p-7 fade-up text-center"
        onSubmit={(e) => {
          e.preventDefault()
          if (demo) loadDemoData()
          setSettings({ userName: name.trim(), onboarded: true })
        }}
      >
        <div className="flex justify-center mb-4"><Emblem size={88} /></div>
        <h1 className="font-display text-2xl tracking-[.35em] text-accent glow-text">JARVIS</h1>
        <p className="text-steel-400 text-sm mt-1 mb-6 tracking-wide">Inicializando centro de control personal</p>
        <label className="label text-left" htmlFor="ob-name">¿Cómo quieres que te llame?</label>
        <input id="ob-name" className="input mb-4" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Tu nombre" />
        <label className="flex items-center gap-2 text-sm text-left text-steel-300 mb-6">
          <input type="checkbox" className="check" checked={demo} onChange={(e) => setDemo(e.target.checked)} />
          Cargar datos de ejemplo para explorar (se eliminan con un clic desde Configuración)
        </label>
        <button className="btn btn-primary w-full justify-center">Iniciar sistema</button>
      </form>
    </div>
  )
}
