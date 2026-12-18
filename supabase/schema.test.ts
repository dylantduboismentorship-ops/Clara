/**
 * Runs the real migration in an in-memory Postgres (PGlite) with a small stand-in for
 * Supabase's auth schema, then checks reminders scheduling, the sender's claim step and
 * row-level security.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'

// every migration, in order, exactly as they will run in Supabase
const MIGRATIONS = readdirSync(join(__dirname, 'migrations'))
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(join(__dirname, 'migrations', f), 'utf8'))

// What Supabase provides out of the box, reduced to what the migration touches
const SUPABASE_STUB = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  create function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  grant execute on function auth.jwt() to anon, authenticated, service_role;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  alter table storage.objects enable row level security;
  grant usage on schema storage to authenticated, service_role;
  grant all on storage.objects, storage.buckets to authenticated, service_role;
`
const GRANTS = `
  grant usage on schema public to anon, authenticated, service_role;
  grant all on all tables in schema public to authenticated, service_role;
`

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'

let db: PGlite

async function rows<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  return (await db.query<T>(sql, params)).rows
}

async function as<T>(user: string, fn: () => Promise<T>): Promise<T> {
  const claims = JSON.stringify({ sub: user, email: user === A ? 'a@example.com' : 'b@example.com' })
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false); select set_config('request.jwt.claims', '${claims}', false);`)
  try {
    return await fn()
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false); select set_config('request.jwt.claims', '', false);`)
  }
}

beforeEach(async () => {
  db = new PGlite()
  await db.exec(SUPABASE_STUB)
  for (const m of MIGRATIONS) await db.exec(m)
  await db.exec(GRANTS)
  await db.query(`insert into auth.users (id, email) values ($1, 'a@example.com'), ($2, 'b@example.com')`, [A, B])
})

const inDays = (d: number, hour = 10) => {
  const t = new Date(Date.now() + d * 86400000)
  t.setUTCHours(hour, 0, 0, 0)
  return t.toISOString()
}

describe('accounts', () => {
  it('creates a profile for every new account, with default reminders', async () => {
    const [p] = await rows<{ reminder_offsets: string[]; channels: string[] }>(`select * from profiles where id = $1`, [A])
    expect(p.reminder_offsets).toEqual(['1d', '2h'])
    expect(p.channels).toEqual(['text'])
  })

  it('stamps the text opt-in time, and clears it on opt-out', async () => {
    await db.query(`update profiles set sms_opt_in = true where id = $1`, [A])
    expect((await rows(`select sms_opt_in_at from profiles where id = $1`, [A]))[0].sms_opt_in_at).not.toBeNull()
    await db.query(`update profiles set sms_opt_in = false where id = $1`, [A])
    expect((await rows(`select sms_opt_in_at from profiles where id = $1`, [A]))[0].sms_opt_in_at).toBeNull()
  })

  it('rejects phone numbers that are not in +1XXXXXXXXXX form', async () => {
    await expect(db.query(`update profiles set phone = '813-555-0123' where id = $1`, [A])).rejects.toThrow()
    await db.query(`update profiles set phone = '+18135550123' where id = $1`, [A])
  })
})

describe('reminders scheduling', () => {
  it('schedules one text per chosen reminder when an appointment is added', async () => {
    const starts = inDays(5, 15)
    await db.query(`insert into appointments (user_id, title, starts_at) values ($1, 'Cardiology', $2)`, [A, starts])
    const r = await rows<{ offset_id: string; send_at: Date; channel: string }>(`select * from reminders order by send_at`)
    expect(r.map((x) => x.offset_id)).toEqual(['1d', '2h'])
    expect(r.every((x) => x.channel === 'text')).toBe(true)
    expect(new Date(r[0].send_at).getTime()).toBe(new Date(starts).getTime() - 86400000)
    expect(new Date(r[1].send_at).getTime()).toBe(new Date(starts).getTime() - 2 * 3600000)
  })

  it('sends the "morning of" reminder at 8 AM in the person\'s own time zone', async () => {
    await db.query(`update profiles set reminder_offsets = '{morning}', timezone = 'America/New_York' where id = $1`, [A])
    // 3 PM UTC = 10 AM in New York (winter) / 11 AM (summer); 8 AM local is 12:00 or 13:00 UTC
    await db.query(`insert into appointments (user_id, title, starts_at) values ($1, 'Checkup', $2)`, [A, inDays(5, 15)])
    const [r] = await rows<{ local: string }>(
      `select to_char(send_at at time zone 'America/New_York', 'HH24:MI') as local from reminders`,
    )
    expect(r.local).toBe('08:00')
  })

  it('skips reminders whose time has already passed', async () => {
    const soon = new Date(Date.now() + 90 * 60000).toISOString() // 90 minutes from now
    await db.query(`insert into appointments (user_id, title, starts_at) values ($1, 'Soon', $2)`, [A, soon])
    expect(await rows(`select * from reminders`)).toHaveLength(0) // 1 day and 2 hours before are both in the past
  })

  it('rebuilds upcoming reminders when someone changes their reminder settings', async () => {
    await db.query(`insert into appointments (user_id, title, starts_at) values ($1, 'Cardiology', $2)`, [A, inDays(10)])
    await db.query(`update profiles set reminder_offsets = '{1w,3d,1d}' where id = $1`, [A])
    const r = await rows<{ offset_id: string }>(`select offset_id from reminders order by send_at`)
    expect(r.map((x) => x.offset_id)).toEqual(['1w', '3d', '1d'])
  })

  it('moves reminders when the appointment is rescheduled, and drops them when it is cancelled', async () => {
    const [{ id }] = await rows<{ id: string }>(
      `insert into appointments (user_id, title, starts_at) values ($1, 'Cardiology', $2) returning id`,
      [A, inDays(5)],
    )
    const later = inDays(8)
    await db.query(`update appointments set starts_at = $2 where id = $1`, [id, later])
    const r = await rows<{ send_at: Date }>(`select send_at from reminders where status = 'pending' order by send_at`)
    expect(new Date(r[0].send_at).getTime()).toBe(new Date(later).getTime() - 86400000)
    expect(r).toHaveLength(2)

    await db.query(`update appointments set status = 'cancelled' where id = $1`, [id])
    expect(await rows(`select * from reminders where status = 'pending'`)).toHaveLength(0)
  })

  it('only schedules texts when the person wants texts', async () => {
    await db.query(`update profiles set channels = '{email}' where id = $1`, [A])
    await db.query(`insert into appointments (user_id, title, starts_at) values ($1, 'Cardiology', $2)`, [A, inDays(5)])
    expect(await rows(`select * from reminders`)).toHaveLength(0)
  })
})

describe('sending', () => {
  it('hands each due reminder to the sender exactly once', async () => {
    await db.query(`update profiles set phone = '+18135550123', sms_opt_in = true, full_name = 'Pat Lee' where id = $1`, [A])
    await db.query(`insert into appointments (user_id, title, starts_at) values ($1, 'Cardiology', $2)`, [A, inDays(5)])
    await db.exec(`update reminders set send_at = now() - interval '1 minute'`) // make them due

    const first = await rows<{ phone: string; full_name: string; sms_opt_in: boolean }>(`select * from claim_due_reminders(10)`)
    expect(first).toHaveLength(2)
    expect(first[0]).toMatchObject({ phone: '+18135550123', full_name: 'Pat Lee', sms_opt_in: true })
    expect(await rows(`select * from claim_due_reminders(10)`)).toHaveLength(0) // already claimed
    expect(await rows(`select * from reminders where status = 'sending'`)).toHaveLength(2)
  })

  it('does not let a signed-in person run the sender', async () => {
    await expect(as(A, () => db.query(`select * from claim_due_reminders(10)`))).rejects.toThrow(/permission denied/)
  })
})

describe('privacy (row-level security)', () => {
  beforeEach(async () => {
    await db.query(`insert into appointments (user_id, title, starts_at) values ($1, 'A visit', $2)`, [A, inDays(5)])
    await db.query(`insert into providers (user_id, npi, kind, name) values ($1, '1316375868', 'pharmacy', 'CVS')`, [A])
  })

  it('shows people only their own appointments, doctors and reminders', async () => {
    const seen = await as(B, async () => ({
      appts: await rows(`select * from appointments`),
      provs: await rows(`select * from providers`),
      rems: await rows(`select * from reminders`),
      profiles: await rows(`select * from profiles`),
    }))
    expect(seen.appts).toHaveLength(0)
    expect(seen.provs).toHaveLength(0)
    expect(seen.rems).toHaveLength(0)
    expect(seen.profiles).toHaveLength(1) // just their own
    const mine = await as(A, () => rows(`select * from appointments`))
    expect(mine).toHaveLength(1)
  })

  it("won't let someone write into another person's account", async () => {
    await expect(
      as(B, () => db.query(`insert into appointments (user_id, title, starts_at) values ($1, 'Sneaky', now())`, [A])),
    ).rejects.toThrow(/row-level security/)
    // and a plain insert lands in their own account
    await as(B, () => db.query(`insert into appointments (title, starts_at) values ('Mine', $1)`, [inDays(3)]))
    expect((await rows(`select user_id from appointments where title = 'Mine'`))[0].user_id).toBe(B)
  })

  it('keeps lab reports and their files private to each person', async () => {
    await as(A, () => db.query(`insert into lab_reports (files) values (array[$1])`, [`${A}/lab1.pdf`]))
    expect(await as(B, () => rows(`select * from lab_reports`))).toHaveLength(0)
    expect(await as(A, () => rows(`select status from lab_reports`))).toEqual([{ status: 'uploaded' }])

    // files: only inside your own folder
    await as(A, () => db.query(`insert into storage.objects (bucket_id, name) values ('health-files', $1)`, [`${A}/lab1.pdf`]))
    await expect(
      as(B, () => db.query(`insert into storage.objects (bucket_id, name) values ('health-files', $1)`, [`${A}/sneaky.pdf`])),
    ).rejects.toThrow(/row-level security/)
    expect(await as(B, () => rows(`select * from storage.objects`))).toHaveLength(0)
    expect(await as(A, () => rows(`select name from storage.objects`))).toHaveLength(1)
    expect(await rows(`select public from storage.buckets where id = 'health-files'`)).toEqual([{ public: false }])

    // a report row can't point the server at someone else's files
    await expect(as(B, () => db.query(`insert into lab_reports (files) values (array[$1])`, [`${A}/lab1.pdf`]))).rejects.toThrow(/lab_files_owned/)
    await expect(as(B, () => db.query(`insert into lab_reports (files) values (array[$1])`, [`${B}/../${A}/lab1.pdf`]))).rejects.toThrow(/lab_files_owned/)
  })

  it('requires recording consent, keeps visits private, and lets only the server write the debrief', async () => {
    await expect(as(A, () => db.query(`insert into visits (provider_name) values ('Dr. Patel')`))).rejects.toThrow(/consent_at/)
    const [v] = await as(A, () =>
      rows<{ id: string }>(`insert into visits (provider_name, consent_at) values ('Dr. Patel', now()) returning id`),
    )
    expect(await as(B, () => rows(`select * from visits`))).toHaveLength(0)
    await expect(as(A, () => db.query(`update visits set audio_path = $1 where id = $2`, [`${B}/v.webm`, v.id]))).rejects.toThrow(/visit_audio_owned/)
    await as(A, () => db.query(`update visits set audio_path = $1 where id = $2`, [`${A}/visits/v.webm`, v.id]))

    // the person can't put words in Clara's mouth
    await expect(
      as(A, () =>
        db.query(`insert into visit_messages (visit_id, user_id, role, content) values ($1, $2, 'assistant', 'hi')`, [v.id, A]),
      ),
    ).rejects.toThrow(/row-level security/)
    // the server (service role) writes it; the person can read it, nobody else can
    await db.query(`insert into visit_messages (visit_id, user_id, role, content) values ($1, $2, 'assistant', 'How did it go?')`, [v.id, A])
    expect(await as(A, () => rows(`select content from visit_messages`))).toEqual([{ content: 'How did it go?' }])
    expect(await as(B, () => rows(`select * from visit_messages`))).toHaveLength(0)

    // deleting the visit deletes its chat
    await as(A, () => db.query(`delete from visits where id = $1`, [v.id]))
    expect(await rows(`select * from visit_messages`)).toHaveLength(0)
  })

  it('gives free accounts one lab report and one visit, and only the server can change plans', async () => {
    const claim = async (who: string, kind: string) =>
      (await rows<{ ok: boolean }>('select public.claim_try($1, $2) as ok', [who, kind]))[0].ok
    const used = async (who: string) =>
      (await rows<{ plan: string; free_labs_used: number; free_visits_used: number }>(
        'select plan, free_labs_used, free_visits_used from profiles where id = $1',
        [who],
      ))[0]

    expect(await used(A)).toEqual({ plan: 'free', free_labs_used: 0, free_visits_used: 0 })
    expect(await claim(A, 'lab')).toBe(true)
    expect(await claim(A, 'lab')).toBe(false) // the free try is used
    expect(await claim(A, 'visit')).toBe(true) // visits are counted separately
    expect(await used(A)).toEqual({ plan: 'free', free_labs_used: 1, free_visits_used: 1 })

    // a try that failed is given back
    await db.query('select public.refund_try($1, $2)', [A, 'lab'])
    expect(await claim(A, 'lab')).toBe(true)

    // people can edit their profile, but not upgrade themselves or reset their tries
    await as(A, () => db.query('update profiles set full_name = $1 where id = $2', ['Ann', A]))
    await expect(as(A, () => db.query("update profiles set plan = 'family' where id = $1", [A]))).rejects.toThrow(/set by the server/)
    await expect(as(A, () => db.query('update profiles set free_labs_used = 0 where id = $1', [A]))).rejects.toThrow(/set by the server/)
    await expect(as(A, () => db.query("select public.claim_try($1, 'lab')", [A]))).rejects.toThrow(/permission denied/)

    // nor attach someone else's Stripe subscription to themselves
    await expect(as(A, () => db.query("update profiles set stripe_customer_id = 'cus_x' where id = $1", [A]))).rejects.toThrow(/set by the server/)
    await expect(as(A, () => db.query("update profiles set subscription_status = 'active' where id = $1", [A]))).rejects.toThrow(/set by the server/)
    await db.query("update profiles set stripe_customer_id = 'cus_A' where id = $1", [A])
    await expect(db.query("update profiles set stripe_customer_id = 'cus_A' where id = $1", [B])).rejects.toThrow(/unique/)

    // a paid plan (set by the server, or by hand in Supabase) is unlimited and uses no free tries
    await db.query("update profiles set plan = 'individual' where id = $1", [B])
    for (let i = 0; i < 5; i++) expect(await claim(B, 'visit')).toBe(true)
    expect((await used(B)).free_visits_used).toBe(0)
  })

  it("keeps each person's medication list private", async () => {
    await as(A, () => db.query(`insert into medications (name, ingredients, dose) values ('Lipitor', '[{"rxcui":"83367","name":"atorvastatin"}]', '20 mg')`))
    expect(await as(A, () => rows(`select name from medications`))).toEqual([{ name: 'Lipitor' }])
    expect(await as(B, () => rows(`select * from medications`))).toHaveLength(0)
    await as(B, () => db.query(`delete from medications`))
    expect(await rows(`select * from medications`)).toHaveLength(1) // B's delete touched nothing
    await expect(as(B, () => db.query(`insert into medications (user_id, name) values ($1, 'x')`, [A]))).rejects.toThrow(/row-level security/)
  })

  it("won't let people create or edit reminders directly", async () => {
    await expect(
      as(A, () =>
        db.query(
          `insert into reminders (user_id, appointment_id, channel, offset_id, send_at)
           select user_id, id, 'text', '1d', now() from appointments limit 1`,
        ),
      ),
    ).rejects.toThrow(/row-level security/)
  })
})

describe('terms of use agreements', () => {
  const agree = "insert into terms_agreements (version, agreement_text, agreed_at) values ('2026-12-17', 'I understand...', now())"

  it('records who agreed, their email, the version and the exact words', async () => {
    await as(A, () => db.query(agree))
    const [row] = await rows<{ user_id: string; email: string; version: string; agreement_text: string }>(`select * from terms_agreements`)
    expect(row).toMatchObject({ user_id: A, email: 'a@example.com', version: '2026-12-17', agreement_text: 'I understand...' })
    expect(await as(A, () => rows(`select id from terms_agreements`))).toHaveLength(1)
    expect(await as(B, () => rows(`select id from terms_agreements`))).toHaveLength(0)
  })

  it("won't let anyone agree for someone else or under another email", async () => {
    await expect(as(B, () => db.query(`insert into terms_agreements (user_id, version, agreement_text) values ($1, 'v', 't')`, [A]))).rejects.toThrow(/row-level security/)
    await expect(as(A, () => db.query(`insert into terms_agreements (email, version, agreement_text) values ('someone@else.com', 'v', 't')`))).rejects.toThrow(/row-level security/)
  })

  it('keeps every agreement as it was: no edits, no deletes, even after the account is gone', async () => {
    await as(A, () => db.query(agree))
    await as(A, () => db.query(`update terms_agreements set version = 'changed'`).catch(() => null))
    await as(A, () => db.query(`delete from terms_agreements`).catch(() => null))
    expect(await rows(`select version from terms_agreements`)).toEqual([{ version: '2026-12-17' }])
    await db.query(`delete from auth.users where id = $1`, [A])
    expect(await rows(`select user_id, email from terms_agreements`)).toEqual([{ user_id: null, email: 'a@example.com' }])
  })
})

describe('deleting an account', () => {
  it('erases every health record that belonged to it, and nobody else’s', async () => {
    const both = [A, B]
    for (const who of both) {
      await db.query(`insert into appointments (user_id, title, starts_at) values ($1, 'Cardiology', $2)`, [who, inDays(5)])
      await db.query(`insert into providers (user_id, npi, kind, name) values ($1, '1316375868', 'pharmacy', 'CVS')`, [who])
      await as(who, () => db.query(`insert into medications (name) values ('Lipitor')`))
      await as(who, () => db.query(`insert into lab_reports (files) values (array[$1])`, [`${who}/labs/r1/1.jpg`]))
      const [v] = await as(who, () => rows<{ id: string }>(`insert into visits (provider_name, consent_at) values ('Dr. Patel', now()) returning id`))
      await db.query(`insert into visit_messages (visit_id, user_id, role, content) values ($1, $2, 'assistant', 'How did it go?')`, [v.id, who])
    }
    for (const who of both) {
      await db.query(`update profiles set plan = 'family' where id = $1`, [who])
      const [f] = await as(who, () => rows<{ id: string }>(`insert into family_members (name) values ('Sam') returning id`))
      await db.query(`insert into notices (user_id, family_member_id, kind, dedupe_key) values ($1, $2, 'family_welcome', $3)`, [who, f.id, `w:${who}`])
    }
    const tables = ['profiles', 'appointments', 'reminders', 'providers', 'medications', 'lab_reports', 'visits', 'visit_messages', 'family_members', 'notices']
    const count = async (who: string) => {
      const out: Record<string, number> = {}
      for (const t of tables) {
        const [r] = await rows<{ n: number }>(`select count(*)::int as n from ${t} where ${t === 'profiles' ? 'id' : 'user_id'} = $1`, [who])
        out[t] = r.n
      }
      return out
    }
    const before = await count(A)
    expect(Object.entries(before).filter(([t, n]) => t !== 'reminders' && n === 0)).toEqual([]) // A really had data everywhere

    await db.query(`delete from auth.users where id = $1`, [A])
    expect(Object.values(await count(A)).every((n) => n === 0)).toBe(true)
    expect(await count(B)).toEqual(before) // B is untouched
  })
})

/* ---------- refill tracking and family alerts ---------- */

// A time zone where it's currently the given hour, so daytime-only texts are testable at any hour
const zoneAt = (hour: number) => {
  let off = hour - new Date().getUTCHours()
  if (off > 14) off -= 24
  if (off < -12) off += 24
  return off === 0 ? 'Etc/GMT' : `Etc/GMT${off > 0 ? '-' : '+'}${Math.abs(off)}`
}
const localDay = (tz: string, plusDays = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(Date.now() + plusDays * 86400000))

async function setUp(plan: 'free' | 'individual' | 'family', hour = 12) {
  const tz = zoneAt(hour)
  await db.query(`update profiles set plan = $2, timezone = $3, phone = '+18135550123', sms_opt_in = true, full_name = 'Pat Lee' where id = $1`, [A, plan, tz])
  await db.query(`insert into providers (user_id, npi, kind, name, phone) values ($1, '1316375868', 'pharmacy', 'CVS', '813-555-0100')`, [A])
  return tz
}
// a medicine that runs out in `left` days
async function trackedMed(tz: string, left: number, extra = '') {
  const [m] = await as(A, () =>
    rows<{ id: string }>(
      `insert into medications (name, pharmacy_npi, rx_number, days_supply, last_filled${extra ? ', requested_on' : ''})
       values ('Lisinopril', '1316375868', '1234567', 30, $1${extra ? ', $2' : ''}) returning id`,
      extra ? [localDay(tz, left - 30), extra] : [localDay(tz, left - 30)],
    ),
  )
  return m.id
}
const queue = () => rows<{ queue_refill_notices: number }>(`select queue_refill_notices()`).then((r) => r[0].queue_refill_notices)

describe('refill reminders', () => {
  it('queues one "running low" text about a week before a medicine runs out, and only once', async () => {
    const tz = await setUp('individual')
    await trackedMed(tz, 5)
    expect(await queue()).toBe(1)
    expect(await queue()).toBe(0)
    const [n] = await rows<{ kind: string; family_member_id: string | null; data: Record<string, unknown> }>(`select * from notices`)
    expect(n).toMatchObject({ kind: 'refill_week', family_member_id: null, data: { days_left: 5, pharmacy: 'CVS', pharmacy_phone: '813-555-0100' } })
  })

  it('sends a second, closer text when 2 days or fewer are left', async () => {
    const tz = await setUp('individual')
    await trackedMed(tz, 1)
    await queue()
    expect(await rows(`select kind from notices`)).toEqual([{ kind: 'refill_soon' }])
  })

  it('stays quiet when there is plenty left, after it ran out, once requested, at night, or on the free plan', async () => {
    let tz = await setUp('individual')
    await trackedMed(tz, 20)
    await trackedMed(tz, -2)
    await trackedMed(tz, 4, localDay(tz)) // already requested
    expect(await queue()).toBe(0)

    await db.query(`delete from medications`)
    tz = zoneAt(23)
    await db.query(`update profiles set timezone = $2 where id = $1`, [A, tz])
    await trackedMed(tz, 5)
    expect(await queue()).toBe(0) // 11 PM where they live

    tz = zoneAt(12)
    await db.query(`update profiles set timezone = $2, plan = 'free' where id = $1`, [A, tz])
    await db.query(`delete from medications`)
    await trackedMed(tz, 5)
    expect(await queue()).toBe(0)
  })
})

describe('family alerts', () => {
  it('lets only Family accounts add family members, up to 5', async () => {
    await setUp('individual')
    await expect(as(A, () => db.query(`insert into family_members (name) values ('Sam')`))).rejects.toThrow(/Family plan/)
    await db.query(`update profiles set plan = 'family' where id = $1`, [A])
    for (let i = 0; i < 5; i++) await as(A, () => db.query(`insert into family_members (name, relationship) values ($1, 'son')`, [`Kid ${i}`]))
    await expect(as(A, () => db.query(`insert into family_members (name) values ('One too many')`))).rejects.toThrow(/up to 5/)
  })

  it("won't let the account holder sign someone else up for texts", async () => {
    await setUp('family')
    await expect(
      as(A, () => db.query(`insert into family_members (name, phone, sms_opt_in) values ('Sam', '+18135550199', true)`)),
    ).rejects.toThrow(/agree to texts themselves/)
    await as(A, () => db.query(`insert into family_members (name) values ('Sam')`))
    await expect(as(A, () => db.query(`update family_members set sms_opt_in = true, phone = '+18135550199'`))).rejects.toThrow(/agree to texts themselves/)
    await as(A, () => db.query(`update family_members set alerts = '{refills}', relationship = 'son'`)) // choosing alerts is fine
    expect(await rows(`select alerts, sms_opt_in from family_members`)).toEqual([{ alerts: ['refills'], sms_opt_in: false }])
  })

  it("keeps each person's family list private", async () => {
    await setUp('family')
    await as(A, () => db.query(`insert into family_members (name) values ('Sam')`))
    expect(await as(B, () => rows(`select * from family_members`))).toHaveLength(0)
    expect(await as(B, () => rows(`select * from notices`))).toHaveLength(0)
    await as(B, () => db.query(`delete from family_members`))
    expect(await rows(`select * from family_members`)).toHaveLength(1)
  })

  async function joinedFamily(alerts = '{appointments,refills}') {
    const [f] = await as(A, () => rows<{ id: string }>(`insert into family_members (name, alerts) values ('Sam', $1) returning id`, [alerts]))
    await db.query(`update family_members set phone = '+18135550199', sms_opt_in = true where id = $1`, [f.id]) // the server, after Sam agreed
    return f.id
  }

  it('copies refill texts to family who agreed, and tells them when it was picked up', async () => {
    const tz = await setUp('family')
    const sam = await joinedFamily()
    await as(A, () => db.query(`insert into family_members (name) values ('Not joined yet')`))
    const med = await trackedMed(tz, 5)
    expect(await queue()).toBe(2) // Pat and Sam
    expect((await rows(`select family_member_id from notices order by family_member_id nulls first`)).map((r) => r.family_member_id)).toEqual([null, sam])

    await as(A, () => db.query(`update medications set last_filled = $2, requested_on = null where id = $1`, [med, localDay(tz)]))
    expect(await rows(`select kind, family_member_id, data from notices where kind = 'refill_done'`)).toEqual([
      { kind: 'refill_done', family_member_id: sam, data: { pharmacy: 'CVS' } },
    ])
  })

  it('copies appointment reminders to family who want them, once', async () => {
    await setUp('family')
    const sam = await joinedFamily('{appointments}')
    await joinedFamily('{refills}') // wants refills only
    await db.query(`insert into appointments (user_id, title, starts_at) values ($1, 'Cardiology', $2)`, [A, inDays(1, 15)])
    const ids = (await rows<{ id: string }>(`select id from reminders`)).map((r) => r.id)
    await db.query(`select queue_family_appointment_copies($1)`, [ids])
    await db.query(`select queue_family_appointment_copies($1)`, [ids])
    const copies = await rows<{ family_member_id: string }>(`select family_member_id from notices where kind = 'appointment'`)
    expect(copies).toHaveLength(ids.length)
    expect(copies.every((c) => c.family_member_id === sam)).toBe(true)
  })

  it("hands each notice to the sender once, with the right person's number", async () => {
    const tz = await setUp('family')
    await joinedFamily()
    await trackedMed(tz, 5)
    await queue()
    const got = await rows<{ phone: string; recipient_name: string; owner_name: string; plan: string }>(`select * from claim_due_notices(10) order by family_member_id nulls first`)
    expect(got.map((g) => [g.phone, g.recipient_name, g.owner_name, g.plan])).toEqual([
      ['+18135550123', 'Pat Lee', 'Pat Lee', 'family'],
      ['+18135550199', 'Sam', 'Pat Lee', 'family'],
    ])
    expect(await rows(`select * from claim_due_notices(10)`)).toHaveLength(0)
    await expect(as(A, () => db.query(`select * from claim_due_notices(10)`))).rejects.toThrow(/permission denied/)
    await expect(as(A, () => db.query(`select queue_refill_notices()`))).rejects.toThrow(/permission denied/)
  })
})
