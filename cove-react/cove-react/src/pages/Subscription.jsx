import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useResume } from '../context/ResumeContext.jsx'

const PLANS = [
  {
    id: 'free',
    name: 'Free',
    price: '$0',
    period: 'forever',
    desc: 'Great for quick resume roasts and editing.',
    features: [
      'Resume Roast & 10-point score',
      '2 pre-improved drafts in Resume Studio',
      '.txt, .md, and .doc exports',
      '2 practice voice interviews / month',
    ],
  },
  {
    id: 'pro',
    name: 'Cove Pro',
    price: '$12',
    period: '/ month',
    badge: 'Popular',
    desc: 'Unlimited voice interviews, PDF exports & AI coaching.',
    features: [
      'Unlimited Resume Roasts & Studio templates',
      'Unlimited PDF exports & saved drafts',
      'Unlimited LiveKit Voice AI interviews',
      'LinkedIn + Resume blended interview prep',
    ],
  },
  {
    id: 'career',
    name: 'Career Plus',
    price: '$24',
    period: '/ month',
    desc: 'For active job seekers targeting multiple roles.',
    features: [
      'Everything in Cove Pro',
      'Role-specific interview question banks',
      'Detailed question-by-question feedback archive',
      'Priority AI processing & voice latency',
    ],
  },
]

export default function Subscription() {
  const { user, updateProfilePreferences } = useResume()
  const nav = useNavigate()
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')

  const currentPlan = user?.plan || 'free'

  const selectPlan = async planId => {
    setErr('')
    setNote('')
    if (!user) {
      nav('/login', { state: { returnTo: '/subscription', message: 'Sign in to manage your Cove subscription.' } })
      return
    }
    setBusy(planId)
    try {
      await updateProfilePreferences({ plan: planId })
      setNote(`Switched to ${PLANS.find(p => p.id === planId)?.name} plan.`)
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy('')
    }
  }

  return (
    <section className="view on" id="subscription">
      <div className="card glass scroll-card sub-card">
        <div className="card-head">
          <div>
            <h2>Cove Subscription</h2>
            <p className="sub">Choose the plan that fits your job search.</p>
          </div>
          <span className="signal">Current: {currentPlan.toUpperCase()}</span>
        </div>

        <div className="plan-grid">
          {PLANS.map(plan => {
            const active = currentPlan === plan.id
            return (
              <div key={plan.id} className={'plan-item' + (active ? ' on' : '')}>
                <div className="plan-top">
                  <h3>{plan.name}</h3>
                  {plan.badge && <span className="plan-tag">{plan.badge}</span>}
                </div>
                <div className="plan-price">
                  <b>{plan.price}</b>
                  <small>{plan.period}</small>
                </div>
                <p className="plan-desc">{plan.desc}</p>
                <ul>
                  {plan.features.map(f => <li key={f}>✓ {f}</li>)}
                </ul>
                <button
                  type="button"
                  className={active ? 'b' : 'b p'}
                  disabled={active || busy === plan.id}
                  onClick={() => void selectPlan(plan.id)}
                >
                  {active ? 'Current plan' : busy === plan.id ? 'Updating…' : `Choose ${plan.name}`}
                </button>
              </div>
            )
          })}
        </div>

        {err && <p className="err" style={{ marginTop: 10 }}>{err}</p>}
        {note && <p className="note" style={{ marginTop: 10 }}>{note}</p>}

        <div className="ctl" style={{ marginTop: 14 }}>
          <button className="b" onClick={() => nav(-1)}>Back</button>
        </div>
      </div>
    </section>
  )
}
