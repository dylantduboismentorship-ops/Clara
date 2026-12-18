import { useEffect, useState } from 'react'
import Nav from './components/Nav'
import Hero from './components/Hero'
import HelpPicker from './components/HelpPicker'
import HowItWorks from './components/HowItWorks'
import Appointments from './components/Appointments'
import FreeTools from './components/FreeTools'
import WhyBuddy from './components/WhyBuddy'
import Families from './components/Families'
import MoreHelp from './components/MoreHelp'
import Pricing from './components/Pricing'
import Story from './components/Story'
import FAQ from './components/FAQ'
import Footer, { FinalCTA } from './components/Footer'
import BuddyChat, { type ChatSeed } from './components/BuddyChat'
import SetupFlow from './components/setup/SetupFlow'
import DictionaryPage from './components/tools/DictionaryPage'
import MedicationsPage from './components/tools/MedicationsPage'
import LabsPage from './components/tools/LabsPage'
import VisitPage from './components/tools/VisitPage'
import PlanPage from './components/tools/PlanPage'
import TermsPage from './components/tools/TermsPage'
import PrivacyPage from './components/tools/PrivacyPage'
import FamilyPage from './components/tools/FamilyPage'
import JoinPage from './components/tools/JoinPage'
import TermsGate from './components/TermsGate'
import { DisclaimerBar } from './components/Disclaimer'
import type { PromptId } from './content/buddyScript'

type Route = 'home' | 'setup' | 'dictionary' | 'medications' | 'labs' | 'visit' | 'plan' | 'terms' | 'privacy' | 'family' | 'join'
const routeOf = (): Route => {
  const h = location.hash
  if (h.startsWith('#/setup')) return 'setup'
  if (h.startsWith('#/dictionary')) return 'dictionary'
  if (h.startsWith('#/medications')) return 'medications'
  if (h.startsWith('#/labs')) return 'labs'
  if (h.startsWith('#/visit')) return 'visit'
  if (h.startsWith('#/plan')) return 'plan'
  if (h.startsWith('#/terms')) return 'terms'
  if (h.startsWith('#/privacy')) return 'privacy'
  if (h.startsWith('#/family')) return 'family'
  if (h.startsWith('#/join/')) return 'join'
  return 'home'
}

/**
 * Light, friendly, simple. Sections alternate white / mist, with one blue spotlight band:
 * Hero (video) → What can Clara help with? (M) → 1-2-3 (W) → Appointments & refills (Blue) → Free tools (M)
 * → Why Clara (W) → Families (M) → More help (W) → Pricing (M) → Founder story (W) → FAQ (M) → Waitlist (W) → Footer (M)
 *
 * #/setup is the sign-up setup: link doctors, pharmacy, calendar & reminders, appointments.
 * #/dictionary is the medical dictionary; #/medications is the medication list and interaction check.
 * #/labs explains uploaded lab results; #/visit is Visit Mode (record, recap, debrief).
 */
export default function App() {
  const [route, setRoute] = useState<Route>(routeOf)
  const [chatOpen, setChatOpen] = useState(false)
  const [seed, setSeed] = useState<ChatSeed>()

  useEffect(() => {
    const onHash = () => setRoute(routeOf())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // Arriving on a page: start at the top, or at the section the link pointed to
  useEffect(() => {
    // Only plain section links (#pricing). A sign-in link arrives as #access_token=..., which isn't a section.
    const target = route === 'home' && /^#[A-Za-z][\w-]*$/.test(location.hash) ? location.hash : null
    requestAnimationFrame(() => {
      const el = target ? document.querySelector(target) : null
      if (el) el.scrollIntoView()
      else window.scrollTo({ top: 0 })
    })
  }, [route])

  const openChat = () => setChatOpen(true)
  const askAbout = (id: PromptId) => {
    setChatOpen(true)
    setSeed({ id, nonce: Date.now() })
  }

  return (
    <div className="min-h-screen bg-white font-sans text-ink">
      <DisclaimerBar />
      <Nav />
      {route === 'setup' ? (
        <SetupFlow onAsk={openChat} />
      ) : route === 'dictionary' ? (
        <DictionaryPage onAsk={openChat} />
      ) : route === 'medications' ? (
        <MedicationsPage onAsk={openChat} />
      ) : route === 'labs' ? (
        <LabsPage onAsk={openChat} />
      ) : route === 'visit' ? (
        <VisitPage onAsk={openChat} />
      ) : route === 'plan' ? (
        <PlanPage />
      ) : route === 'terms' ? (
        <TermsPage />
      ) : route === 'privacy' ? (
        <PrivacyPage />
      ) : route === 'family' ? (
        <FamilyPage />
      ) : route === 'join' ? (
        <JoinPage key={location.hash} />
      ) : (
        <>
          <main>
            <Hero onAsk={openChat} />
            <HelpPicker onAsk={askAbout} />
            <HowItWorks />
            <Appointments />
            <FreeTools />
            <WhyBuddy />
            <Families />
            <MoreHelp />
            <Pricing />
            <Story />
            <FAQ />
            <FinalCTA />
          </main>
          <Footer />
        </>
      )}
      <BuddyChat open={chatOpen} onOpenChange={setChatOpen} seed={seed} />
      {/* Read the Terms and Privacy Policy freely, and family members joining texts have no account; everywhere else, an account that hasn't agreed is asked to first */}
      <TermsGate paused={route === 'terms' || route === 'privacy' || route === 'join'} />
    </div>
  )
}
