/**
 * Clara's own voice (ElevenLabs) and her live talking face (Simli). Both keys stay here on the
 * server; the browser only ever gets audio back, or a short-lived session token for the video.
 */

type Fetch = typeof fetch

export class ClaraError extends Error {
  constructor(
    public code: 'not_ready' | 'bad_request' | 'upstream',
    message: string,
  ) {
    super(message)
  }
}

/* ---------- voice ---------- */

export type VoiceFormat = 'mp3' | 'pcm'
export type VoiceConfig = { apiKey?: string; voiceId?: string; model?: string }

/** The longest piece of text one request may read. The site sends recaps in smaller pieces. */
export const VOICE_MAX_CHARS = 2500

const OUTPUT: Record<VoiceFormat, { query: string; type: string }> = {
  // mp3 plays in any browser; pcm (16-bit, 16 kHz, mono) is what Simli lip-syncs to
  mp3: { query: 'mp3_44100_128', type: 'audio/mpeg' },
  pcm: { query: 'pcm_16000', type: 'audio/pcm;rate=16000' },
}

/** ElevenLabs' newest, most natural model: the one Clara's voice was designed with. */
export const DEFAULT_VOICE_MODEL = 'eleven_v4'
/** Their long-proven model, used if the newest one ever refuses a request. */
export const BACKUP_VOICE_MODEL = 'eleven_multilingual_v2'

export function voiceRequest(cfg: VoiceConfig, text: unknown, format: unknown): { url: string; init: RequestInit; type: string } {
  if (!cfg.apiKey || !cfg.voiceId) throw new ClaraError('not_ready', 'ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID must be set in Netlify')
  const words = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : ''
  if (!words) throw new ClaraError('bad_request', 'Nothing to read.')
  if (words.length > VOICE_MAX_CHARS) throw new ClaraError('bad_request', 'That is too long to read in one go.')
  const out = OUTPUT[format === 'pcm' ? 'pcm' : 'mp3']
  return {
    url: `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(cfg.voiceId)}/stream?output_format=${out.query}`,
    init: {
      method: 'POST',
      headers: { 'xi-api-key': cfg.apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({
        text: words,
        model_id: cfg.model || DEFAULT_VOICE_MODEL,
        // calm and warm: steady delivery, a touch slower than default for health information
        voice_settings: { stability: 0.55, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true, speed: 0.96 },
      }),
    },
    type: out.type,
  }
}

/** Streams Clara reading `text` straight through to the browser. */
export async function speakAs(fetcher: Fetch, cfg: VoiceConfig, text: unknown, format: unknown): Promise<Response> {
  const { url, init, type } = voiceRequest(cfg, text, format)
  let res = await fetcher(url, init)
  // a request ElevenLabs rejects (not an auth or quota problem): try once more on the proven model
  const model = cfg.model || DEFAULT_VOICE_MODEL
  if ((res.status === 400 || res.status === 422) && model !== BACKUP_VOICE_MODEL) {
    console.warn(`ElevenLabs refused ${model} (${res.status}): ${(await res.text().catch(() => '')).slice(0, 200)}`)
    res = await fetcher(url, voiceRequest({ ...cfg, model: BACKUP_VOICE_MODEL }, text, format).init)
  }
  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => '')
    throw new ClaraError('upstream', `ElevenLabs ${res.status}: ${detail.slice(0, 300)}`)
  }
  return new Response(res.body, { headers: { 'content-type': type, 'cache-control': 'no-store' } })
}

/* ---------- live face ---------- */

export type AvatarConfig = { apiKey?: string; faceId?: string }

/** One live session lasts at most an hour, which covers a long appointment plus the debrief. */
export const SESSION_SECONDS = 3600

export async function avatarToken(fetcher: Fetch, cfg: AvatarConfig): Promise<string> {
  if (!cfg.apiKey || !cfg.faceId) throw new ClaraError('not_ready', 'SIMLI_API_KEY and SIMLI_FACE_ID must be set in Netlify')
  const ask = (body: Record<string, unknown>) =>
    fetcher('https://api.simli.ai/compose/token', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-simli-api-key': cfg.apiKey! },
      body: JSON.stringify(body),
    })
  // Clara sits quietly through the whole visit, so she must not time out for being silent
  const base = { faceId: cfg.faceId, handleSilence: true, maxSessionLength: SESSION_SECONDS }
  let res = await ask({ ...base, maxIdleTime: SESSION_SECONDS })
  // if Simli won't allow an idle time that long, fall back to its default rather than fail
  if (res.status === 422) res = await ask(base)
  const body = (await res.json().catch(() => ({}))) as { session_token?: string; detail?: unknown }
  if (!res.ok || !body.session_token || body.session_token === 'FAIL TOKEN') {
    throw new ClaraError('upstream', `Simli ${res.status}: ${JSON.stringify(body.detail ?? body).slice(0, 300)}`)
  }
  return body.session_token
}
