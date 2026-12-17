import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useResume } from '../context/ResumeContext.jsx'

function initialsFor(user) {
  const src = (user?.name || user?.email || 'C').trim()
  const parts = src.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return src[0].toUpperCase()
}

export default function AvatarMenu() {
  const { user, logout } = useResume()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const onDocClick = e => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false)
    }
    const onKey = e => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!user) return null

  const go = to => {
    setOpen(false)
    nav(to)
  }

  return (
    <div className="avatar-wrap" ref={wrapRef}>
      <button
        type="button"
        className="avatar-btn glass"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        onClick={() => setOpen(v => !v)}
      >
        {user.avatarUrl ? (
          <img src={user.avatarUrl} alt={user.name || 'Profile'} />
        ) : (
          <span>{initialsFor(user)}</span>
        )}
      </button>

      {open && (
        <div className="avatar-menu glass" role="menu">
          <div className="avatar-menu-head">
            <div className="avatar-mini">
              {user.avatarUrl ? <img src={user.avatarUrl} alt="" /> : <span>{initialsFor(user)}</span>}
            </div>
            <div>
              <b>
                {user.name || 'Cove User'}{' '}
                <span className="plan-tag">{(user.plan || 'free').toUpperCase()}</span>
              </b>
              <small>{user.email}</small>
            </div>
          </div>

          <div className="avatar-menu-sep" />

          <button type="button" role="menuitem" className="avatar-menu-item" onClick={() => go('/profile')}>
            Edit Profile
          </button>
          <button type="button" role="menuitem" className="avatar-menu-item" onClick={() => go('/subscription')}>
            Subscription
          </button>

          <div className="avatar-menu-sep" />

          <button type="button" role="menuitem" className="avatar-menu-item" onClick={() => go('/terms')}>
            Terms &amp; Conditions
          </button>
          <button type="button" role="menuitem" className="avatar-menu-item" onClick={() => go('/faq')}>
            FAQ &amp; Help
          </button>

          <div className="avatar-menu-sep" />

          <button
            type="button"
            role="menuitem"
            className="avatar-menu-item danger"
            onClick={() => {
              setOpen(false)
              void logout()
            }}
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  )
}
