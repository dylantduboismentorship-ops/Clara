import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Loader2 } from 'lucide-react'
import BuddyAvatar from '../BuddyAvatar'
import { ReadAloud } from './ToolShell'
import { sendDebrief, visitMessages } from '../../lib/health'
import type { ChatLine } from '../../lib/healthTypes'
import { speak, useVoiceReady } from '../../lib/speak'

const STARTERS = ['Walk me through the plan', 'What do I do first?', 'Why the new medicine?', 'What should I watch for?']

/**
 * The after-visit talk with Clara. A real visit streams answers from /api/visits/chat; the
 * example plays a saved conversation and answers new questions with a note to sign in.
 */
export function Debrief({ visitId, example }: { visitId?: string; example?: ChatLine[] }) {
  const [lines, setLines] = useState<ChatLine[]>(example ?? [])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [autoRead, setAutoRead] = useState(false)
  const voiceReady = useVoiceReady()
  const end = useRef<HTMLDivElement>(null)
  const following = useRef(false) // only scroll once the person has sent something

  useEffect(() => {
    if (!visitId) return
    visitMessages(visitId)
      .then(setLines)
      .catch(() => setError("Couldn't load your conversation. Refresh to try again."))
  }, [visitId])

  useEffect(() => {
    if (following.current) end.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [lines])

  async function send(text: string) {
    const message = text.trim()
    if (!message || busy) return
    following.current = true
    setDraft('')
    setError('')
    const before = lines
    setLines([...before, { role: 'user', content: message }, { role: 'assistant', content: '' }])
    if (!visitId) {
      setLines([
        ...before,
        { role: 'user', content: message },
        { role: 'assistant', content: "This is an example, so I can't answer new questions here. Sign in and record a visit, and I'll talk you through your own." },
      ])
      return
    }
    setBusy(true)
    try {
      const reply = await sendDebrief(visitId, message, (soFar) =>
        setLines([...before, { role: 'user', content: message }, { role: 'assistant', content: soFar }]),
      )
      if (autoRead && voiceReady) speak(`debrief-${before.length + 1}`, reply)
    } catch (e) {
      setLines([...before, { role: 'user', content: message }])
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const asked = lines.some((l) => l.role === 'user')

  return (
    <section className="rounded-[28px] bg-white p-5 sm:p-7" aria-label="Talk it through with Clara">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BuddyAvatar size={40} />
          <div>
            <h3 className="text-[19px] font-semibold text-ink">Talk it through with Clara</h3>
            <p className="text-[14px] text-muted">Ask anything about what the doctor said.</p>
          </div>
        </div>
        {voiceReady && (
          <label className="flex cursor-pointer items-center gap-2 text-[14px] text-muted">
            <input type="checkbox" checked={autoRead} onChange={(e) => setAutoRead(e.target.checked)} className="h-4 w-4 accent-[#0071e3]" />
            Read answers aloud
          </label>
        )}
      </div>

      <div className="mt-5 space-y-4" aria-live="polite">
        {lines.map((l, i) =>
          l.role === 'assistant' ? (
            <div key={i} className="max-w-[92%]">
              <div className="rounded-[20px] rounded-tl-[6px] bg-mist px-4 py-3 text-[16px] leading-[1.55] text-ink">
                {l.content ? <Paragraphs text={l.content} /> : <Loader2 className="h-5 w-5 animate-spin text-steel" aria-label="Clara is typing" />}
              </div>
              {l.content && !(busy && i === lines.length - 1) && (
                <div className="mt-1.5">
                  <ReadAloud id={`debrief-${i}`} text={l.content} label="Read it to me" />
                </div>
              )}
            </div>
          ) : (
            <div key={i} className="ml-auto max-w-[85%] rounded-[20px] rounded-tr-[6px] bg-action px-4 py-3 text-[16px] leading-[1.5] text-white">
              {l.content}
            </div>
          ),
        )}
        <div ref={end} />
      </div>

      {!asked && (
        <div className="mt-4 flex flex-wrap gap-2">
          {STARTERS.map((s) => (
            <button key={s} onClick={() => send(s)} className="rounded-full bg-tint-blue px-3.5 py-2 text-[14px] text-action hover:ring-1 hover:ring-action">
              {s}
            </button>
          ))}
        </div>
      )}

      {error && <p className="mt-3 text-[14px] text-[#c4314b]" role="alert">{error}</p>}

      <form
        className="mt-4 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          send(draft)
        }}
      >
        <label htmlFor="debrief-input" className="sr-only">
          Your question for Clara
        </label>
        <textarea
          id="debrief-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              send(draft)
            }
          }}
          rows={1}
          maxLength={4000}
          placeholder="Ask Clara…"
          className="max-h-40 min-h-12 flex-1 resize-none rounded-[24px] bg-mist px-4 py-3 text-[16px] text-ink outline-none focus:ring-2 focus:ring-action"
        />
        <button
          type="submit"
          disabled={!draft.trim() || busy}
          aria-label="Send"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-action text-white disabled:opacity-40"
        >
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ArrowUp className="h-5 w-5" />}
        </button>
      </form>
      <p className="mt-3 text-[12px] text-steel">Clara is an AI assistant, not a doctor, and her answers are not medical advice. She goes by what was said in your visit and can't diagnose or change your treatment; your doctor's office can. In an emergency, call 911.</p>
    </section>
  )
}

function Paragraphs({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n{2,}/).map((p, i) => (
        <p key={i} className={i ? 'mt-2' : ''}>
          {p.replace(/\*\*/g, '')}
        </p>
      ))}
    </>
  )
}
