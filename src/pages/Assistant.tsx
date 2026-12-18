import { Plus, Trash2, MessagesSquare, Terminal } from 'lucide-react'
import { useStore } from '../lib/store'
import { fmt } from '../lib/dates'
import { Panel, PageHeader, ConfirmButton, Empty } from '../components/ui'
import { Chat } from '../components/Chat'

export function Assistant() {
  const { conversations, activeConversationId, newConversation, selectConversation, deleteConversation, settings } = useStore()
  return (
    <div className="h-full flex flex-col">
      <PageHeader
        title={`Asistente ${settings.assistantName}`}
        subtitle="Interacción por texto · intérprete de instrucciones por reglas (sin IA de pago, sin voz)"
        actions={<button className="btn btn-primary" onClick={() => newConversation()}><Plus size={16} /> Nueva conversación</button>}
      />
      <div className="grid gap-4 lg:grid-cols-12 flex-1 min-h-0">
        <Panel className="lg:col-span-3 max-h-[30vh] lg:max-h-none" title="Historial" icon={<MessagesSquare size={14} />} bodyClass="overflow-y-auto scroll-thin">
          {conversations.length ? (
            <ul className="space-y-1">
              {conversations.map((c) => (
                <li key={c.id} className="flex items-center gap-1">
                  <button onClick={() => selectConversation(c.id)} className={`flex-1 min-w-0 text-left rounded px-2.5 py-2 border ${c.id === activeConversationId ? 'border-accent/50 bg-accent/5' : 'border-transparent hover:bg-white/3'}`}>
                    <div className="truncate text-sm text-steel-200">{c.title}</div>
                    <div className="text-[11px] text-steel-500">{fmt(new Date(c.createdAt), 'd MMM HH:mm')} · {c.messages.length} mensajes</div>
                  </button>
                  <ConfirmButton onConfirm={() => deleteConversation(c.id)}><Trash2 size={14} /></ConfirmButton>
                </li>
              ))}
            </ul>
          ) : <Empty text="Sin conversaciones." />}
        </Panel>
        <Panel className="lg:col-span-9 min-h-[60vh]" title="Terminal" icon={<Terminal size={14} />} bodyClass="flex-1 flex flex-col min-h-0">
          <Chat />
        </Panel>
      </div>
    </div>
  )
}
