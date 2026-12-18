import { describe, expect, it } from 'vitest'
import { ClaraError, SESSION_SECONDS, VOICE_MAX_CHARS, avatarToken, speakAs, voiceRequest } from './clara'

const VOICE = { apiKey: 'xi-key', voiceId: 'voice123' }

function recorder(responses: Response[]) {
  const calls: { url: string; init: RequestInit }[] = []
  const f = (async (url: string, init: RequestInit) => (calls.push({ url, init }), responses.shift()!)) as unknown as typeof fetch
  return { f, calls }
}

describe("Clara's voice", () => {
  it('asks ElevenLabs for her voice, as mp3 for the browser or 16 kHz PCM for the live face', () => {
    const mp3 = voiceRequest(VOICE, '  Hello   there. ', 'mp3')
    expect(mp3.url).toBe('https://api.elevenlabs.io/v1/text-to-speech/voice123/stream?output_format=mp3_44100_128')
    expect(mp3.type).toBe('audio/mpeg')
    expect((mp3.init.headers as Record<string, string>)['xi-api-key']).toBe('xi-key')
    const body = JSON.parse(mp3.init.body as string)
    expect(body).toMatchObject({ text: 'Hello there.', model_id: 'eleven_multilingual_v2' })

    const pcm = voiceRequest({ ...VOICE, model: 'eleven_v4' }, 'Hi', 'pcm')
    expect(pcm.url).toContain('output_format=pcm_16000')
    expect(JSON.parse(pcm.init.body as string).model_id).toBe('eleven_v4')
  })

  it("refuses when it isn't set up, when there's nothing to say, or when the text is too long", () => {
    expect(() => voiceRequest({}, 'Hi', 'mp3')).toThrow(expect.objectContaining({ code: 'not_ready' }))
    expect(() => voiceRequest(VOICE, '   ', 'mp3')).toThrow(expect.objectContaining({ code: 'bad_request' }))
    expect(() => voiceRequest(VOICE, 'a'.repeat(VOICE_MAX_CHARS + 1), 'mp3')).toThrow(ClaraError)
  })

  it('streams the audio through, and never passes the key back', async () => {
    const { f } = recorder([new Response(new Uint8Array([1, 2, 3]), { status: 200 })])
    const res = await speakAs(f, VOICE, 'Hello', 'pcm')
    expect(res.headers.get('content-type')).toBe('audio/pcm;rate=16000')
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([1, 2, 3])

    const bad = recorder([new Response('{"detail":"quota"}', { status: 401 })])
    await expect(speakAs(bad.f, VOICE, 'Hello', 'mp3')).rejects.toMatchObject({ code: 'upstream' })
  })
})

describe("Clara's live face", () => {
  it('opens an hour-long session that stays up while she quietly listens', async () => {
    const { f, calls } = recorder([Response.json({ session_token: 'tok', warnings: [] })])
    expect(await avatarToken(f, { apiKey: 'simli-key', faceId: 'face-1' })).toBe('tok')
    expect(calls[0].url).toBe('https://api.simli.ai/compose/token')
    expect((calls[0].init.headers as Record<string, string>)['x-simli-api-key']).toBe('simli-key')
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ faceId: 'face-1', handleSilence: true, maxSessionLength: SESSION_SECONDS, maxIdleTime: SESSION_SECONDS })
  })

  it("falls back to Simli's own idle time if the long one is refused", async () => {
    const { f, calls } = recorder([Response.json({ detail: [] }, { status: 422 }), Response.json({ session_token: 'tok2' })])
    expect(await avatarToken(f, { apiKey: 'k', faceId: 'face-1' })).toBe('tok2')
    expect(JSON.parse(calls[1].init.body as string)).not.toHaveProperty('maxIdleTime')
  })

  it("reports a missing setup or a refused face instead of a broken session", async () => {
    await expect(avatarToken(fetch, {})).rejects.toMatchObject({ code: 'not_ready' })
    const { f } = recorder([Response.json({ detail: 'FACE_NOT_ALLOWED' }, { status: 403 })])
    await expect(avatarToken(f, { apiKey: 'k', faceId: 'x' })).rejects.toMatchObject({ code: 'upstream' })
    const failed = recorder([Response.json({ session_token: 'FAIL TOKEN', detail: 'bad' }, { status: 400 })])
    await expect(avatarToken(failed.f, { apiKey: 'k', faceId: 'x' })).rejects.toMatchObject({ code: 'upstream' })
  })
})
