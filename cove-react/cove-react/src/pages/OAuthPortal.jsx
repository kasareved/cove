import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useResume } from '../context/ResumeContext.jsx'
import { safeReturnTo } from '../lib/api.js'

const SAVED_GOOGLE_KEY = 'cove_google_accounts'

function loadSavedGoogleAccounts() {
  try {
    const raw = localStorage.getItem(SAVED_GOOGLE_KEY)
    const arr = raw ? JSON.parse(raw) : []
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}

export default function OAuthPortal() {
  const { provider } = useParams()
  const {
    file,
    googleConfigured,
    linkedinConfigured,
    loginWithGoogleDev,
    loginWithLinkedinDev,
    updateProfilePreferences,
    refreshAuth,
    getPendingAction,
    setPendingAction,
  } = useResume()
  const nav = useNavigate()
  const loc = useLocation()
  const [params] = useSearchParams()

  const pending = loc.state || getPendingAction() || {}
  const returnTo = safeReturnTo(params.get('returnTo') || pending.returnTo)

  // Google Account Picker state
  const [accounts, setAccounts] = useState(() => loadSavedGoogleAccounts())
  const [addingGoogle, setAddingGoogle] = useState(() => loadSavedGoogleAccounts().length === 0)
  const [gName, setGName] = useState('')
  const [gEmail, setGEmail] = useState('')

  // LinkedIn Consent & Profile state
  const [liName, setLiName] = useState('')
  const [liEmail, setLiEmail] = useState('')
  const [liUrl, setLiUrl] = useState('')
  const [liHeadline, setLiHeadline] = useState('')
  const [liSummary, setLiSummary] = useState('')
  const [useProfile, setUseProfile] = useState(true)

  const [processing, setProcessing] = useState(false)
  const [err, setErr] = useState('')

  const oauthToken = params.get('token')

  const completeAndRedirect = () => {
    const action = pending.action
    setPendingAction(null)
    nav(returnTo, { replace: true, state: action === 'export-pdf' ? { autoExportPdf: true } : undefined })
  }

  // Handle return from real LinkedIn OAuth callback (?token=...)
  useEffect(() => {
    if (provider !== 'linkedin' || !oauthToken) return
    void refreshAuth(oauthToken).then(u => {
      if (u) {
        setLiName(u.name || '')
        setLiEmail(u.email || '')
      }
    })
  }, [provider, oauthToken, refreshAuth])

  const selectGoogleAccount = async acc => {
    setErr('')
    setProcessing(true)
    try {
      await loginWithGoogleDev({ email: acc.email, name: acc.name })
      const updated = [acc, ...accounts.filter(a => a.email !== acc.email)].slice(0, 4)
      localStorage.setItem(SAVED_GOOGLE_KEY, JSON.stringify(updated))
      setAccounts(updated)
      completeAndRedirect()
    } catch (e) {
      setErr(e.message)
      setProcessing(false)
    }
  }

  const handleGoogleForm = async e => {
    e.preventDefault()
    await selectGoogleAccount({ email: gEmail.trim().toLowerCase(), name: gName.trim() || gEmail.split('@')[0] })
  }

  const handleLinkedInSubmit = async e => {
    e.preventDefault()
    setErr('')
    setProcessing(true)
    try {
      if (oauthToken) {
        await updateProfilePreferences({
          linkedinUrl: liUrl || null,
          linkedinHeadline: liHeadline || null,
          linkedinSummary: liSummary || null,
          useProfileForInterview: useProfile,
        })
        completeAndRedirect()
        return
      }

      if (linkedinConfigured) {
        const origin = encodeURIComponent(window.location.origin)
        const ret = encodeURIComponent(returnTo)
        window.location.href = `/api/auth/linkedin/start?returnTo=${ret}&origin=${origin}&useProfile=${useProfile ? '1' : '0'}`
        return
      }

      await loginWithLinkedinDev({
        email: liEmail,
        name: liName,
        linkedinUrl: liUrl,
        linkedinHeadline: liHeadline,
        linkedinSummary: liSummary,
        useProfileForInterview: useProfile,
      })
      completeAndRedirect()
    } catch (e2) {
      setErr(e2.message)
      setProcessing(false)
    }
  }

  if (provider === 'google') {
    return (
      <section className="view on" id="oauth-google">
        <div className="card glass scroll-card login-card">
          <div className="oauth-brand">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" />
              <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1C3.3 21.3 7.3 24 12 24z" />
              <path fill="#FBBC05" d="M5.3 14.3c-.2-.7-.4-1.5-.4-2.3s.2-1.6.4-2.3V6.6H1.3C.5 8.2 0 10.1 0 12s.5 3.8 1.3 5.4l4-3.1z" />
              <path fill="#EA4335" d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.5-3.5C18 1.2 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
            </svg>
            <h2>Choose a Google account</h2>
          </div>
          <p className="sub">
            {processing
              ? 'Processing your Google account and creating your Cove session…'
              : 'Select an account to create or sign into your Cove account.'}
          </p>

          {!googleConfigured && (
            <p className="note" style={{ marginTop: 0 }}>
              Local Google account chooser preview (set <code>GOOGLE_CLIENT_ID</code> &amp; <code>GOOGLE_CLIENT_SECRET</code> in <code>.env</code> for live Google OAuth).
            </p>
          )}

          {accounts.length > 0 && !addingGoogle && (
            <div className="account-list">
              {accounts.map(acc => (
                <button key={acc.email} type="button" className="account-item" disabled={processing} onClick={() => void selectGoogleAccount(acc)}>
                  <span className="avatar-dot">{(acc.name || acc.email)[0].toUpperCase()}</span>
                  <span>
                    <b>{acc.name}</b>
                    <small>{acc.email}</small>
                  </span>
                </button>
              ))}
              <button type="button" className="account-item" disabled={processing} onClick={() => setAddingGoogle(true)}>
                <span className="avatar-dot">+</span>
                <span><b>Use another Google account</b></span>
              </button>
            </div>
          )}

          {addingGoogle && (
            <form onSubmit={handleGoogleForm}>
              <label className="lbl" htmlFor="g-name">Name on Google account</label>
              <input className="fld" id="g-name" value={gName} onChange={e => setGName(e.target.value)} placeholder="Vedant Sharma" required />
              <label className="lbl" htmlFor="g-email" style={{ marginTop: 10 }}>Google email</label>
              <input className="fld" id="g-email" type="email" value={gEmail} onChange={e => setGEmail(e.target.value)} placeholder="you@gmail.com" required />
              <div className="ctl" style={{ marginTop: 14, justifyContent: 'space-between' }}>
                <button type="button" className="b" onClick={() => (accounts.length ? setAddingGoogle(false) : nav('/login'))}>
                  Back
                </button>
                <button type="submit" className="b p" disabled={processing}>
                  {processing ? 'Processing account…' : 'Continue'}
                </button>
              </div>
            </form>
          )}
          {err && <p className="err" style={{ marginTop: 8 }}>{err}</p>}
        </div>
      </section>
    )
  }

  return (
    <section className="view on" id="oauth-linkedin">
      <div className="card glass scroll-card login-card">
        <div className="oauth-brand">
          <svg viewBox="0 0 24 24" aria-hidden="true" style={{ fill: '#0a66c2' }}>
            <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
          </svg>
          <h2>Connect LinkedIn</h2>
        </div>
        <p className="sub">
          {oauthToken
            ? 'LinkedIn connected! Choose whether Cove can combine your profile with your uploaded resume for a sharper interview.'
            : 'Authorize LinkedIn and choose whether Cove can use your profile & uploaded resume info for better interviews.'}
        </p>

        <form onSubmit={handleLinkedInSubmit}>
          <label className="consent-box">
            <input type="checkbox" checked={useProfile} onChange={e => setUseProfile(e.target.checked)} />
            <span>
              <b>Allow Cove to use my LinkedIn profile &amp; uploaded resume ({file?.name || 'resume'})</b>
              <small>Used only to tailor interview questions and end-of-session feedback to your real background.</small>
            </span>
          </label>

          {(!linkedinConfigured || oauthToken) && (
            <>
              {!oauthToken && (
                <>
                  <label className="lbl" htmlFor="li-p-name" style={{ marginTop: 10 }}>Full name</label>
                  <input className="fld" id="li-p-name" value={liName} onChange={e => setLiName(e.target.value)} placeholder="Vedant Sharma" required />
                  <label className="lbl" htmlFor="li-p-email" style={{ marginTop: 10 }}>LinkedIn email</label>
                  <input className="fld" id="li-p-email" type="email" value={liEmail} onChange={e => setLiEmail(e.target.value)} placeholder="you@example.com" required />
                </>
              )}
              <label className="lbl" htmlFor="li-p-url" style={{ marginTop: 10 }}>LinkedIn profile URL (optional)</label>
              <input className="fld" id="li-p-url" value={liUrl} onChange={e => setLiUrl(e.target.value)} placeholder="https://linkedin.com/in/username" />

              {useProfile && (
                <>
                  <label className="lbl" htmlFor="li-p-head" style={{ marginTop: 10 }}>LinkedIn headline / current role (optional)</label>
                  <input className="fld" id="li-p-head" value={liHeadline} onChange={e => setLiHeadline(e.target.value)} placeholder="e.g. Full-Stack Engineer · React & Node.js" />

                  <label className="lbl" htmlFor="li-p-sum" style={{ marginTop: 10 }}>Key experience / skills from LinkedIn (optional)</label>
                  <textarea
                    className="fld"
                    id="li-p-sum"
                    rows={3}
                    value={liSummary}
                    onChange={e => setLiSummary(e.target.value)}
                    placeholder="Paste highlights or skills so the AI interviewer asks deeper role-specific questions…"
                  />
                </>
              )}
            </>
          )}

          {err && <p className="err" style={{ marginTop: 8 }}>{err}</p>}

          <div className="ctl" style={{ marginTop: 14, justifyContent: 'space-between' }}>
            <button type="button" className="b" onClick={() => nav('/login')}>Back</button>
            <button type="submit" className="linkedin-btn" style={{ width: 'auto', padding: '10px 20px' }} disabled={processing}>
              {processing ? 'Connecting…' : oauthToken ? 'Continue to Cove' : linkedinConfigured ? 'Authorize on LinkedIn' : 'Allow & Continue'}
            </button>
          </div>
        </form>
      </div>
    </section>
  )
}
