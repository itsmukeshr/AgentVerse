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
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '')
  const normalized = path.startsWith('/') ? path : `/${path}`
  return `${origin}${base}${normalized}`
}

/**
 * Check Supabase public auth settings before redirecting to Google OAuth,
 * preventing users from landing on Supabase's raw 400 JSON error page when
 * the Google provider is not yet enabled in the Supabase Dashboard.
 */
export async function checkGoogleProviderEnabled() {
  if (!isSupabaseConfigured) return false
  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: supabasePublishableKey },
    })
    if (!res.ok) return true // Fallback to normal OAuth flow if check cannot run
    const data = await res.json()
    return Boolean(data?.external?.google)
  } catch {
    return true
  }
}
