import { useMemo, useState } from 'react'
import { Plus, Search, Pin, PinOff, Trash2, NotebookPen, FolderOpen } from 'lucide-react'
import { useStore, uid, nowIso } from '../lib/store'
import { fmt } from '../lib/dates'
import type { Note } from '../lib/types'
import { Panel, Empty, PageHeader, ConfirmButton } from '../components/ui'

export function Notes() {
  const { notes, add, update, remove } = useStore()
  const [q, setQ] = useState('')
  const [folder, setFolder] = useState('')
  const [activeId, setActiveId] = useState<string | null>(null)
  const folders = useMemo(() => [...new Set(notes.map((n) => n.folder || 'General'))].sort(), [notes])
  const list = useMemo(() => {
    const nq = q.toLowerCase()
    return notes
      .filter((n) => (!folder || (n.folder || 'General') === folder) && (!nq || (n.title + ' ' + n.content + ' ' + n.tags.join(' ')).toLowerCase().includes(nq)))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt))
  }, [notes, q, folder])
  const active = notes.find((n) => n.id === activeId) ?? null

  function create() {
    const n: Note = { id: uid(), title: 'Nueva nota', content: '', folder: folder || 'General', tags: [], pinned: false, createdAt: nowIso(), updatedAt: nowIso() }
    add('notes', n)
    setActiveId(n.id)
  }
  const patch = (p: Partial<Note>) => active && update('notes', active.id, { ...p, updatedAt: nowIso() })

  return (
    <div>
      <PageHeader title="Notas" subtitle={`${notes.length} notas · ${folders.length} carpetas`} actions={<button className="btn btn-primary" onClick={create}><Plus size={16} /> Nueva nota</button>} />
      <div className="grid gap-4 lg:grid-cols-12">
        <Panel className="lg:col-span-4" bodyClass="space-y-3">
          <div className="relative">
            <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-steel-500" />
            <input className="input pl-8" placeholder="Buscar en notas…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar notas" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button className={`chip ${!folder ? 'text-accent' : 'text-steel-400'}`} onClick={() => setFolder('')}>Todas</button>
            {folders.map((f) => <button key={f} className={`chip ${folder === f ? 'text-accent' : 'text-steel-400'}`} onClick={() => setFolder(f)}><FolderOpen size={10} />{f}</button>)}
          </div>
          {list.length ? (
            <ul className="space-y-1 max-h-[60vh] overflow-y-auto scroll-thin pr-1">
              {list.map((n) => (
                <li key={n.id}>
                  <button onClick={() => setActiveId(n.id)} className={`w-full text-left rounded px-3 py-2 border transition-colors ${activeId === n.id ? 'border-accent/60 bg-accent/5' : 'border-transparent hover:bg-white/3'}`}>
                    <div className="flex items-center gap-1.5 text-steel-200 font-semibold truncate">{n.pinned && <Pin size={12} className="text-accent shrink-0" />}{n.title || 'Sin título'}</div>
                    <div className="text-[12px] text-steel-400 truncate">{n.content.split('\n')[0] || '—'}</div>
                    <div className="text-[10px] text-steel-500 uppercase tracking-wider mt-0.5">{n.folder || 'General'} · {fmt(new Date(n.updatedAt), 'd MMM HH:mm')}</div>
                  </button>
                </li>
              ))}
            </ul>
          ) : <Empty icon={<NotebookPen size={28} />} text={q ? 'Sin resultados.' : 'Aún no hay notas.'} />}
        </Panel>
        <Panel className="lg:col-span-8" bodyClass="h-full">
          {active ? (
            <div className="flex flex-col gap-3 h-full">
              <div className="flex gap-2 items-center">
                <input className="input text-lg font-semibold" value={active.title} onChange={(e) => patch({ title: e.target.value })} aria-label="Título de la nota" />
                <button className="btn btn-ghost btn-sm" onClick={() => patch({ pinned: !active.pinned })} aria-label={active.pinned ? 'Desfijar' : 'Fijar'}>{active.pinned ? <PinOff size={16} /> : <Pin size={16} />}</button>
                <ConfirmButton onConfirm={() => { remove('notes', active.id); setActiveId(null) }}><Trash2 size={16} /></ConfirmButton>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="label" htmlFor="n-f">Carpeta</label><input id="n-f" className="input" list="folders" value={active.folder} onChange={(e) => patch({ folder: e.target.value })} /></div>
                <div><label className="label" htmlFor="n-t">Etiquetas (separadas por comas)</label><input id="n-t" className="input" value={active.tags.join(', ')} onChange={(e) => patch({ tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) })} /></div>
                <datalist id="folders">{folders.map((f) => <option key={f} value={f} />)}</datalist>
              </div>
              <textarea className="input flex-1 min-h-[45vh] font-mono text-sm leading-relaxed" value={active.content} onChange={(e) => patch({ content: e.target.value })} placeholder="Escribe aquí…" aria-label="Contenido" />
              <div className="text-[11px] text-steel-500">Guardado automático · creada {fmt(new Date(active.createdAt), "d MMM yyyy")} · editada {fmt(new Date(active.updatedAt), 'd MMM HH:mm')}</div>
            </div>
          ) : <Empty icon={<NotebookPen size={34} />} text="Selecciona una nota o crea una nueva." />}
        </Panel>
      </div>
    </div>
  )
}
