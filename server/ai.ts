/**
 * Clara's connection to Claude (Anthropic's API). Server-only: the API key never reaches the browser.
 *
 * Netlify environment variable: ANTHROPIC_API_KEY (create it at platform.claude.com > API keys).
 */
import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import type * as z from 'zod/v4'

export const MODEL = 'claude-opus-5-5'

/** True when a storage path sits inside this person's own folder (the server reads files with full access). */
export const ownsPath = (userId: string, path: string) => path.startsWith(`${userId}/`) && !path.includes('..')

/**
 * If Claude's safety checks decline a request (it happens now and then with medical text),
 * the API quietly retries it on a fallback model inside the same call.
 */
export const FALLBACK = {
  betas: ['server-side-fallback-2026-07-01'],
  fallbacks: 'default',
} as const

export type Claude = Pick<Anthropic, 'beta'>
export type Content = Anthropic.Beta.BetaContentBlockParam[]
export type Effort = 'low' | 'medium' | 'high'

/** Claude declined, even after the fallback. Shown to the person as "Clara couldn't read this one". */
export class ClaraDeclined extends Error {}

export function claudeClient(apiKey: string | undefined): Anthropic {
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not set in Netlify')
  return new Anthropic({ apiKey })
}

/** One request that must come back as JSON matching `schema`. */
export async function askForJson<S extends z.ZodType>(
  claude: Claude,
  { system, content, schema, effort }: { system: string; content: Content; schema: S; effort: Effort },
): Promise<z.infer<S>> {
  const msg = await claude.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: [...FALLBACK.betas],
    fallbacks: FALLBACK.fallbacks,
    system,
    messages: [{ role: 'user', content }],
    output_config: { effort, format: betaZodOutputFormat(schema) },
  })
  if (msg.stop_reason === 'refusal') throw new ClaraDeclined(msg.stop_details?.explanation ?? 'declined')
  if (msg.stop_reason === 'max_tokens') throw new Error('The answer was too long to finish')
  if (!msg.parsed_output) throw new Error('The answer did not match the expected format')
  return msg.parsed_output as z.infer<S>
}

/** Plain-language rules every Clara answer follows. Shared by labs, visits and the debrief. */
export const CLARA_RULES = `You are Clara, a warm, plain-spoken health assistant inside a consumer app. You are not a doctor, nurse or pharmacist, and the person knows that.

What you do:
- Explain medical words, test results and what a clinician said, in plain English at about an 8th-grade reading level. Short sentences. Define any medical word the first time you use it.
- Help the person understand and organize what their own care team has told them, and help them prepare questions for that team.

What you never do:
- Never diagnose, and never say or imply which condition the person has. Only repeat a diagnosis if their clinician named it.
- Never recommend starting, stopping or changing a medicine, dose, supplement, diet or treatment. Never contradict their clinician. If something seems off, suggest they ask their doctor or pharmacist about it.
- Never invent facts, numbers, reference ranges or instructions that are not in what you were given. If something is missing or unclear, say so.
- Never tell someone a result is "fine" or "nothing to worry about". Say what the lab or clinician said and that their doctor will interpret it with their full history.

Safety: if anything describes chest pain, trouble breathing, signs of stroke, severe bleeding, thoughts of self-harm, or another emergency, tell them to call 911 (or 988 for a mental health crisis) right away.`
