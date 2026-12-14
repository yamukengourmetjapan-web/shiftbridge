import { PUBLIC_BRAND } from '../../config/brand'
import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { isSupabaseConfigured, supabase } from '../../lib/supabase/client'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState('')

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return undefined
    }

    let active = true

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return

      if (error) {
        console.error('Unable to restore Supabase session:', error)
      }

      setSession(data?.session ?? null)
      setLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return
      setSession(nextSession)
      setLoading(false)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!supabase || !session?.user?.id) {
      setProfile(null)
      setProfileError('')
      setProfileLoading(false)
      return
    }

    let active = true

    const loadProfile = async () => {
      setProfileLoading(true)
      setProfileError('')

      const { data, error } = await supabase
        .from('profiles')
        .select('id, display_name, avatar_path, created_at, updated_at')
        .eq('id', session.user.id)
        .maybeSingle()

      if (!active) return

      if (error) {
        console.error('Unable to load authenticated profile:', error)
        setProfile(null)
        setProfileError('Profile could not be loaded.')
      } else {
        setProfile(data ?? null)
      }

      setProfileLoading(false)
    }

    loadProfile()

    return () => {
      active = false
    }
  }, [session?.user?.id])

  const value = useMemo(
    () => ({
      isSupabaseConfigured,
      session,
      user: session?.user ?? null,
      profile,
      loading,
      profileLoading,
      profileError,
      signIn: async ({ email, password }) =>
        supabase.auth.signInWithPassword({ email, password }),
      signUp: async ({ email, password, displayName }) =>
        supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo:
              import.meta.env.PROD && PUBLIC_BRAND.canonicalBaseUrl
                ? new URL('/login', PUBLIC_BRAND.canonicalBaseUrl).toString()
                : new URL('/login', window.location.origin).toString(),
            data: {
              full_name: displayName.trim(),
            },
          },
        }),
      signOut: async () => supabase.auth.signOut(),
    }),
    [loading, profile, profileError, profileLoading, session],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider')
  }

  return context
}
