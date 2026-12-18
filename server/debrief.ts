/**
 * One turn of the post-visit debrief chat, streamed back to the browser as plain text.
 */
import type Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import { FALLBACK, MODEL, type Claude } from './ai'
import { debriefSystem, type Recap, type Utterance } from './visits'

export type Said = { role: 'user' | 'assistant'; content: string }

const OPENER = 'I just finished my visit. Can we go over it?'
export const KEEP_TURNS = 40
export const SORRY = "Sorry, I lost my train of thought there. Could you ask me that again?"

/** Chat history for Claude: always starts with the person, and alternates cleanly. */
export function debriefMessages(history: Said[], message: string): Anthropic.Beta.BetaMessageParam[] {
  const recent = history.slice(-KEEP_TURNS)
  const all: Said[] = [{ role: 'user', content: OPENER }, ...recent, { role: 'user', content: message }]
  const out: Anthropic.Beta.BetaMessageParam[] = []
  for (const m of all) {
    const last = out[out.length - 1]
    if (last && last.role === m.role) last.content = `${last.content}\n\n${m.content}`
    else out.push({ role: m.role, content: m.content })
  }
  return out
}

export async function chatTurn(
  db: SupabaseClient,
  claude: Claude,
  userId: string,
  visitId: string,
  message: string,
): Promise<{ stream: ReadableStream<Uint8Array> } | { error: string; status: number }> {
  const { data: visit } = await db
    .from('visits')
    .select('id, user_id, status, recap, transcript, started_at')
    .eq('id', visitId)
    .maybeSingle()
  if (!visit || visit.user_id !== userId) return { error: 'Visit not found.', status: 404 }
  if (visit.status !== 'ready') return { error: 'Clara is still working on this visit.', status: 409 }

  const { data: rows } = await db
    .from('visit_messages')
    .select('role, content')
    .eq('visit_id', visitId)
    .order('created_at', { ascending: true })
  const history = (rows ?? []) as Said[]

  const { error } = await db.from('visit_messages').insert({ visit_id: visitId, user_id: userId, role: 'user', content: message })
  if (error) return { error: 'Could not save your message.', status: 500 }

  const date = new Date(visit.started_at).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'America/New_York' })
  const system = debriefSystem(visit.recap as Recap, (visit.transcript ?? []) as Utterance[], date)

  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let said = ''
      try {
        const reply = claude.beta.messages.stream({
          model: MODEL,
          max_tokens: 4000,
          betas: [...FALLBACK.betas],
          fallbacks: FALLBACK.fallbacks,
          // the visit is the same on every turn, so it's cached after the first message
          system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
          messages: debriefMessages(history, message),
          output_config: { effort: 'low' },
        })
        for await (const event of reply) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
            said += event.delta.text
            controller.enqueue(encoder.encode(event.delta.text))
          }
        }
        const final = await reply.finalMessage()
        if (final.stop_reason === 'refusal' || !said.trim()) {
          const note = said ? `\n\n${SORRY}` : SORRY
          said += note
          controller.enqueue(encoder.encode(note))
        }
      } catch (e) {
        console.error('visit-chat failed', visitId, e)
        const note = said ? `\n\n${SORRY}` : SORRY
        said += note
        controller.enqueue(encoder.encode(note))
      }
      await db.from('visit_messages').insert({ visit_id: visitId, user_id: userId, role: 'assistant', content: said })
      controller.close()
    },
  })
  return { stream }
}
