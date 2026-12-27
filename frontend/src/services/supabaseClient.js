import { createClient } from '@supabase/supabase-js'

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim()
const supabasePublishableKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim()

export const isSupabaseConfigured =
  Boolean(supabaseUrl) &&
  !supabaseUrl.includes('your-project-ref') &&
  Boolean(supabasePublishableKey) &&
  supabasePublishableKey !== 'sb_publishable_your_key_here'

// Only instantiate with valid values; never crash the app when .env is not configured yet.
export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null

export function getSafeRedirectUrl(path = '/auth/callback') {
  const origin = window.location.origin
  const normalized = path.startsWith('/') ? path : `/${path}`
  return `${origin}${normalized}`
}
