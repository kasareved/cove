import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { uploadResumeToObjectStore } from '../lib/api.js'

const Ctx = createContext(null)
export const useResume = () => useContext(Ctx)

const TOKEN_KEY = 'cove_auth_token'
const PENDING_KEY = 'cove_pending_auth_action'

export function ResumeProvider({ children }) {
  const [file, setFileState] = useState(null)
  const [resumeId, setResumeId] = useState(null)
  const [uploadStatus, setUploadStatus] = useState('idle') // idle | uploading | ready | offline
  const [storageMode, setStorageMode] = useState('')
  const [saved, setSaved] = useState(false)
  const [role, setRole] = useState('')
  const [minutes, setMinutes] = useState(20)
  const [history, setHistory] = useState([])

  const [authToken, setAuthToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '')
  const [user, setUser] = useState(null)
  const [googleConfigured, setGoogleConfigured] = useState(false)
  const [linkedinConfigured, setLinkedinConfigured] = useState(false)

  const setPendingAction = useCallback(action => {
    if (!action) sessionStorage.removeItem(PENDING_KEY)
    else sessionStorage.setItem(PENDING_KEY, JSON.stringify(action))
  }, [])

  const getPendingAction = useCallback(() => {
    try {
      const raw = sessionStorage.getItem(PENDING_KEY)
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  }, [])

  const refreshAuth = useCallback(async (tokenOverride = null) => {
    const tok = tokenOverride ?? localStorage.getItem(TOKEN_KEY) ?? ''
    try {
      const r = await fetch('/api/auth/me', {
        headers: tok ? { Authorization: `Bearer ${tok}` } : {},
      })
      if (!r.ok) return null
      const json = await r.json()
      setGoogleConfigured(Boolean(json.googleConfigured))
      setLinkedinConfigured(Boolean(json.linkedinConfigured))
      if (json.user) {
        setUser(json.user)
        if (tok) {
          localStorage.setItem(TOKEN_KEY, tok)
          setAuthToken(tok)
        }
      } else {
        setUser(null)
        localStorage.removeItem(TOKEN_KEY)
        setAuthToken('')
      }
      return json.user || null
    } catch {
      return null
    }
  }, [])

  useEffect(() => {
    void refreshAuth()
  }, [refreshAuth])

  const applyAuthResult = useCallback(data => {
    if (data?.token) {
      localStorage.setItem(TOKEN_KEY, data.token)
      setAuthToken(data.token)
    }
    if (data?.user) setUser(data.user)
    return data?.user || null
  }, [])

  const registerWithEmail = useCallback(async ({ email, password, name }) => {
    const r = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name }),
    })
    const json = await r.json()
    if (!r.ok) throw new Error(json.error || 'Registration failed.')
    return applyAuthResult(json)
  }, [applyAuthResult])

  const loginWithEmail = useCallback(async ({ email, password }) => {
    const r = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    const json = await r.json()
    if (!r.ok) throw new Error(json.error || 'Sign-in failed.')
    return applyAuthResult(json)
  }, [applyAuthResult])

  const loginWithGoogleDev = useCallback(async ({ email, name }) => {
    const r = await fetch('/api/auth/google/dev', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, name }),
    })
    const json = await r.json()
    if (!r.ok) throw new Error(json.error || 'Google sign-in failed.')
    return applyAuthResult(json)
  }, [applyAuthResult])

  const loginWithLinkedinDev = useCallback(async ({ email, name, linkedinUrl, linkedinHeadline, linkedinSummary, useProfileForInterview }) => {
    const r = await fetch('/api/auth/linkedin/dev', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, name, linkedinUrl, linkedinHeadline, linkedinSummary, useProfileForInterview }),
    })
    const json = await r.json()
    if (!r.ok) throw new Error(json.error || 'LinkedIn sign-in failed.')
    return applyAuthResult(json)
  }, [applyAuthResult])

  const updateProfilePreferences = useCallback(async payload => {
    const tok = localStorage.getItem(TOKEN_KEY) || authToken
    const r = await fetch('/api/auth/profile', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(tok ? { Authorization: `Bearer ${tok}` } : {}),
      },
      body: JSON.stringify(payload),
    })
    const json = await r.json()
    if (!r.ok) throw new Error(json.error || 'Failed to update profile preferences.')
    if (json.user) setUser(json.user)
    return json.user
  }, [authToken])

  const logout = useCallback(async () => {
    const tok = localStorage.getItem(TOKEN_KEY) || authToken
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: tok ? { Authorization: `Bearer ${tok}` } : {},
      })
    } catch {
      // Ignore network errors during sign-out
    }
    localStorage.removeItem(TOKEN_KEY)
    setAuthToken('')
    setUser(null)
  }, [authToken])

  const log = useCallback(
    t => setHistory(h => [t + ' · ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), ...h]),
    []
  )

  const refreshHistory = useCallback(async () => {
    try {
      const r = await fetch('/api/history')
      if (!r.ok) return
      const json = await r.json()
      if (Array.isArray(json.items) && json.items.length) {
        setHistory(
          json.items.map(item => {
            const time = new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            return `${item.text} · ${time}`
          })
        )
      }
    } catch {
      // Backend offline; keep in-memory history
    }
  }, [])

  useEffect(() => {
    void refreshHistory()
  }, [refreshHistory])

  const setFile = useCallback(
    async nextFile => {
      setFileState(nextFile)
      setResumeId(null)
      setSaved(false)
      setStorageMode('')
      if (!nextFile) {
        setUploadStatus('idle')
        return
      }
      setUploadStatus('uploading')
      try {
        const reg = await uploadResumeToObjectStore(nextFile)
        setResumeId(reg.resumeId)
        setStorageMode(reg.storageMode || '')
        setSaved(Boolean(reg.saved))
        setUploadStatus('ready')
        void refreshHistory()
      } catch {
        setUploadStatus('offline')
      }
    },
    [refreshHistory]
  )

  const toggleSave = useCallback(async () => {
    const next = !saved
    setSaved(next)
    if (!resumeId) return
    try {
      await fetch(`/api/resumes/${resumeId}/save`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ saved: next }),
      })
      void refreshHistory()
    } catch {
      // Keep local toggle if backend offline
    }
  }, [resumeId, saved, refreshHistory])

  return (
    <Ctx.Provider
      value={{
        file,
        setFile,
        resumeId,
        uploadStatus,
        storageMode,
        saved,
        toggleSave,
        role,
        setRole,
        minutes,
        setMinutes,
        history,
        log,
        refreshHistory,
        user,
        authToken,
        googleConfigured,
        linkedinConfigured,
        registerWithEmail,
        loginWithEmail,
        loginWithGoogleDev,
        loginWithLinkedinDev,
        updateProfilePreferences,
        refreshAuth,
        logout,
        setPendingAction,
        getPendingAction,
      }}
    >
      {children}
    </Ctx.Provider>
  )
}
