/**
 * Arquitectura de "cerebros" del asistente.
 *
 * Hoy JARVIS funciona con un intérprete de reglas (rules.ts): es determinista,
 * gratuito, funciona sin conexión y NO finge ser una IA.
 *
 * Para conectar en el futuro un modelo gratuito alojado en la nube, implementa
 * AssistantBrain y regístralo en BRAINS. Recomendación para seguir con coste 0
 * y sin exponer claves en el frontend: un Cloudflare Worker propio (plan gratuito)
 * que reciba { input, context } y llame a Workers AI (cuota diaria gratuita sin tarjeta).
 * El Worker guarda la clave; el frontend solo conoce la URL del Worker.
 *
 * El cerebro externo debería devolver un ChatReply o null (para que actúen las reglas).
 * Las ACCIONES (crear/borrar) deben seguir ejecutándose aquí, en el cliente, a través
 * de las mismas funciones que usan las reglas, para que el modelo nunca toque datos directamente.
 */
import type { ChatAction, ChatSection } from '../types'

export interface ChatReply {
  text: string
  sections?: ChatSection[]
  actions?: ChatAction[]
}

export interface AssistantContext {
  /** Resumen compacto de los datos del usuario que puede enviarse a un modelo. */
  snapshot: () => Record<string, unknown>
}

export interface AssistantBrain {
  id: string
  label: string
  /** true si el cerebro necesita red */
  remote: boolean
  handle(input: string, ctx: AssistantContext): Promise<ChatReply | null>
}

/** Ejemplo (desactivado) de cerebro remoto a través de un endpoint propio. */
export function createWorkerBrain(endpoint: string): AssistantBrain {
  return {
    id: 'worker',
    label: 'Modelo en la nube (Worker propio)',
    remote: true,
    async handle(input, ctx) {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input, context: ctx.snapshot() }),
      })
      if (!r.ok) return null
      return (await r.json()) as ChatReply
    },
  }
}
