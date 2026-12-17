import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useResume } from '../context/ResumeContext.jsx'
import { PRESET_AVATARS } from '../lib/avatars.js'

function resizeImageToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read image file.'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Invalid image file.'))
      img.onload = () => {
        const size = 200
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        const scale = Math.max(size / img.width, size / img.height)
        const w = img.width * scale
        const h = img.height * scale
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h)
        resolve(canvas.toDataURL('image/jpeg', 0.85))
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}

export default function Profile() {
  const { user, updateProfilePreferences } = useResume()
  const nav = useNavigate()
  const pfpInput = useRef(null)

  const [name, setName] = useState(user?.name || '')
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '')
  const [pfpPickerOpen, setPfpPickerOpen] = useState(false)
  const [linkedinHeadline, setLinkedinHeadline] = useState(user?.linkedinHeadline || '')
  const [linkedinSummary, setLinkedinSummary] = useState(user?.linkedinSummary || '')
  const [linkedinUrl, setLinkedinUrl] = useState(user?.linkedinUrl || '')
  const [useProfile, setUseProfile] = useState(user?.useProfileForInterview ?? true)
  const [saving, setSaving] = useState(false)
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!user) return
    setName(user.name || '')
    setAvatarUrl(user.avatarUrl || '')
    setLinkedinHeadline(user.linkedinHeadline || '')
    setLinkedinSummary(user.linkedinSummary || '')
    setLinkedinUrl(user.linkedinUrl || '')
    setUseProfile(user.useProfileForInterview ?? true)
  }, [user])

  if (!user) {
    return (
      <section className="view on" id="profile">
        <div className="card glass">
          <h2>Profile</h2>
          <p className="sub">Sign in to create and customize your Cove profile.</p>
          <button className="b p" onClick={() => nav('/login', { state: { returnTo: '/profile' } })}>Sign in</button>
        </div>
      </section>
    )
  }

  const handlePfpChange = async e => {
    const f = e.target.files?.[0]
    if (!f) return
    setErr('')
    try {
      const dataUrl = await resizeImageToDataUrl(f)
      setAvatarUrl(dataUrl)
      setPfpPickerOpen(false)
      setNote('Photo selected — click Save profile to apply.')
    } catch (e2) {
      setErr(e2.message)
    }
  }

  const selectPresetAvatar = preset => {
    setAvatarUrl(preset.url)
    setPfpPickerOpen(false)
    setNote(`Selected "${preset.label}" avatar — click Save profile to apply.`)
  }

  const handleSave = async e => {
    e.preventDefault()
    setErr('')
    setNote('')
    setSaving(true)
    try {
      await updateProfilePreferences({
        name,
        avatarUrl,
        linkedinUrl,
        linkedinHeadline,
        linkedinSummary,
        useProfileForInterview: useProfile,
      })
      setNote('Profile saved!')
    } catch (e2) {
      setErr(e2.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="view on" id="profile">
      <div className="card glass scroll-card">
        <h2>Edit Profile</h2>
        <p className="sub">Click your profile picture to upload a photo or choose a Cove avatar.</p>

        <form onSubmit={handleSave}>
          <div className="pfp-row">
            <button
              type="button"
              className="pfp-preview pfp-trigger"
              aria-expanded={pfpPickerOpen}
              aria-label="Change profile picture"
              onClick={() => setPfpPickerOpen(v => !v)}
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt={name || 'Avatar'} />
              ) : (
                <span>{(name || user.email || 'C')[0].toUpperCase()}</span>
              )}
              <em className="pfp-badge">Edit</em>
            </button>
            <div>
              <b style={{ display: 'block', fontSize: 15 }}>{name || 'Cove User'}</b>
              <small style={{ color: 'var(--ink2)' }}>{user.email}</small>
              <div style={{ marginTop: 6 }}>
                <button type="button" className="link-btn" onClick={() => setPfpPickerOpen(v => !v)}>
                  {pfpPickerOpen ? 'Hide avatar options' : 'Change profile picture'}
                </button>
              </div>
            </div>
          </div>

          {pfpPickerOpen && (
            <div className="pfp-picker">
              <div className="pfp-actions">
                <input ref={pfpInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={handlePfpChange} />
                <button type="button" className="b p" onClick={() => pfpInput.current?.click()}>
                  Upload photo
                </button>
                {avatarUrl && (
                  <button
                    type="button"
                    className="b"
                    onClick={() => {
                      setAvatarUrl('')
                      setPfpPickerOpen(false)
                    }}
                  >
                    Use initials
                  </button>
                )}
              </div>

              <span className="lbl" style={{ marginTop: 12 }}>Or select a Cove avatar</span>
              <div className="preset-grid">
                {PRESET_AVATARS.map(preset => (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.label}
                    className={'preset-av' + (avatarUrl === preset.url ? ' on' : '')}
                    onClick={() => selectPresetAvatar(preset)}
                  >
                    <img src={preset.url} alt={preset.label} />
                  </button>
                ))}
              </div>
            </div>
          )}

          <label className="lbl" htmlFor="prof-name">Display name</label>
          <input id="prof-name" className="fld" value={name} onChange={e => setName(e.target.value)} placeholder="Your name" required />

          <label className="lbl" htmlFor="prof-head" style={{ marginTop: 10 }}>Headline / Current role</label>
          <input id="prof-head" className="fld" value={linkedinHeadline} onChange={e => setLinkedinHeadline(e.target.value)} placeholder="e.g. Full-Stack Developer · React & Node.js" />

          <label className="lbl" htmlFor="prof-sum" style={{ marginTop: 10 }}>Experience &amp; skills summary</label>
          <textarea
            id="prof-sum"
            className="fld"
            rows={3}
            value={linkedinSummary}
            onChange={e => setLinkedinSummary(e.target.value)}
            placeholder="Optional context used alongside your uploaded resume during AI interviews…"
          />

          <label className="lbl" htmlFor="prof-li" style={{ marginTop: 10 }}>LinkedIn profile URL</label>
          <input id="prof-li" className="fld" value={linkedinUrl} onChange={e => setLinkedinUrl(e.target.value)} placeholder="https://linkedin.com/in/username" />

          <label className="consent-box" style={{ marginTop: 12 }}>
            <input type="checkbox" checked={useProfile} onChange={e => setUseProfile(e.target.checked)} />
            <span>
              <b>Use my profile info in AI interviews</b>
              <small>Combines your profile summary with your uploaded resume for deeper interview questions.</small>
            </span>
          </label>

          {err && <p className="err" style={{ marginTop: 8 }}>{err}</p>}
          {note && <p className="note" style={{ marginTop: 8 }}>{note}</p>}

          <div className="ctl" style={{ marginTop: 14, justifyContent: 'space-between' }}>
            <button type="button" className="b" onClick={() => nav(-1)}>Back</button>
            <button type="submit" className="b p" disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</button>
          </div>
        </form>
      </div>
    </section>
  )
}
