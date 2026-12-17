import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import AvatarMenu from './components/AvatarMenu.jsx'
import Ocean from './components/Ocean.jsx'
import { useResume } from './context/ResumeContext.jsx'
import Home from './pages/Home.jsx'
import Improve from './pages/Improve.jsx'
import { FaqPage, TermsPage } from './pages/InfoPage.jsx'
import Login from './pages/Login.jsx'
import OAuthPortal from './pages/OAuthPortal.jsx'
import Profile from './pages/Profile.jsx'
import Rate from './pages/Rate.jsx'
import Session from './pages/Session.jsx'
import Setup from './pages/Setup.jsx'
import Subscription from './pages/Subscription.jsx'

const BACK = {
  '/rate': '/',
  '/improve': '/',
  '/setup': '/',
  '/session': '/setup',
  '/login': '/',
  '/profile': '/',
  '/subscription': '/',
  '/terms': '/',
  '/faq': '/',
  '/oauth/google': '/login',
  '/oauth/linkedin': '/login',
}

export default function App() {
  const { file, history, saved, toggleSave, user } = useResume()
  const { pathname } = useLocation()
  const nav = useNavigate()
  const [histOpen, setHistOpen] = useState(false)
  useEffect(() => { document.body.dataset.v = pathname === '/' ? 'home' : pathname.slice(1) }, [pathname])

  const guard = el => (file ? el : <Navigate to="/" replace />)
  const sessionGuard = el => {
    if (!file) return <Navigate to="/" replace />
    if (!user) {
      return (
        <Navigate
          to="/login"
          replace
          state={{ returnTo: '/session', message: 'Sign in with Email or LinkedIn to start your voice interview.' }}
        />
      )
    }
    return el
  }

  return (
    <>
      <Ocean />
      <div className="mist" />
      <button className="back glass" onClick={() => nav(BACK[pathname] || '/')}>← Back</button>
      <button className="pill glass" aria-expanded={histOpen} onClick={() => setHistOpen(!histOpen)}>History</button>
      {pathname !== '/login' && !pathname.startsWith('/oauth/') && (
        user ? (
          <AvatarMenu />
        ) : (
          <button className="auth-pill glass" onClick={() => nav('/login', { state: { returnTo: pathname } })}>
            Sign in
          </button>
        )
      )}
      <div className={'panel glass' + (histOpen ? ' on' : '')} role="region" aria-label="Past activity">
        {history.length ? <ul>{history.map((h, i) => <li key={i}>{h}</li>)}</ul> : <p>Nothing yet. Upload a resume to get started.</p>}
      </div>
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/oauth/:provider" element={<OAuthPortal />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/subscription" element={<Subscription />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/rate" element={guard(<Rate />)} />
          <Route path="/improve" element={guard(<Improve />)} />
          <Route path="/setup" element={guard(<Setup />)} />
          <Route path="/session" element={sessionGuard(<Session />)} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <div className="me" aria-hidden="true">cove</div>
      <button className={'fab' + (saved ? ' on' : '')} aria-label="Save" aria-pressed={saved} onClick={toggleSave}>
        <svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z" /></svg>
      </button>
    </>
  )
}
