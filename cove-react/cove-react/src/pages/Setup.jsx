import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useResume } from '../context/ResumeContext.jsx'
import { getStructuredStages } from '../lib/interviewPlan.js'

const DURS = [10, 20, 30, 45]

const ROLES = [
  // Software & Web Engineering
  'Software Engineer',
  'Senior Software Engineer',
  'Staff Software Engineer',
  'Principal Software Engineer',
  'Software Engineering Intern',
  'Junior Software Developer',
  'Full Stack Developer',
  'MERN Stack Developer',
  'MEAN Stack Developer',
  'Frontend Developer',
  'Backend Developer',
  'Web Developer',
  'React Developer',
  'Next.js Developer',
  'Angular Developer',
  'Vue.js Developer',
  'Node.js Developer',
  'TypeScript Developer',
  'JavaScript Developer',
  'Python Developer',
  'Java Developer',
  'Spring Boot Developer',
  'Go (Golang) Developer',
  'Rust Developer',
  'C++ Developer',
  'C# / .NET Developer',
  'PHP / Laravel Developer',
  'Ruby on Rails Developer',
  'GraphQL / API Engineer',
  'Microservices Architect',
  'Solutions Architect',
  'Enterprise Architect',

  // Mobile & Cross-Platform
  'Mobile App Developer',
  'iOS Developer',
  'Android Developer',
  'React Native Developer',
  'Flutter Developer',
  'Kotlin Multiplatform Developer',

  // AI, ML & Data
  'AI Engineer',
  'Generative AI Engineer',
  'LLM / Prompt Engineer',
  'Machine Learning Engineer',
  'MLOps Engineer',
  'Deep Learning Engineer',
  'NLP Engineer',
  'Computer Vision Engineer',
  'Research Scientist',
  'Data Scientist',
  'Data Analyst',
  'Senior Data Analyst',
  'Business Intelligence (BI) Analyst',
  'Data Engineer',
  'Analytics Engineer',
  'Big Data Engineer',
  'Database Administrator (DBA)',
  'Quantitative Analyst',

  // Cloud, DevOps & Infrastructure
  'DevOps Engineer',
  'Site Reliability Engineer (SRE)',
  'Cloud Engineer',
  'Cloud Architect',
  'AWS Solutions Architect',
  'Azure Cloud Engineer',
  'GCP Cloud Engineer',
  'Platform Engineer',
  'Infrastructure Engineer',
  'Kubernetes / Container Engineer',
  'Linux Systems Administrator',
  'Network Engineer',
  'Build & Release Engineer',

  // Cybersecurity & Compliance
  'Cybersecurity Analyst',
  'Security Engineer',
  'Application Security (AppSec) Engineer',
  'Cloud Security Engineer',
  'Penetration Tester / Ethical Hacker',
  'SOC Analyst',
  'Information Security Manager',
  'GRC (Governance, Risk & Compliance) Analyst',

  // QA, Systems, Embedded & Specialized Tech
  'QA Engineer',
  'SDET (Software Development Engineer in Test)',
  'Automation Test Engineer',
  'Performance Test Engineer',
  'Embedded Systems Engineer',
  'Firmware Engineer',
  'IoT Engineer',
  'Robotics Engineer',
  'Hardware Engineer',
  'VLSI / ASIC Design Engineer',
  'FPGA Engineer',
  'Game Developer',
  'Unity Developer',
  'Unreal Engine Developer',
  'Graphics / Shader Engineer',
  'AR / VR Developer',
  'Blockchain / Web3 Developer',
  'Smart Contract Developer',
  'Salesforce Developer',
  'SAP Consultant',
  'ERP Specialist',

  // Product, Design & Project Management
  'Product Manager',
  'Associate Product Manager',
  'Technical Product Manager',
  'AI Product Manager',
  'Growth Product Manager',
  'Product Owner',
  'Project Manager',
  'Technical Program Manager (TPM)',
  'Program Manager',
  'Scrum Master',
  'Agile Coach',
  'UI/UX Designer',
  'Product Designer',
  'UX Researcher',
  'Interaction Designer',
  'Visual / Graphic Designer',
  'Motion Designer',
  'Design Systems Engineer',
  'Technical Writer',

  // Business, Finance, Marketing, Sales & Operations
  'Business Analyst',
  'Management Consultant',
  'Strategy & Operations Manager',
  'Chief of Staff',
  'Operations Manager',
  'Supply Chain Analyst',
  'Financial Analyst',
  'Investment Banking Analyst',
  'Accountant / CPA',
  'Auditor',
  'Risk Analyst',
  'Marketing Manager',
  'Digital Marketing Specialist',
  'Growth Marketer',
  'SEO / SEM Specialist',
  'Content Strategist',
  'Copywriter',
  'Social Media Manager',
  'Brand Manager',
  'Sales Engineer / Solutions Consultant',
  'Account Executive',
  'Business Development Representative (BDR)',
  'Customer Success Manager',
  'Technical Support Engineer',
  'IT Support Specialist',
  'Human Resources (HR) Specialist',
  'Technical Recruiter',
  'Talent Acquisition Partner',
  'Legal Counsel / Paralegal',
  'Healthcare Data Analyst',
  'Instructional Designer',
]

export default function Setup() {
  const { role, setRole, minutes, setMinutes, user, setPendingAction } = useResume()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const ready = role.trim().length > 0
  const begin = () => {
    if (!ready) return
    if (!user) {
      const pending = {
        returnTo: '/session',
        message: 'Sign in with Email or LinkedIn to start your voice interview.',
      }
      setPendingAction(pending)
      nav('/login', { state: pending })
      return
    }
    nav('/session')
  }

  const suggestions = useMemo(() => {
    const q = role.trim().toLowerCase()
    if (!q) return []
    const starts = []
    const contains = []
    for (const r of ROLES) {
      const low = r.toLowerCase()
      if (low === q) continue
      if (low.startsWith(q)) starts.push(r)
      else if (low.includes(q)) contains.push(r)
    }
    return [...starts, ...contains].slice(0, 8)
  }, [role])

  const showList = open && suggestions.length > 0
  const planPreview = useMemo(() => getStructuredStages(role, minutes), [role, minutes])

  const pickRole = r => {
    setRole(r)
    setOpen(false)
    setActive(-1)
  }

  const onKeyDown = e => {
    if (e.key === 'ArrowDown' && showList) {
      e.preventDefault()
      setActive(i => (i + 1) % suggestions.length)
    } else if (e.key === 'ArrowUp' && showList) {
      e.preventDefault()
      setActive(i => (i <= 0 ? suggestions.length - 1 : i - 1))
    } else if (e.key === 'Escape') {
      setOpen(false)
      setActive(-1)
    } else if (e.key === 'Enter') {
      if (showList && active >= 0 && suggestions[active]) {
        e.preventDefault()
        pickRole(suggestions[active])
      } else {
        begin()
      }
    }
  }

  return (
    <section className="view on" id="setup">
      <div className="card glass">
        <h2>Set up your interview</h2>
        <p className="sub">We will tailor questions to your resume and this role.</p>
        <span className="lbl" id="durL">How long?</span>
        <div className="seg" role="radiogroup" aria-labelledby="durL">
          {DURS.map(m => (
            <button key={m} role="radio" aria-checked={minutes === m} onClick={() => setMinutes(m)}>
              {m} min
            </button>
          ))}
        </div>
        <label className="lbl" htmlFor="role">Role you are interviewing for</label>
        <div className="role-wrap">
          <input
            className="fld"
            id="role"
            value={role}
            placeholder="Start typing a role (e.g. Frontend, AI Engineer, Product...)"
            autoComplete="off"
            role="combobox"
            aria-expanded={showList}
            aria-autocomplete="list"
            aria-controls="role-suggestions"
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 120)}
            onChange={e => {
              setRole(e.target.value)
              setOpen(true)
              setActive(-1)
            }}
            onKeyDown={onKeyDown}
          />
          {showList && (
            <div className="suggest glass" id="role-suggestions" role="listbox">
              {suggestions.map((r, i) => (
                <button
                  key={r}
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  className={i === active ? 'on' : ''}
                  onMouseDown={e => {
                    e.preventDefault()
                    pickRole(r)
                  }}
                >
                  {r}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="plan-preview" aria-label="Structured interview rounds">
          <span className="plan-preview-head">{planPreview.trackLabel} flow</span>
          <div className="plan-chips">
            {planPreview.stages.map((s, i) => (
              <span className="plan-chip" key={`${s.id}-${i}`}>
                <b>{i + 1}.</b> {s.label}
              </span>
            ))}
          </div>
        </div>
        <button className="b p" style={{ marginTop: 18 }} disabled={!ready} onClick={begin}>
          Begin interview
        </button>
      </div>
    </section>
  )
}
