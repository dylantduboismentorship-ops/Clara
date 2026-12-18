import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowUp, X } from 'lucide-react'
import BuddyAvatar from './BuddyAvatar'
import {
  BUDDY_GREETING,
  FALLBACK_REPLY,
  QUICK_PROMPTS,
  TOPIC_REPLIES,
  type ChatMessage,
  type PromptId,
} from '../content/buddyScript'

export type ChatSeed = { id: PromptId; nonce: number }

export default function BuddyChat({
  open,
  onOpenChange,
  seed,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  seed?: ChatSeed
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([{ from: 'buddy', text: BUDDY_GREETING }])
  const [input, setInput] = useState('')
  const [typing, setTyping] = useState(false)
  const [pastHero, setPastHero] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  // The hero already has an "Ask Clara" button, so the floating one appears after scrolling past it.
  useEffect(() => {
    const onScroll = () => setPastHero(window.scrollY > window.innerHeight * 0.7)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, typing])

  function send(text: string, reply: string) {
    if (!text.trim() || typing) return
    setMessages((m) => [...m, { from: 'user', text }])
    setTyping(true)
    window.setTimeout(() => {
      setMessages((m) => [...m, { from: 'buddy', text: reply }])
      setTyping(false)
    }, 1100)
  }

  // A topic card on the page was tapped: ask that question for the user.
  useEffect(() => {
    if (!seed) return
    const p = QUICK_PROMPTS.find((q) => q.id === seed.id)
    if (p) window.setTimeout(() => send(p.label, p.reply), 350)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed?.nonce])

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const match = QUICK_PROMPTS.find((p) => p.label.toLowerCase() === input.trim().toLowerCase())
    const topic = TOPIC_REPLIES.find((t) => t.match.test(input))
    send(input, match?.reply ?? topic?.reply ?? FALLBACK_REPLY)
    setInput('')
  }

  return (
    <>
      {/* Launcher */}
      <button
        onClick={() => onOpenChange(true)}
        className={`fixed bottom-5 right-5 z-40 flex items-center gap-3 rounded-full bg-white py-2 pl-2 pr-5 shadow-[0_0_0_1px_#e6e6e8,0_8px_24px_rgba(0,0,0,0.08)] transition duration-300 hover:shadow-[0_0_0_2px_#0071e3,0_8px_24px_rgba(0,0,0,0.08)] sm:bottom-8 sm:right-8 ${
          open || !pastHero ? 'pointer-events-none translate-y-4 opacity-0' : 'opacity-100'
        }`}
        aria-label="Ask Clara"
      >
        <BuddyAvatar size={40} />
        <span className="text-left leading-tight">
          <span className="block text-[15px] font-semibold text-ink">Ask Clara</span>
          <span className="block text-[12px] text-muted">Here to help, 24/7</span>
        </span>
      </button>

      {/* Panel */}
      <div
        className={`fixed inset-x-3 bottom-3 z-50 flex max-h-[85vh] flex-col overflow-hidden rounded-[28px] bg-white shadow-[0_0_0_1px_#e6e6e8,0_20px_60px_rgba(0,0,0,0.12)] transition-all duration-300 sm:inset-x-auto sm:bottom-8 sm:right-8 sm:w-[410px] ${
          open ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-6 opacity-0'
        }`}
        role="dialog"
        aria-label="Chat with Clara"
      >
        <header className="flex items-center gap-3 border-b border-control px-5 py-4">
          <BuddyAvatar size={44} />
          <div className="flex-1">
            <p className="text-[17px] font-semibold text-ink">Clara</p>
            <p className="flex items-center gap-1.5 text-[13px] text-muted">
              <span className="h-2 w-2 rounded-full bg-good" /> Here to help
            </p>
          </div>
          <button
            onClick={() => onOpenChange(false)}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-mist text-ink transition-colors hover:bg-control"
            aria-label="Close chat"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-5 py-5" style={{ minHeight: 300 }}>
          {messages.map((m, i) => (
            <div key={i} className={`flex items-end gap-2 ${m.from === 'user' ? 'justify-end' : 'justify-start'}`}>
              {m.from === 'buddy' && <BuddyAvatar size={28} />}
              <p
                className={`max-w-[80%] rounded-[20px] px-4 py-3 text-[15px] leading-[1.45] ${
                  m.from === 'user' ? 'rounded-br-md bg-action text-white' : 'rounded-bl-md bg-mist text-ink'
                }`}
              >
                {m.text}
              </p>
            </div>
          ))}
          {typing && (
            <div className="flex items-end gap-2">
              <BuddyAvatar size={28} />
              <div className="flex gap-1 rounded-[20px] rounded-bl-md bg-mist px-4 py-4">
                {[0, 1, 2].map((d) => (
                  <span
                    key={d}
                    className="typing-dot h-2 w-2 rounded-full bg-steel"
                    style={{ animationDelay: `${d * 150}ms` }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2 px-5 pb-3">
          {QUICK_PROMPTS.map((p) => (
            <button
              key={p.id}
              onClick={() => send(p.label, p.reply)}
              className="rounded-full px-3.5 py-2 text-[13px] text-action ring-1 ring-action/40 transition-colors hover:bg-tint-blue"
            >
              {p.label}
            </button>
          ))}
        </div>

        <form onSubmit={onSubmit} className="flex items-center gap-2 border-t border-control px-4 py-3">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type your question…"
            aria-label="Type your question"
            className="min-w-0 flex-1 rounded-full bg-mist px-4 py-2.5 text-[15px] text-ink placeholder:text-steel focus:outline-none focus:ring-2 focus:ring-action"
          />
          <button
            type="submit"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-action text-white transition-colors hover:bg-[#0077ed] disabled:bg-control disabled:text-steel"
            disabled={!input.trim()}
            aria-label="Send"
          >
            <ArrowUp className="h-5 w-5" />
          </button>
        </form>
        <p className="px-5 pb-3 text-center text-[11px] text-steel">Clara is not a doctor, and nothing here is medical advice. In an emergency, call 911.</p>
      </div>
    </>
  )
}
