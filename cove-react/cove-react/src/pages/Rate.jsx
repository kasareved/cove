import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Checklist from '../components/Checklist.jsx'
import { useResume } from '../context/ResumeContext.jsx'
import { callApi, DEMO } from '../lib/api.js'

export default function Rate() {
  const { file, resumeId, log, refreshHistory } = useResume()
  const nav = useNavigate()
  const [tone, setTone] = useState('brutal')
  const [res, setRes] = useState(null)
  const [n, setN] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let live = true
    setLoading(true)
    setN(0)
    callApi('/api/resume/rate', DEMO.rate, resumeId || file, { tone }).then(({ data, demo }) => {
      if (!live) return
      setRes({ ...data, demo })
      setLoading(false)
      log(`Roasted & rated resume: ${data.score}/10`)
      void refreshHistory()
    })
    return () => { live = false }
  }, [file, resumeId, tone, log, refreshHistory])

  useEffect(() => {
    if (!res) return
    let c = 0
    const iv = setInterval(() => {
      c++
      setN(c)
      if (c >= res.score) clearInterval(iv)
    }, 90)
    return () => clearInterval(iv)
  }, [res])

  return (
    <section className="view on" id="rate">
      <div className="card glass scroll-card">
        <div className="card-head">
          <div>
            <h2>Resume Roast & Score</h2>
            <p className="sub">{file.name}</p>
          </div>
          <div className="seg compact" role="radiogroup" aria-label="Roast tone">
            <button role="radio" aria-checked={tone === 'brutal'} onClick={() => setTone('brutal')}>Brutal roast</button>
            <button role="radio" aria-checked={tone === 'balanced'} onClick={() => setTone('balanced')}>Balanced</button>
          </div>
        </div>

        <div className="ring">
          <svg viewBox="0 0 120 120">
            <circle className="tr" cx="60" cy="60" r="54" />
            <circle className="fg" cx="60" cy="60" r="54" style={{ strokeDashoffset: res ? 339.3 * (1 - res.score / 10) : 339.3 }} />
          </svg>
          <div className="n"><span>{n}<small>/10</small></span></div>
        </div>
        <p className="sub" style={{ textAlign: 'center' }}>{loading ? 'Reading and roasting your resume…' : 'out of 10'}</p>

        {res && (
          <>
            {res.roast && (
              <div className="roast">
                <span className="verdict">{res.verdict || 'Roast Verdict'}</span>
                <p>{res.roast}</p>
              </div>
            )}
            <h2>Working well</h2>
            {res.good.map((x, i) => <div className="ck" style={{ cursor: 'default' }} key={i}>✓ <span>{x}</span></div>)}
            <h2 style={{ marginTop: 14 }}>Fix these</h2>
            <Checklist items={res.fix} />
            {res.demo && <p className="note">Demo result. Start the backend server to analyse your real resume.</p>}
          </>
        )}
        <div className="ctl" style={{ marginTop: 14 }}>
          <button className="b" onClick={() => nav('/improve')}>See how to improve</button>
          <button className="b p" onClick={() => nav('/setup')}>Practice interview</button>
        </div>
      </div>
    </section>
  )
}
