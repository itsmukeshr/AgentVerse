import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import {
  checkGoogleProviderEnabled,
  getSafeRedirectUrl,
  isSupabaseConfigured,
  supabase,
} from '../services/supabaseClient'
import { extractErrorMessage, getMe } from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState('')

  const loadBackendProfile = useCallback(async (activeSession) => {
    if (!activeSession?.access_token) {
      setProfile(null)
      return null
    }
    const emailVerified = Boolean(activeSession.user?.email_confirmed_at)
    if (!emailVerified) {
      setProfile({
        id: activeSession.user.id,
        email: activeSession.user.email,
        full_name:
          activeSession.user.user_metadata?.full_name ||
          activeSession.user.user_metadata?.name ||
          activeSession.user.email?.split('@')[0],
        role: 'USER',
        is_active: true,
        email_verified: false,
        auth_provider: activeSession.user.app_metadata?.provider || 'email',
      })
      return null
    }

    try {
      // Trusted profile & role always come from FastAPI verifying against Supabase Auth + profiles table.
      const me = await getMe()
      setProfile(me)
      setAuthError('')
      return me
    } catch (err) {
      // Safe fallback display object strictly with USER role if backend is temporarily unreachable
      const msg = extractErrorMessage(err)
      setAuthError(msg)
      if (err?.response?.status === 403 && msg.toLowerCase().includes('deactivated')) {
        await supabase?.auth.signOut()
        setSession(null)
        setProfile(null)
        return null
      }
      setProfile(null)
      return null
    }
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false)
      return undefined
    }

    let mounted = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return
      const current = data?.session || null
      setSession(current)
      if (current) {
        await loadBackendProfile(current)
      }
      if (mounted) setLoading(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, newSession) => {
      if (!mounted) return
      setSession(newSession)
      if (newSession) {
        await loadBackendProfile(newSession)
      } else {
        setProfile(null)
      }
      setLoading(false)
    })

    return () => {
      mounted = false
      listener?.subscription?.unsubscribe()
    }
  }, [loadBackendProfile])

  const signInWithGoogle = async () => {
    if (!supabase) throw new Error('Supabase is not configured. Check frontend/.env.')
    const googleEnabled = await checkGoogleProviderEnabled()
    if (!googleEnabled) {
      throw new Error(
        'Google Sign-In is not enabled in your Supabase project yet. Open Supabase Dashboard → Authentication → Providers → Google, enable it with your Google Cloud OAuth Client ID & Secret, and click Save. You can use Email & Password below in the meantime.'
      )
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: getSafeRedirectUrl('/auth/callback'),
        queryParams: { access_type: 'offline', prompt: 'select_account' },
      },
    })
    if (error) throw error
  }

  const signUpWithEmail = async ({ fullName, email, password }) => {
    if (!supabase) throw new Error('Supabase is not configured. Check frontend/.env.')
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        emailRedirectTo: getSafeRedirectUrl('/auth/callback'),
        // Role is strictly assigned as USER by PostgreSQL trigger — never sent from client.
        data: { full_name: fullName.trim() },
      },
    })
    if (error) throw error
    return data
  }

  const signInWithEmail = async ({ email, password }) => {
    if (!supabase) throw new Error('Supabase is not configured. Check frontend/.env.')
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    })
    if (error) throw error
    if (data?.session && !data.session.user?.email_confirmed_at) {
      return { session: data.session, profile: null, needsVerification: true }
    }
    const me = await loadBackendProfile(data.session)
    return { session: data.session, profile: me, needsVerification: false }
  }

  const resendVerificationEmail = async (email) => {
    if (!supabase) throw new Error('Supabase is not configured. Check frontend/.env.')
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: getSafeRedirectUrl('/auth/callback') },
    })
    if (error) throw error
  }

  const requestPasswordReset = async (email) => {
    if (!supabase) throw new Error('Supabase is not configured. Check frontend/.env.')
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: getSafeRedirectUrl('/reset-password'),
    })
    if (error) throw error
  }

  const updatePassword = async (newPassword) => {
    if (!supabase) throw new Error('Supabase is not configured. Check frontend/.env.')
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    if (error) throw error
  }

  const signOut = async () => {
    if (supabase) await supabase.auth.signOut()
    setSession(null)
    setProfile(null)
    setAuthError('')
  }

  const refreshProfile = async () => {
    if (!session) return null
    return loadBackendProfile(session)
  }

  const value = {
    configured: isSupabaseConfigured,
    session,
    user: session?.user || null,
    profile,
    role: profile?.role || 'USER',
    isAuthenticated: Boolean(session),
    isVerified: Boolean(session?.user?.email_confirmed_at),
    isAdmin: profile?.role === 'ADMIN',
    loading,
    authError,
    signInWithGoogle,
    signUpWithEmail,
    signInWithEmail,
    resendVerificationEmail,
    requestPasswordReset,
    updatePassword,
    signOut,
    refreshProfile,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>.')
  return ctx
}
