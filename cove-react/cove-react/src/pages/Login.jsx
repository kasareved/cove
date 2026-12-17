import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useResume } from '../context/ResumeContext.jsx'
import { safeReturnTo } from '../lib/api.js'

export default function Login() {
  const {
    user,
    googleConfigured,
    linkedinConfigured,
    registerWithEmail,
    loginWithEmail,
    refreshAuth,
    getPendingAction,
    setPendingAction,
  } = useResume()
  const nav = useNavigate()
  const loc = useLocation()
  const [params] = useSearchParams()

  const pending = loc.state || getPendingAction() || {}
  const returnTo = safeReturnTo(params.get('returnTo') || pending.returnTo)
  const reason =
    pending.message ||
    'Sign in is optional—register or sign in with Google or LinkedIn to export PDFs or start a voice interview.'

  const [mode, setMode] = useState('login') // 'login' | 'register'
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState(params.get('error') || '')
  const [busy, setBusy] = useState(false)

  const finishRedirect = () => {
    const action = pending.action
    setPendingAction(null)
    nav(returnTo, { replace: true, state: action === 'export-pdf' ? { autoExportPdf: true } : undefined })
  }

  useEffect(() => {
    const token = params.get('token')
    if (!token) return
    setBusy(true)
    refreshAuth(token).then(u => {
      setBusy(false)
      if (u) finishRedirect()
    })
  }, [params])

  useEffect(() => {
    if (user && !params.get('token')) {
      finishRedirect()
    }
  }, [user])

  const handleEmailSubmit = async e => {
    e.preventDefault()
    setErr('')
    setBusy(true)
    try {
      if (mode === 'register') {
        await registerWithEmail({ name, email, password })
      } else {
        await loginWithEmail({ email, password })
      }
      finishRedirect()
    } catch (e2) {
      setErr(e2.message)
    } finally {
      setBusy(false)
    }
  }

  const handleGoogleClick = () => {
    setErr('')
    if (googleConfigured) {
      const origin = encodeURIComponent(window.location.origin)
      const ret = encodeURIComponent(returnTo)
      window.location.href = `/api/auth/google/start?returnTo=${ret}&origin=${origin}`
      return
    }
    nav('/oauth/google', { state: pending })
  }

  const handleLinkedInClick = () => {
    setErr('')
    nav('/oauth/linkedin', { state: { ...pending, liveOAuth: linkedinConfigured } })
  }

  return (
    <section className="view on" id="login">
      <div className="card glass scroll-card login-card">
        <h2>{mode === 'register' ? 'Create your Cove account' : 'Sign in to Cove'}</h2>
        <p className="sub">{reason}</p>

        <div className="oauth-stack">
          <button type="button" className="google-btn" disabled={busy} onClick={handleGoogleClick}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" />
              <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1C3.3 21.3 7.3 24 12 24z" />
              <path fill="#FBBC05" d="M5.3 14.3c-.2-.7-.4-1.5-.4-2.3s.2-1.6.4-2.3V6.6H1.3C.5 8.2 0 10.1 0 12s.5 3.8 1.3 5.4l4-3.1z" />
              <path fill="#EA4335" d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.5-3.5C18 1.2 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
            </svg>
            Continue with Email (Google)
          </button>

          <button type="button" className="linkedin-btn" disabled={busy} onClick={handleLinkedInClick}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
            </svg>
            Continue with LinkedIn
          </button>
        </div>

        <div className="divider"><span>or use password</span></div>

        <div className="seg" role="tablist" aria-label="Account mode" style={{ marginBottom: 14 }}>
          <button type="button" role="tab" aria-checked={mode === 'login'} onClick={() => { setMode('login'); setErr('') }}>
            Sign in
          </button>
          <button type="button" role="tab" aria-checked={mode === 'register'} onClick={() => { setMode('register'); setErr('') }}>
            Register (new user)
          </button>
        </div>

        <form onSubmit={handleEmailSubmit}>
          {mode === 'register' && (
            <>
              <label className="lbl" htmlFor="auth-name">Full name</label>
              <input className="fld" id="auth-name" value={name} onChange={e => setName(e.target.value)} placeholder="Your full name" autoComplete="name" required />
            </>
          )}

          <label className="lbl" htmlFor="auth-email" style={{ marginTop: mode === 'register' ? 10 : 0 }}>Email</label>
          <input className="fld" id="auth-email" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required />

          <label className="lbl" htmlFor="auth-pass" style={{ marginTop: 10 }}>Password (min 6 characters)</label>
          <input
            className="fld"
            id="auth-pass"
            type="password"
            minLength={6}
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="••••••••"
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            required
          />

          {err && <p className="err" style={{ marginTop: 8 }} role="alert">{err}</p>}

          <div className="ctl" style={{ marginTop: 14, justifyContent: 'space-between' }}>
            <button type="button" className="b" onClick={() => { setPendingAction(null); nav(-1) }}>
              Not now
            </button>
            <button type="submit" className="b p" disabled={busy}>
              {busy ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Sign in'}
            </button>
          </div>
        </form>
      </div>
    </section>
  )
}
