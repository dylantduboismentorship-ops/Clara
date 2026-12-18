/**
 * GET /api/clara/status  → { voice, live }: whether Clara's own voice (ElevenLabs) and her live
 * face (Simli) are set up. The site hides "Read it to me" until her voice is, so nobody ever
 * hears a robotic stand-in.
 */
import type { Config } from '@netlify/functions'

export default async () => {
  const has = (...keys: string[]) => keys.every((k) => !!Netlify.env.get(k))
  return Response.json(
    { voice: has('ELEVENLABS_API_KEY', 'ELEVENLABS_VOICE_ID'), live: has('SIMLI_API_KEY', 'SIMLI_FACE_ID') },
    { headers: { 'cache-control': 'public, max-age=60' } },
  )
}

export const config: Config = { path: '/api/clara/status', method: 'GET' }
