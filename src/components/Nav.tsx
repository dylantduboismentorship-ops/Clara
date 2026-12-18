import { useState } from 'react'
import SignInDialog from './SignIn'
import { signOut, useSession } from '../lib/auth'
import { clearDeviceCopy } from '../lib/careTeam'
import { Menu, X } from 'lucide-react'
import BuddyAvatar from './BuddyAvatar'
import { BRAND, NAV_LINKS } from '../content/brand'

export default function Nav() {
  const [open, setOpen] = useState(false)
  const [signIn, setSignIn] = useState(false)
  const { user } = useSession()
  const account = () => {
    setOpen(false)
    if (user) {
      clearDeviceCopy()
      signOut().then(() => location.reload())
    } else setSignIn(true)
  }
  const accountLabel = user ? 'Sign out' : 'Log in'

  return (
    <>
    <header className="sticky top-0 z-40 border-b border-control bg-white/85 backdrop-blur-xl">
      <div className="mx-auto flex h-12 max-w-[1080px] items-center justify-between px-5 sm:px-8">
        <a href="#top" className="flex shrink-0 items-center gap-2 whitespace-nowrap" onClick={() => setOpen(false)}>
          <BuddyAvatar size={26} />
          <span className="font-display text-[17px] font-semibold text-ink">Clara</span>
        </a>

        <nav className="hidden items-center gap-5 whitespace-nowrap lg:flex">
          {NAV_LINKS.map((l) => (
            <a key={l.href} href={l.href} className="text-[13px] text-ink/80 transition-colors hover:text-ink">
              {l.label}
            </a>
          ))}
        </nav>

        <div className="hidden shrink-0 items-center gap-2 whitespace-nowrap lg:flex">
          {user && (
            <a href="#/plan" className="hidden px-2 text-[13px] text-ink/80 transition-colors hover:text-ink xl:inline">
              My plan
            </a>
          )}
          <button onClick={account} className="rounded-full px-3.5 py-1.5 text-[13px] text-ink ring-1 ring-steel transition-colors hover:bg-mist">
            {accountLabel}
          </button>
          <a
            href="#/setup"
            className="rounded-full bg-action px-3.5 py-1.5 text-[13px] text-white transition-colors hover:bg-[#0077ed]"
          >
            {user ? 'My setup' : 'Get started'}
          </a>
        </div>

        <button
          onClick={() => setOpen((o) => !o)}
          className="flex h-9 w-9 items-center justify-center rounded-full text-ink lg:hidden"
          aria-label={open ? 'Close menu' : 'Open menu'}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile menu */}
      {open && (
        <div className="border-t border-control bg-frost px-5 pb-6 pt-2 lg:hidden">
          {NAV_LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className="block border-b border-control py-4 font-display text-[21px] font-semibold text-ink"
            >
              {l.label}
            </a>
          ))}
          {user && (
            <a href="#/plan" onClick={() => setOpen(false)} className="block border-b border-control py-4 font-display text-[21px] font-semibold text-ink">
              My plan
            </a>
          )}
          <div className="mt-5 flex gap-3">
            <button onClick={account} className="flex-1 rounded-full py-3 text-[15px] text-ink ring-1 ring-steel">
              {accountLabel}
            </button>
            <a
              href="#/setup"
              onClick={() => setOpen(false)}
              className="flex-1 rounded-full bg-action py-3 text-center text-[15px] text-white"
            >
              {user ? 'My setup' : 'Get started'}
            </a>
          </div>
        </div>
      )}
    </header>
    <SignInDialog open={signIn} onClose={() => setSignIn(false)} />
    </>
  )
}
