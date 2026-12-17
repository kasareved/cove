import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

const FAQS = [
  {
    q: 'Do I need an account to roast or improve my resume?',
    a: 'No. Uploading, roasting, scoring, editing in Resume Studio, and downloading .txt/.md/.doc files work without signing in. Sign-in is only required when exporting a PDF or starting a voice AI interview.',
  },
  {
    q: 'How do Cove’s two pre-improved resumes work?',
    a: 'Cove generates two complete drafts from your uploaded file—an Impact & Metrics Edition and a Clean Narrative Edition. You can switch templates, apply suggestions, reorder blocks, and export.',
  },
  {
    q: 'Why does LinkedIn ask to use my profile info?',
    a: 'With your permission, Cove combines your LinkedIn headline/experience with your uploaded resume so the voice AI interviewer asks sharper, role-specific follow-up questions.',
  },
  {
    q: 'How does the Voice AI Interview work?',
    a: 'When LiveKit, Deepgram, ElevenLabs, and OpenRouter keys are configured, you speak over real-time WebRTC audio with turn detection. Without those keys, Cove falls back to browser voice and microphone recording.',
  },
]

export function TermsPage() {
  const nav = useNavigate()
  return (
    <section className="view on" id="terms">
      <div className="card glass scroll-card">
        <h2>Terms &amp; Conditions</h2>
        <p className="sub">Effective December 2026 · Cove Resume &amp; Interview Platform</p>
        <div className="info-body">
          <p><strong>1. Resume Processing:</strong> Uploaded resumes are stored in your configured Object Store (DigitalOcean Spaces or local development storage) solely to analyze, improve, and personalize your mock interviews.</p>
          <p><strong>2. AI Guidance Disclaimer:</strong> Scores, roasts, rewritten drafts, and interview feedback are automated coaching suggestions—review all exported resume content before submitting job applications.</p>
          <p><strong>3. Optional Accounts &amp; Profile Consent:</strong> Email, Google, and LinkedIn login are optional until PDF export or voice interview start. LinkedIn profile data is used for interview personalization only when you opt in.</p>
          <p><strong>4. Audio &amp; Camera Privacy:</strong> Camera previews stay local in your browser. Voice audio is processed only during active interview sessions to generate transcripts and end-of-session feedback.</p>
        </div>
        <div className="ctl" style={{ marginTop: 14 }}>
          <button className="b p" onClick={() => nav(-1)}>Back</button>
        </div>
      </div>
    </section>
  )
}

export function FaqPage() {
  const nav = useNavigate()
  const [openIdx, setOpenIdx] = useState(0)
  return (
    <section className="view on" id="faq">
      <div className="card glass scroll-card">
        <h2>FAQ &amp; Help</h2>
        <p className="sub">Quick answers about Cove Resume Studio, Voice Interviews, and privacy.</p>
        <div className="faq-list">
          {FAQS.map((item, idx) => (
            <div key={item.q} className="faq-item">
              <button
                type="button"
                className="faq-q"
                aria-expanded={openIdx === idx}
                onClick={() => setOpenIdx(openIdx === idx ? -1 : idx)}
              >
                <span>{item.q}</span>
                <b>{openIdx === idx ? '−' : '+'}</b>
              </button>
              {openIdx === idx && <p className="faq-a">{item.a}</p>}
            </div>
          ))}
        </div>
        <div className="ctl" style={{ marginTop: 14 }}>
          <button className="b" onClick={() => nav('/terms')}>Terms &amp; Conditions</button>
          <button className="b p" onClick={() => nav(-1)}>Back</button>
        </div>
      </div>
    </section>
  )
}
