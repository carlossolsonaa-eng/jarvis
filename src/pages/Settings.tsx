import { useRef, useState, type ReactNode } from 'react'
import {
  User, Palette, LayoutGrid, Bell, Link2, Database, Power, Clock, Download, Upload, Trash2, RefreshCw, CloudUpload, CloudDownload, Copy, Check, ShieldCheck,
} from 'lucide-react'
import { useStore, exportData, validateImport, defaultSettings } from '../lib/store'
import { useGoogle, connectGoogle, disconnectGoogle, refreshEvents, pushToDrive, syncFromDrive, resetGoogleClient } from '../lib/google'
import { loadDemoData, hasDemo } from '../lib/demo'
import { requestNotificationPermission, notificationsSupported } from '../lib/notify'
import type { ModuleKey } from '../lib/types'
import { Panel, PageHeader, ConfirmButton } from '../components/ui'

const PRESETS = [
  { name: 'Gotham', a: '#FFC72C', b: '#2EC5FF' },
  { name: 'Wayne', a: '#E8E8E8', b: '#4FA3FF' },
  { name: 'Alerta', a: '#FF4D5E', b: '#FFC72C' },
  { name: 'Táctico', a: '#5EF0A0', b: '#2EC5FF' },
  { name: 'Ámbar', a: '#FF9F1C', b: '#9B8CFF' },
]
const MODULE_LABELS: Record<ModuleKey, string> = {
  calendar: 'Calendario', studies: 'Estudios', tasks: 'Tareas', notes: 'Notas', goals: 'Objetivos',
  stats: 'Productividad', assistant: 'Asistente', notifications: 'Centro de avisos',
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode }) {
  return (
    <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer">
      <span className="text-steel-200">{label}</span>
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
        className={`relative w-10 h-5 rounded-full transition-colors ${checked ? 'bg-accent' : 'bg-steel-600'}`}>
        <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-cave-950 transition-all ${checked ? 'left-5.5' : 'left-0.5'}`} />
      </button>
    </label>
  )
}

export function Settings() {
  const st = useStore()
  const s = st.settings
  const g = useGoogle()
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')
  const [copied, setCopied] = useState(false)
  const [clientId, setClientId] = useState(s.google.clientId)
  const appUrl = window.location.origin + window.location.pathname
  const isLocal = /localhost|127\.0\.0\.1/.test(window.location.hostname)
  const psCommand = `$u='${appUrl}'; $e="\${env:ProgramFiles(x86)}\\Microsoft\\Edge\\Application\\msedge.exe"; $s=(New-Object -ComObject WScript.Shell).CreateShortcut("$([Environment]::GetFolderPath('Startup'))\\JARVIS.lnk"); $s.TargetPath=$e; $s.Arguments="--app=$u --start-maximized"; $s.IconLocation="$e,0"; $s.Save(); 'Acceso directo de inicio creado'`

  const setNotif = (p: Partial<typeof s.notifications>) => st.setSettings({ notifications: { ...s.notifications, ...p } })
  const setGoogle = (p: Partial<typeof s.google>) => st.setSettings({ google: { ...s.google, ...p } })

  function doExport() {
    const blob = new Blob([JSON.stringify(exportData(), null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `jarvis-copia-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
    setMsg('Copia de seguridad descargada.')
  }
  async function doImport(f: File) {
    try {
      const data = validateImport(JSON.parse(await f.text()))
      localStorage.setItem('jarvis-backup-before-import', JSON.stringify(exportData()))
      st.replaceAll(data)
      setMsg('Datos importados correctamente.')
    } catch (e) {
      setMsg(`No se pudo importar: ${(e as Error).message}`)
    }
  }

  return (
    <div>
      <PageHeader title="Configuración" subtitle="Personalización, módulos, conexiones y datos" />
      {msg && <div className="mb-4 text-sm text-ok">{msg}</div>}
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Perfil" icon={<User size={14} />}>
          <div className="grid sm:grid-cols-2 gap-3">
            <div><label className="label" htmlFor="u-n">Tu nombre</label><input id="u-n" className="input" value={s.userName} onChange={(e) => st.setSettings({ userName: e.target.value })} /></div>
            <div><label className="label" htmlFor="a-n">Nombre del asistente</label><input id="a-n" className="input" value={s.assistantName} maxLength={16} onChange={(e) => st.setSettings({ assistantName: e.target.value || 'JARVIS' })} /></div>
          </div>
        </Panel>

        <Panel title="Apariencia" icon={<Palette size={14} />}>
          <div className="flex flex-wrap gap-2 mb-3">
            {PRESETS.map((p) => (
              <button key={p.name} className={`btn btn-sm ${s.accent === p.a && s.accent2 === p.b ? 'border-accent' : ''}`} onClick={() => st.setSettings({ accent: p.a, accent2: p.b })}>
                <span className="w-3 h-3 rounded-sm" style={{ background: p.a }} /><span className="w-3 h-3 rounded-sm" style={{ background: p.b }} />{p.name}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="c-1">Color principal</label><input id="c-1" type="color" className="input h-10 p-1" value={s.accent} onChange={(e) => st.setSettings({ accent: e.target.value })} /></div>
            <div><label className="label" htmlFor="c-2">Color secundario</label><input id="c-2" type="color" className="input h-10 p-1" value={s.accent2} onChange={(e) => st.setSettings({ accent2: e.target.value })} /></div>
          </div>
        </Panel>

        <Panel title="Módulos" icon={<LayoutGrid size={14} />}>
          <div className="grid sm:grid-cols-2 gap-x-6">
            {(Object.keys(MODULE_LABELS) as ModuleKey[]).map((k) => (
              <Toggle key={k} label={MODULE_LABELS[k]} checked={s.modules[k]} onChange={(v) => st.setSettings({ modules: { ...s.modules, [k]: v } })} />
            ))}
          </div>
        </Panel>

        <Panel title="Notificaciones" icon={<Bell size={14} />}>
          <Toggle label="Notificaciones del navegador" checked={s.notifications.browser} onChange={async (v) => {
            if (v && notificationsSupported() && Notification.permission !== 'granted') {
              const r = await requestNotificationPermission()
              if (r !== 'granted') { setMsg('El navegador no ha concedido permiso para notificaciones.'); return }
            }
            setNotif({ browser: v })
          }} />
          <Toggle label="Avisar de tareas atrasadas" checked={s.notifications.overdue} onChange={(v) => setNotif({ overdue: v })} />
          <Toggle label="Avisar de exámenes y entregas (7 días)" checked={s.notifications.exams} onChange={(v) => setNotif({ exams: v })} />
          <div className="flex items-center justify-between gap-3 py-1.5">
            <label htmlFor="n-min" className="text-steel-200">Antelación de eventos (min)</label>
            <input id="n-min" type="number" min={0} max={240} className="input w-24" value={s.notifications.eventMinutesBefore} onChange={(e) => setNotif({ eventMinutesBefore: Number(e.target.value) })} />
          </div>
        </Panel>

        <Panel className="xl:col-span-2" title="Conexiones · Google Calendar y Google Drive" icon={<Link2 size={14} />} blue>
          <div className="grid lg:grid-cols-2 gap-5">
            <div className="space-y-3">
              <div>
                <label className="label" htmlFor="g-id">OAuth Client ID de Google (tipo «Aplicación web»)</label>
                <div className="flex gap-2">
                  <input id="g-id" className="input font-mono text-xs" value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="xxxxxxxx.apps.googleusercontent.com" />
                  <button className="btn" onClick={() => { setGoogle({ clientId: clientId.trim() }); resetGoogleClient(); setMsg('Client ID guardado.') }}>Guardar</button>
                </div>
                <p className="text-[12px] text-steel-500 mt-1">El Client ID es público por diseño (no es una clave secreta). Nunca pegues aquí un «client secret». Guía paso a paso en el README.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`chip ${g.status === 'connected' ? 'text-ok' : g.status === 'expired' ? 'text-accent' : 'text-steel-400'}`}>
                  {{ unconfigured: 'Sin configurar', disconnected: 'Desconectado', connecting: 'Conectando…', connected: 'Conectado', expired: 'Sesión caducada', error: 'Error' }[g.status]}
                </span>
                {g.status !== 'connected' && <button className="btn btn-primary" disabled={!s.google.clientId || g.status === 'connecting'} onClick={() => void connectGoogle(true)}><Link2 size={15} /> {g.status === 'expired' ? 'Reconectar' : 'Conectar con Google'}</button>}
                {g.status === 'connected' && <>
                  <button className="btn" onClick={() => void refreshEvents()}><RefreshCw size={15} className={g.loading ? 'animate-spin' : ''} /> Actualizar eventos</button>
                  <ConfirmButton className="btn btn-danger" onConfirm={disconnectGoogle}>Desconectar</ConfirmButton>
                </>}
              </div>
              {g.error && <p className="text-sm text-alert">{g.error}</p>}
              <Toggle label="Reconexión automática al primer clic (cuando caduca la sesión de 1 h)" checked={s.google.autoReconnect} onChange={(v) => setGoogle({ autoReconnect: v })} />
              <p className="text-[12px] text-steel-500">
                La contraseña se introduce solo en la ventana oficial de Google. Permisos solicitados: eventos de Calendar (leer/crear),
                lista de calendarios y una carpeta privada de la app en Drive (no ve tus archivos).
              </p>
            </div>
            <div className="space-y-3">
              {g.status === 'connected' && g.calendars.length > 0 && (
                <div>
                  <div className="label">Calendarios a mostrar</div>
                  <ul className="space-y-1 max-h-40 overflow-y-auto scroll-thin">
                    {g.calendars.map((c) => {
                      const id = c.primary ? 'primary' : c.id
                      const on = s.google.calendarIds.includes(id)
                      return (
                        <li key={c.id}>
                          <label className="flex items-center gap-2 text-sm">
                            <input type="checkbox" className="check" checked={on} onChange={() => {
                              const next = on ? s.google.calendarIds.filter((x) => x !== id) : [...s.google.calendarIds, id]
                              setGoogle({ calendarIds: next.length ? next : ['primary'] })
                              setTimeout(() => void refreshEvents(), 50)
                            }} />
                            <span className="w-2.5 h-2.5 rounded-sm" style={{ background: c.backgroundColor }} />{c.summary}{c.primary && ' (principal)'}
                          </label>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}
              <Toggle label="Sincronizar mis datos con Google Drive (copia automática y uso en varios dispositivos)" checked={s.google.driveSync} onChange={(v) => setGoogle({ driveSync: v })} />
              {g.status === 'connected' && s.google.driveSync && (
                <div className="flex flex-wrap gap-2 items-center">
                  <button className="btn btn-sm" onClick={() => void pushToDrive()}><CloudUpload size={14} /> Subir ahora</button>
                  <ConfirmButton className="btn btn-sm" label="¿Reemplazar datos locales?" onConfirm={() => void syncFromDrive(true)}><CloudDownload size={14} /> Descargar de Drive</ConfirmButton>
                  {g.syncMessage && <span className={`text-[12px] ${g.sync === 'error' ? 'text-alert' : 'text-steel-400'}`}>{g.syncMessage}</span>}
                </div>
              )}
            </div>
          </div>
        </Panel>

        <Panel title="Horario y planificación" icon={<Clock size={14} />}>
          <div className="grid grid-cols-3 gap-3">
            <div><label className="label" htmlFor="w-s">Inicio jornada</label><input id="w-s" type="time" className="input" value={s.workday.start} onChange={(e) => st.setSettings({ workday: { ...s.workday, start: e.target.value } })} /></div>
            <div><label className="label" htmlFor="w-e">Fin jornada</label><input id="w-e" type="time" className="input" value={s.workday.end} onChange={(e) => st.setSettings({ workday: { ...s.workday, end: e.target.value } })} /></div>
            <div><label className="label" htmlFor="w-b">Bloque estudio (min)</label><input id="w-b" type="number" min={25} step={5} className="input" value={s.studyBlockMinutes} onChange={(e) => st.setSettings({ studyBlockMinutes: Number(e.target.value) })} /></div>
          </div>
          <p className="text-[12px] text-steel-500 mt-2">Se usa para calcular huecos libres, el plan de estudio y la organización semanal.</p>
        </Panel>

        <Panel title="Datos" icon={<Database size={14} />}>
          <p className="text-sm text-steel-400 mb-3">
            Tus datos se guardan en este navegador (almacenamiento local) y, si lo activas, en una carpeta privada de tu Google Drive.
            Actualizar la aplicación no borra nada.
          </p>
          <div className="flex flex-wrap gap-2">
            <button className="btn" onClick={doExport}><Download size={15} /> Exportar copia</button>
            <button className="btn" onClick={() => fileRef.current?.click()}><Upload size={15} /> Importar copia</button>
            <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void doImport(f); e.target.value = '' }} />
            {hasDemo()
              ? <ConfirmButton className="btn" label="¿Eliminar ejemplos?" onConfirm={() => { st.clearDemo(); setMsg('Datos de ejemplo eliminados.') }}><Trash2 size={15} /> Eliminar datos de ejemplo</ConfirmButton>
              : <button className="btn" onClick={() => { loadDemoData(); setMsg('Datos de ejemplo cargados (marcados como «ejemplo»).') }}>Cargar datos de ejemplo</button>}
            <ConfirmButton className="btn btn-danger" label="¿Borrar TODO?" onConfirm={() => { localStorage.setItem('jarvis-backup-before-wipe', JSON.stringify(exportData())); st.wipe(); setMsg('Todos los datos borrados (se guardó una copia interna de emergencia).') }}><Trash2 size={15} /> Borrar todo</ConfirmButton>
            <button className="btn btn-ghost" onClick={() => st.setSettings({ ...defaultSettings, userName: s.userName, google: s.google, onboarded: true })}>Restablecer ajustes</button>
          </div>
        </Panel>

        <Panel className="xl:col-span-2" title="Inicio automático con Windows" icon={<Power size={14} />}>
          <ol className="list-decimal pl-5 space-y-2 text-sm text-steel-300">
            <li><b>Opción recomendada (PWA):</b> en Edge o Chrome, abre JARVIS desde su dirección pública y pulsa el icono «Instalar aplicación» de la barra de direcciones. En Edge: <i>edge://apps</i> → JARVIS → «Iniciar automáticamente al iniciar sesión».</li>
            <li><b>Opción alternativa:</b> ejecuta este comando una vez en PowerShell. Crea un acceso directo en la carpeta Inicio de Windows que abre JARVIS en una ventana propia de Edge (sin servidores ni procesos en segundo plano):</li>
          </ol>
          {isLocal && <p className="text-accent text-sm mt-2">Estás en una dirección local. Abre esta página desde la URL pública (GitHub Pages / Cloudflare Pages) para que el comando use la dirección correcta.</p>}
          <div className="mt-2 relative">
            <pre className="input font-mono text-[11px] whitespace-pre-wrap break-all pr-12">{psCommand}</pre>
            <button className="btn btn-sm absolute top-2 right-2" onClick={() => { void navigator.clipboard.writeText(psCommand); setCopied(true); setTimeout(() => setCopied(false), 2000) }} aria-label="Copiar comando">
              {copied ? <Check size={14} /> : <Copy size={14} />}
            </button>
          </div>
          <p className="text-[12px] text-steel-500 mt-2">Para desactivarlo: Win+R → <code>shell:startup</code> → borra «JARVIS.lnk».</p>
        </Panel>

        <Panel className="xl:col-span-2" title="Servicios y costes" icon={<ShieldCheck size={14} />}>
          <ul className="grid md:grid-cols-2 gap-x-6 gap-y-1 text-sm">
            <li className="flex justify-between"><span>Alojamiento (GitHub Pages / Cloudflare Pages)</span><span className="text-ok">0 €</span></li>
            <li className="flex justify-between"><span>Google Calendar API (cuota gratuita)</span><span className="text-ok">0 €</span></li>
            <li className="flex justify-between"><span>Google Drive API · carpeta de la app</span><span className="text-ok">0 €</span></li>
            <li className="flex justify-between"><span>Asistente: intérprete por reglas en el navegador</span><span className="text-ok">0 €</span></li>
            <li className="flex justify-between"><span>Librerías (React, Tailwind, Lucide, date-fns, Zustand)</span><span className="text-ok">0 € · código abierto</span></li>
            <li className="flex justify-between"><span>Servidores propios, IA de pago, suscripciones</span><span className="text-steel-400">ninguno</span></li>
          </ul>
        </Panel>
      </div>
    </div>
  )
}
