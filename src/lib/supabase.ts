import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * The browser's connection to Supabase. Uses the publishable key, which is safe in the
 * browser: row-level security means each person can only reach their own rows.
 * Without the keys (local preview, or before Supabase is set up) this is null and the
 * site keeps everything on the device instead.
 */
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null
export const accountsEnabled = supabase !== null
