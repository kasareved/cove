import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useResume } from '../context/ResumeContext.jsx'

const OK = ['pdf', 'doc', 'docx']

export default function Home() {
  const { file, setFile, uploadStatus, storageMode, user, log } = useResume()
  const nav = useNavigate()
  const input = useRef(null)
  const [err, setErr] = useState('')
  const [over, setOver] = useState(false)

  const pick = f => {
    setErr('')
    if (!f) return
    if (!OK.includes(f.name.split('.').pop().toLowerCase())) return setErr('Only PDF, DOC and DOCX files are supported.')
    if (f.size > 5 * 1024 * 1024) return setErr('That file is over 5 MB. Upload a smaller one.')
    log('Uploaded ' + f.name)
    void setFile(f)
  }

  const goOrPromptUpload = route => {
    if (!file) {
      setErr('Upload your resume first.')
      input.current?.click()
      return
    }
    nav(route)
  }

  const greetingName = user?.name ? `, ${user.name.split(' ')[0]}` : ''

  return (
    <section className="view on" id="home">
      <div className="center-stage">
        <h1>{file ? `What would you like to do${greetingName}?` : `Upload your resume`}</h1>
        {!file && <p className="hint">Drop your resume</p>}

        {!file ? (
          <div
            className={'drop glass center-drop' + (over ? ' over' : '')}
            tabIndex={0}
            role="button"
            aria-label="Upload your resume"
            onClick={() => input.current?.click()}
            onKeyDown={e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                input.current?.click()
              }
            }}
            onDragOver={e => { e.preventDefault(); setOver(true) }}
            onDragLeave={() => setOver(false)}
            onDrop={e => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]) }}
          >
            <div className="upload-chip-btn" style={{ margin: '0 auto 10px' }}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
              <span>Upload your resume</span>
            </div>
            <small>PDF, DOC or DOCX · up to 5 MB</small>
          </div>
        ) : (
          <div className="file glass on">
            <span>{file.name}</span>
            {uploadStatus === 'uploading' && <small className="badge">Syncing…</small>}
            {uploadStatus === 'ready' && <small className="badge">{storageMode === 'do-spaces' ? 'Spaces' : 'Ready'}</small>}
            <button
              type="button"
              aria-label="Remove resume"
              onClick={() => { void setFile(null); if (input.current) input.current.value = '' }}
            >
              ×
            </button>
          </div>
        )}

        <input ref={input} type="file" accept=".pdf,.doc,.docx" hidden onChange={e => pick(e.target.files[0])} />
        {err && <p className="err" role="alert">{err}</p>}

        <div className="quick-pills">
          <button type="button" className="qpill glass" onClick={() => goOrPromptUpload('/rate')}>
            <b>Roast &amp; rate</b>
            <span>Score /10 + brutal critique</span>
          </button>
          <button type="button" className="qpill glass" onClick={() => goOrPromptUpload('/improve')}>
            <b>Resume Studio</b>
            <span>2 drafts, templates &amp; export</span>
          </button>
          <button type="button" className="qpill glass" onClick={() => goOrPromptUpload('/setup')}>
            <b>Voice interview</b>
            <span>Live AI mock interview + feedback</span>
          </button>
        </div>
      </div>
    </section>
  )
}
