/**
 * POST /api/clara/voice  { text, format: 'mp3' | 'pcm' }  → audio of Clara reading the text
 *
 * Clara's own voice, made in ElevenLabs. Works signed in or out (the examples are read aloud
 * too); the rate limit keeps it from being used as a free voice service.
 *
 * Netlify environment variables: ELEVENLABS_API_KEY, ELEVENLABS_VOICE_ID, optional ELEVENLABS_MODEL
 */
import type { Config } from '@netlify/functions'
import { ClaraError, speakAs } from '../../server/clara'

export default async (req: Request) => {
  const { text, format } = (await req.json().catch(() => ({}))) as { text?: unknown; format?: unknown }
  try {
    return await speakAs(
      fetch,
      { apiKey: Netlify.env.get('ELEVENLABS_API_KEY'), voiceId: Netlify.env.get('ELEVENLABS_VOICE_ID'), model: Netlify.env.get('ELEVENLABS_MODEL') },
      text,
      format,
    )
  } catch (e) {
    if (e instanceof ClaraError && e.code === 'bad_request') return Response.json({ error: e.message }, { status: 400 })
    if (e instanceof ClaraError && e.code === 'not_ready') return Response.json({ error: 'not_ready' }, { status: 503 })
    console.error('clara voice failed', e)
    return Response.json({ error: 'failed' }, { status: 502 })
  }
}

export const config: Config = {
  path: '/api/clara/voice',
  method: 'POST',
  rateLimit: { windowLimit: 40, windowSize: 60, aggregateBy: ['ip', 'domain'] },
}
