export const DEMO = {
  rate: {
    score: 7,
    verdict: 'Needs Sharper Proof',
    roast: 'Solid tech stack, but right now half your bullets read like a polite job description instead of proof that you shipped anything.',
    good: ['Clear project descriptions', 'Relevant tech stack listed'],
    fix: ['Add numbers to show impact', 'Shorten the summary to two lines', 'Put projects above education'],
  },
  improve: {
    summary: 'Lead with your strongest shipped projects and rewrite passive bullets around measurable outcomes.',
    tips: [
      { t: 'Start bullets with strong verbs', b: 'Worked on the login page', a: 'Built a React login flow that cut sign-in time by 30%' },
      { t: 'Add one number per project', b: 'Made an API for orders', a: 'Designed an Express API handling 2,000 orders a day' },
      { t: 'Lead with skills and projects', b: 'Education listed first', a: 'Skills and projects first, education last' },
      { t: 'Keep it to one page', b: 'Two pages with older roles', a: 'One page with the most relevant three roles' },
    ],
    preImproved: [
      {
        id: 'impact',
        title: 'Impact & Metrics Edition',
        tagline: 'Quantified bullets, strong ownership verbs, ATS-ready',
        content: `Candidate Name
email@example.com · github.com/username · linkedin.com/in/username

SUMMARY
Full-stack engineer focused on shipping measurable product impact, low-latency APIs, and responsive user interfaces.

CORE SKILLS
JavaScript, TypeScript, React, Node.js, Express, PostgreSQL, REST APIs

EXPERIENCE & KEY PROJECTS
- Built a React login flow that cut sign-in time by 30% and reduced auth drop-off
- Designed an Express API handling 2,000 orders a day at sub-120ms p95 latency
- Added automated integration checks that cut regression bugs by 35%

EDUCATION
B.Tech / B.S. in Computer Science`,
      },
      {
        id: 'executive',
        title: 'Clean Narrative Edition',
        tagline: 'Sharp 2-line pitch, project-first layout, one-page scannability',
        content: `Candidate Name
email@example.com · github.com/username · linkedin.com/in/username

PROFILE
Product-minded developer with end-to-end ownership across frontend architecture, backend APIs, and production reliability.

SELECTED WORK & EXPERIENCE
- Owned design and delivery of the customer onboarding & authentication experience in React
- Architected order-processing backend services in Node.js and PostgreSQL with clear observability
- Collaborated with design and product teams to ship weekly iterations with zero downtime

TECHNICAL TOOLKIT
React, Node.js, TypeScript, PostgreSQL, Docker, Git

EDUCATION
B.Tech / B.S. in Computer Science`,
      },
    ],
  },
  questions: [
    'Tell me about yourself and why you want to be a {r}.',
    'Walk me through your strongest project and what you owned.',
    'What part of the {r} role do you feel least ready for, and how are you closing that gap?',
    'Describe a hard bug and how you found it.',
    'Tell me about a disagreement with a teammate.',
    'How do you prioritise when everything is urgent?',
    'Where do you want to be in two years?',
    'What would you ask us about this {r} role?',
  ],
  feedback: {
    overallScore: 7,
    hiringSignal: 'Lean Hire',
    summary: 'Good foundational communication and relevant experience. Quantifying your technical trade-offs and impact will make your answers stand out.',
    strengths: ['Clear explanation of project ownership', 'Calm pacing when describing technical work'],
    improvements: ['Back up claims with concrete metrics and scale', 'Mention edge cases and failure modes proactively'],
    questionBreakdown: [],
  },
}

export async function uploadResumeToObjectStore(file) {
  const presignRes = await fetch('/api/resumes/presign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filename: file.name,
      contentType: file.type || 'application/octet-stream',
      size: file.size,
    }),
  })
  if (!presignRes.ok) throw new Error(`Presign failed (${presignRes.status})`)
  const presigned = await presignRes.json()

  const putRes = await fetch(presigned.uploadUrl, {
    method: 'PUT',
    headers: presigned.headers || { 'Content-Type': file.type || 'application/octet-stream' },
    body: file,
  })
  if (!putRes.ok) throw new Error(`Object store upload failed (${putRes.status})`)

  const completeRes = await fetch('/api/resumes/complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      resumeId: presigned.resumeId,
      key: presigned.key,
      filename: file.name,
      contentType: file.type || 'application/octet-stream',
      size: file.size,
      publicUrl: presigned.publicUrl,
    }),
  })
  if (!completeRes.ok) throw new Error(`Resume registration failed (${completeRes.status})`)
  return completeRes.json()
}

function authHeaders() {
  const tok = localStorage.getItem('cove_auth_token')
  return tok ? { Authorization: `Bearer ${tok}` } : {}
}

export async function postJson(path, body) {
  const r = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(body),
  })
  if (!r.ok) throw new Error(String(r.status))
  return r.json()
}

// Calls backend with resumeId (JSON) or multipart file fallback; returns demo data if backend is unavailable
export async function callApi(path, demo, fileOrResumeId, extra = {}) {
  try {
    if (typeof fileOrResumeId === 'string' && fileOrResumeId) {
      const data = await postJson(path, { resumeId: fileOrResumeId, ...extra })
      return { data, demo: false }
    }
    const fd = new FormData()
    if (fileOrResumeId) fd.append('resume', fileOrResumeId)
    Object.entries(extra).forEach(([k, v]) => fd.append(k, String(v)))
    const r = await fetch(path, { method: 'POST', headers: authHeaders(), body: fd })
    if (!r.ok) throw new Error(String(r.status))
    return { data: await r.json(), demo: false }
  } catch {
    return { data: demo, demo: true }
  }
}

export const fmt = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')

export function safeReturnTo(value) {
  const raw = String(value || '').trim()
  return raw.startsWith('/') && !raw.startsWith('//') && !raw.includes('\\') ? raw : '/'
}
