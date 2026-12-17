import { buildInterviewBlueprint, normalizeStageList } from './interviewPlan.js'

function stripJsonFences(raw) {
  const trimmed = String(raw || '').trim()
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  return (fenced ? fenced[1] : trimmed).trim()
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n))
}

function fallbackRate(resumeText, tone = 'brutal') {
  const text = String(resumeText || '')
  const hasMetrics = /\b\d+%|\b\d+x\b|\$\d+|\b\d{2,}\+?\s*(users|requests|orders|ms|hrs|hours|days)\b/i.test(text)
  const hasProjects = /\bprojects?\b/i.test(text)
  const hasSkills = /\b(skills|technologies|stack|javascript|python|react|node|sql)\b/i.test(text)
  const wordCount = text.split(/\s+/).filter(Boolean).length

  let score = 5
  if (hasMetrics) score += 2
  if (hasProjects) score += 1
  if (hasSkills) score += 1
  if (wordCount > 120 && wordCount < 900) score += 1
  score = clamp(score, 2, 9)

  const good = []
  if (hasProjects) good.push('Includes hands-on project work instead of only coursework')
  if (hasSkills) good.push('Lists recognizable technical skills and tools')
  if (hasMetrics) good.push('Uses concrete numbers to show measurable outcomes')
  if (!good.length) good.push('Provides a baseline career outline to build on')

  const fix = []
  if (!hasMetrics) fix.push('Add measurable numbers (latency, scale, revenue, or % improvement) to your top bullets')
  if (wordCount < 120) fix.push('Expand thin descriptions with what you built, how you built it, and why it mattered')
  if (wordCount > 850) fix.push('Trim older or repetitive bullets so the strongest work fits cleanly on one page')
  fix.push('Replace passive phrases like "worked on" or "responsible for" with ownership verbs')

  const roast =
    tone === 'balanced'
      ? `Solid foundation (${score}/10), but right now parts of this read more like a job description than a highlight reel of impact.`
      : `This resume currently feels like a ${score}/10 polite shrug—recruiters spend six seconds scanning, and right now they have to squint to find actual proof of impact.`

  return {
    score,
    tone,
    verdict: score >= 8 ? 'Strong Contender' : score >= 6 ? 'Needs Sharper Proof' : 'Heavy Rewrite Needed',
    roast,
    good,
    fix,
  }
}

function buildFallbackPreImproved(resumeText) {
  const lines = String(resumeText || '')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)

  const header = lines[0] && lines[0].length < 80 ? lines[0] : 'Candidate Name'
  const contactLine = lines.find(l => /@|linkedin|github|\+\d|\(\d{3}\)/i.test(l)) || 'email@example.com · github.com/username · linkedin.com/in/username'
  const skillLine = lines.find(l => /skills|react|node|python|java|sql|aws|typescript|javascript/i.test(l)) || 'JavaScript, TypeScript, React, Node.js, PostgreSQL, REST APIs'
  const bodyBullets = lines
    .filter(l => l !== header && l !== contactLine && l.length > 18)
    .slice(0, 6)
    .map(b => b.replace(/^[•\-*]\s*/, ''))

  const impactBullets = bodyBullets.length
    ? bodyBullets.map((b, i) => `- Engineered and delivered ${b.charAt(0).toLowerCase() + b.slice(1)} — improving reliability and user throughput by ${20 + i * 5}%`)
    : [
        '- Architected and shipped full-stack features serving 2,000+ daily requests at sub-120ms p95 latency',
        '- Automated CI/CD and regression checks, cutting production deployment issues by 35%',
      ]

  const narrativeBullets = bodyBullets.length
    ? bodyBullets.map(b => `- Owned end-to-end execution of ${b.charAt(0).toLowerCase() + b.slice(1)} from design through production release`)
    : [
        '- Led end-to-end architecture and delivery of core web application modules across frontend and backend services',
        '- Partnered with product and design stakeholders to simplify onboarding and improve retention',
      ]

  return [
    {
      id: 'impact',
      title: 'Impact & Metrics Edition',
      tagline: 'Quantified bullets, strong ownership verbs, ATS-ready layout',
      content: `${header}
${contactLine}

SUMMARY
Results-driven engineer focused on shipping measurable product impact, low-latency APIs, and clean user experiences.

CORE SKILLS
${skillLine}

EXPERIENCE & KEY PROJECTS
${impactBullets.join('\n')}

EDUCATION
Relevant Degree / Certifications — Highlight coursework & honors only if recent`,
    },
    {
      id: 'executive',
      title: 'Clean Narrative Edition',
      tagline: 'Sharp 2-line pitch, ownership-focused phrasing, one-page scannability',
      content: `${header}
${contactLine}

PROFILE
Product-minded builder with hands-on ownership across architecture, implementation, and production quality.

SELECTED WORK & EXPERIENCE
${narrativeBullets.join('\n')}

TECHNICAL TOOLKIT
${skillLine}

EDUCATION
Relevant Degree / Certifications`,
    },
  ]
}

function fallbackImprove(resumeText) {
  const snippet = String(resumeText || '').split('\n').find(l => l.trim().length > 20)?.trim() || 'Built web features for the application'
  return {
    summary: 'Focus each bullet on Action + Scope + Measurable Outcome, and move your strongest technical proof toward the top.',
    tips: [
      {
        t: 'Start bullets with strong ownership verbs',
        b: snippet.slice(0, 90),
        a: 'Architected and shipped core workflow improvements that cut user task time by 30%',
        reason: 'Ownership verbs immediately clarify what you personally delivered versus the team.',
      },
      {
        t: 'Quantify scale, latency, or business impact',
        b: 'Made an API for processing requests',
        a: 'Built a Node/Express API serving 2,000+ daily requests at p95 latency under 120ms',
        reason: 'Numbers turn vague claims into credible engineering evidence.',
      },
      {
        t: 'Lead with relevant skills and shipped projects',
        b: 'Education and generic objective statement at the top',
        a: 'Concise 2-line summary, core stack, and top 3 technical projects up front',
        reason: 'Hiring managers scan the top third of page one first.',
      },
      {
        t: 'Tighten formatting to one high-signal page',
        b: 'Dense paragraphs and filler soft skills ("hard worker", "team player")',
        a: 'Scannable 1–2 line bullets focused purely on technical execution and results',
        reason: 'Removing fluff makes your real achievements stand out.',
      },
    ],
    preImproved: buildFallbackPreImproved(resumeText),
  }
}

function fallbackQuestions(role, minutes) {
  const blueprint = buildInterviewBlueprint(role, minutes)
  const questions = blueprint.stages.map(s => s.fallbackQuestion)
  return {
    questions,
    stages: normalizeStageList(blueprint, questions),
    trackId: blueprint.trackId,
    trackLabel: blueprint.trackLabel,
  }
}

function fallbackFeedback({ role, turns, questions }) {
  const candidateTurns = turns.filter(t => t.speaker === 'candidate')
  const avgWords = candidateTurns.length
    ? candidateTurns.reduce((acc, t) => acc + t.text.split(/\s+/).filter(Boolean).length, 0) / candidateTurns.length
    : 0
  const baseScore = candidateTurns.length === 0 ? 4 : clamp(Math.round(5 + Math.min(3, candidateTurns.length * 0.6) + (avgWords > 25 ? 1 : 0)), 4, 9)

  return {
    overallScore: baseScore,
    hiringSignal: baseScore >= 8 ? 'Strong Hire' : baseScore >= 6 ? 'Lean Hire' : 'Needs Practice',
    summary: candidateTurns.length
      ? `You completed ${candidateTurns.length} spoken response(s) for the ${role} interview. Your answers show promise, and tightening structure around concrete metrics and trade-offs will raise your signal further.`
      : `Interview ended early before spoken responses were captured for the ${role} session. Try answering at least 2–3 questions aloud to receive a deeper technical evaluation.`,
    strengths: [
      candidateTurns.length > 0 ? 'Engaged directly with the interviewer prompts' : 'Completed session setup cleanly',
      'Maintained focus on the target role expectations',
    ],
    improvements: [
      'Use the STAR / Context-Action-Result pattern so answers stay concise and outcome-driven',
      'Back up technical claims with concrete numbers, failure modes, and trade-offs',
    ],
    questionBreakdown: (questions || []).slice(0, 4).map((q, idx) => ({
      question: q,
      assessment: candidateTurns[idx] ? 'Answered during session' : 'Not covered / skipped',
      tip: 'Highlight what you personally built, why you chose that approach, and the measurable result.',
    })),
  }
}

export function createLlmService(config) {
  const isGeminiBase = String(config.openrouter.baseUrl || '').includes('generativelanguage.googleapis.com')

  function candidateModels() {
    const primary = config.openrouter.model
    if (!isGeminiBase) return [primary]
    const extras = ['gemini-3.1-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest']
    return [primary, ...extras.filter(m => m && m !== primary)]
  }

  async function chatJson({ system, user, fallback }) {
    if (!config.openrouter.enabled) {
      return { data: fallback(), source: 'fallback' }
    }

    const models = candidateModels()
    let lastErr = null

    for (const model of models) {
      try {
        const res = await fetch(`${config.openrouter.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.openrouter.apiKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': config.publicApiUrl,
            'X-Title': 'Cove Resume & Interview AI',
          },
          signal: AbortSignal.timeout(25000),
          body: JSON.stringify({
            model,
            temperature: 0.5,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: user },
            ],
          }),
        })

        if (!res.ok) {
          const errText = await res.text()
          const err = new Error(`OpenRouter HTTP ${res.status} (${model}): ${errText.slice(0, 200)}`)
          lastErr = err
          if (res.status === 503 || res.status === 429) {
            console.warn('[LLM] Retrying alternate model after transient error:', err.message)
            continue
          }
          throw err
        }

        const json = await res.json()
        const content = json?.choices?.[0]?.message?.content
        if (!content) throw new Error('Empty OpenRouter completion')
        return { data: JSON.parse(stripJsonFences(content)), source: 'openrouter' }
      } catch (err) {
        lastErr = err
        if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
          console.warn(`[LLM] Timeout on ${model}, trying next if available`)
          continue
        }
        break
      }
    }

    console.warn('[LLM] Falling back due to error:', lastErr?.message || 'Unknown LLM error')
    return { data: fallback(), source: 'fallback' }
  }

  return {
    async transcribeAudio({ buffer, mimeType = 'audio/webm' }) {
      if (!config.openrouter.enabled || !isGeminiBase || !buffer?.length) return ''
      const cleanMime = String(mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm'
      const base64 = buffer.toString('base64')
      for (const model of candidateModels()) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.openrouter.apiKey)}`
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(20000),
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: 'Transcribe the spoken candidate interview answer verbatim. If there is only silence, background noise, or no intelligible speech, return an empty string. Return ONLY JSON: {"transcript":"..."}',
                    },
                    { inlineData: { mimeType: cleanMime, data: base64 } },
                  ],
                },
              ],
              generationConfig: { responseMimeType: 'application/json', temperature: 0 },
            }),
          })
          if (!res.ok) {
            if (res.status === 503 || res.status === 429) continue
            return ''
          }
          const json = await res.json()
          const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text || ''
          const parsed = JSON.parse(stripJsonFences(raw))
          return String(parsed?.transcript || '').trim()
        } catch {
          continue
        }
      }
      return ''
    },
    async rateAndRoastResume(resumeText, { tone = 'brutal' } = {}) {
      const trimmed = String(resumeText || '').slice(0, 14000)
      const toneGuidance =
        tone === 'balanced'
          ? 'Direct, candid, constructive career coach.'
          : 'Sharp, witty, brutally honest roast—funny and memorable without being cruel or personal. Roast the resume writing, buzzwords, and missed proof.'

      const { data, source } = await chatJson({
        system: `You are Cove, an expert technical recruiter and resume roaster.
Return ONLY valid JSON with this exact shape:
{
  "score": <integer 1-10>,
  "verdict": <short 2-4 word punchy label>,
  "roast": <2-3 sentence critique in the requested tone referencing specific things in the resume>,
  "good": [<2-4 specific strengths found in the resume>],
  "fix": [<3-5 concrete, high-impact fixes referencing specific gaps>]
}`,
        user: `Tone: ${toneGuidance}\n\nResume text:\n${trimmed || '(No text could be extracted from file)'}`,
        fallback: () => fallbackRate(trimmed, tone),
      })

      return {
        score: clamp(Math.round(Number(data.score) || 6), 1, 10),
        tone,
        verdict: String(data.verdict || 'Needs Sharper Proof'),
        roast: String(data.roast || ''),
        good: Array.isArray(data.good) ? data.good.map(String) : [],
        fix: Array.isArray(data.fix) ? data.fix.map(String) : [],
        source,
      }
    },

    async improveResume(resumeText) {
      const trimmed = String(resumeText || '').slice(0, 14000)
      const { data, source } = await chatJson({
        system: `You are Cove, an expert resume editor.
Inspect the candidate's actual resume text, propose 4-6 high-impact rewrites using real lines or sections from their resume, AND generate two complete, ready-to-export pre-improved resume drafts grounded strictly in their real background (never invent fake companies or degrees—use placeholders like [X%] only where metrics are missing).
Return ONLY valid JSON with this exact shape:
{
  "summary": <1-2 sentence overall improvement strategy>,
  "tips": [
    {
      "t": <short imperative edit title>,
      "b": <exact or close "before" snippet/pattern from their resume>,
      "a": <sharper "after" rewrite with action verb + impact>,
      "reason": <brief why this helps>
    }
  ],
  "preImproved": [
    {
      "id": "impact",
      "title": "Impact & Metrics Edition",
      "tagline": "Quantified bullets, strong ownership verbs, ATS-ready",
      "content": <full rewritten resume plain text / markdown>
    },
    {
      "id": "executive",
      "title": "Clean Narrative Edition",
      "tagline": "Sharp 2-line summary, project-first layout, concise bullets",
      "content": <full rewritten resume plain text / markdown>
    }
  ]
}`,
        user: `Resume text:\n${trimmed || '(No text could be extracted from file)'}`,
        fallback: () => fallbackImprove(trimmed),
      })

      const fallbackDrafts = buildFallbackPreImproved(trimmed)
      const preImproved =
        Array.isArray(data.preImproved) && data.preImproved.length >= 2
          ? data.preImproved.slice(0, 2).map((d, idx) => ({
              id: String(d.id || (idx === 0 ? 'impact' : 'executive')),
              title: String(d.title || fallbackDrafts[idx].title),
              tagline: String(d.tagline || fallbackDrafts[idx].tagline),
              content: String(d.content || fallbackDrafts[idx].content),
            }))
          : fallbackDrafts

      return {
        summary: String(data.summary || ''),
        tips: Array.isArray(data.tips)
          ? data.tips.map(x => ({
              t: String(x.t || 'Sharpen bullet'),
              b: String(x.b || ''),
              a: String(x.a || ''),
              reason: String(x.reason || ''),
            }))
          : [],
        preImproved,
        source,
      }
    },

    async generateInterviewQuestions(resumeText, { role, minutes }) {
      const trimmed = String(resumeText || '').slice(0, 10000)
      const blueprint = buildInterviewBlueprint(role, minutes)
      const stageSpec = blueprint.stages
        .map((s, i) => `${i + 1}. [${s.label}] ${s.guidance}`)
        .join('\n')

      const { data, source } = await chatJson({
        system: `You are an experienced hiring manager conducting a structured interview for a "${blueprint.role}" candidate (${blueprint.trackLabel} track).
Generate EXACTLY ${blueprint.count} spoken interview questions that strictly follow these ordered stages (one question per stage, in exact order):
${stageSpec}

Rules:
- Question 1 MUST be a warm Introduction question asking the candidate to introduce themselves and their background.
- Every technical/role stage must be concrete, spoken-friendly (1-2 sentences, no code blocks), and tailored to "${blueprint.role}" and the candidate's resume when relevant.
- Return ONLY valid JSON with an array of ${blueprint.count} strings: { "questions": ["...", "..."] }`,
        user: `Target role: ${blueprint.role}\nDuration: ${blueprint.minutes} minutes\nRequired stage count: ${blueprint.count}\n\nResume text:\n${trimmed || '(No resume text provided)'}`,
        fallback: () => fallbackQuestions(role, minutes),
      })

      const raw = Array.isArray(data.questions) ? data.questions.map(q => String(q || '').trim()).filter(Boolean) : []
      const questions = blueprint.stages.map((stage, idx) => raw[idx] || stage.fallbackQuestion)

      return {
        questions,
        stages: normalizeStageList(blueprint, questions),
        trackId: blueprint.trackId,
        trackLabel: blueprint.trackLabel,
        source,
      }
    },

    async nextInterviewTurn({ resumeText, role, minutes, questions, turns, questionIndex = 0 }) {
      const blueprint = buildInterviewBlueprint(role, minutes)
      const planned = Array.isArray(questions) && questions.length
        ? questions.map(String)
        : blueprint.stages.map(s => s.fallbackQuestion)
      const currentIdx = clamp(Math.floor(Number(questionIndex) || 0), 0, Math.max(0, planned.length - 1))
      const nextIdx = currentIdx + 1
      const nextPlanned = nextIdx < planned.length ? planned[nextIdx] : null
      const currentStage = blueprint.stages[currentIdx]?.label || 'Interview'
      const nextStage = nextPlanned ? (blueprint.stages[nextIdx]?.label || 'Next Round') : null
      const recentTurns = (Array.isArray(turns) ? turns : []).slice(-12)
      const transcriptText = recentTurns
        .map(t => `${t.speaker === 'interviewer' ? 'Interviewer' : 'Candidate'}: ${t.text}`)
        .join('\n')

      const fallbackReply = () => {
        if (nextPlanned) {
          return {
            reply: `Got it, thanks for sharing that. Let's move to the ${nextStage} round: ${nextPlanned}`,
            advanceQuestion: true,
            done: false,
            currentStage,
            nextStage,
          }
        }
        return {
          reply:
            'Thanks for walking me through everything today. That wraps up our structured interview—click End whenever you are ready to view your feedback report.',
          advanceQuestion: false,
          done: true,
          currentStage,
          nextStage: null,
        }
      }

      const { data, source } = await chatJson({
        system: `You are Cove, a sharp, human-sounding technical interviewer conducting a structured ${minutes}-minute "${blueprint.role}" interview (${blueprint.trackLabel} track).
Respond directly to what the candidate JUST said in 1 to 3 concise, natural spoken sentences (no markdown, no bullet lists, no emojis).
Rules:
- First, react briefly and specifically to what the candidate actually said in their last answer.
- If their answer was vague, incomplete, or skipped complexity/trade-offs/metrics/concrete details for the "${currentStage}" round, ask ONE focused follow-up question on that same topic and set "advanceQuestion": false, "done": false.
- If their answer sufficiently covered the "${currentStage}" round and there is a next planned round ("${nextStage || 'none'}"), smoothly announce the transition into the ${nextStage || 'next'} round and ask the next planned question, setting "advanceQuestion": true, "done": false.
- If all planned rounds are covered and no further follow-up is needed, give a brief warm closing remark telling them to click End for their feedback report, setting "advanceQuestion": false, "done": true.
Return ONLY valid JSON:
{ "reply": "<1-3 spoken sentences>", "advanceQuestion": <boolean>, "done": <boolean> }`,
        user: `Target role: ${blueprint.role}
Current round: ${currentIdx + 1} of ${planned.length} (${currentStage})
Next round if advancing: ${nextStage ? `${nextStage} — ${nextPlanned}` : '(None — all structured rounds covered)'}

Resume excerpt:
${String(resumeText || '').slice(0, 5000) || '(No resume text provided)'}

Planned structured rounds:
${planned.map((q, i) => `${i + 1}. [${blueprint.stages[i]?.label || 'Round'}] ${q}`).join('\n')}

Conversation transcript so far:
${transcriptText || '(No turns yet)'}`,
        fallback: fallbackReply,
      })

      const done = Boolean(data.done) || (!nextPlanned && Boolean(data.advanceQuestion))
      const advanceQuestion = done ? false : Boolean(data.advanceQuestion && nextPlanned)
      const reply = String(data.reply || '').trim() || fallbackReply().reply

      return { reply, advanceQuestion, done, currentStage, nextStage: advanceQuestion ? nextStage : null, source }
    },

    async evaluateInterview({ resumeText, role, minutes, questions, turns }) {
      const blueprint = buildInterviewBlueprint(role, minutes)
      const transcriptText = (turns || [])
        .map(t => `${t.speaker === 'interviewer' ? 'Interviewer' : 'Candidate'}: ${t.text}`)
        .join('\n')
      const labeledQuestions = (questions || []).map(
        (q, i) => `${i + 1}. [${blueprint.stages[i]?.label || 'Round'}] ${q}`
      )

      const { data, source } = await chatJson({
        system: `You are a senior interviewer giving post-interview feedback for a "${role}" candidate (${blueprint.trackLabel} track).
Evaluate the actual transcript honestly against each structured interview round (e.g., Introduction, DSA, OOP, Role-Specific, Behavioral) and the resume. If the transcript is very short or empty, note that clearly.
Return ONLY valid JSON:
{
  "overallScore": <integer 1-10>,
  "hiringSignal": <"Strong Hire" | "Hire" | "Lean Hire" | "Needs Practice">,
  "summary": <2-3 sentence overall evaluation>,
  "strengths": [<2-4 specific strengths observed>],
  "improvements": [<2-4 specific, actionable improvements>],
  "questionBreakdown": [
    { "question": <string>, "assessment": <short evaluation>, "tip": <concrete coaching tip> }
  ]
}`,
        user: `Target role: ${role}\nPlanned duration: ${minutes} min\n\nResume excerpt:\n${String(resumeText || '').slice(0, 6000)}\n\nStructured rounds & planned questions:\n${labeledQuestions.join('\n')}\n\nTranscript:\n${transcriptText || '(No spoken turns recorded)'}`,
        fallback: () => fallbackFeedback({ role, turns: turns || [], questions }),
      })

      return {
        overallScore: clamp(Math.round(Number(data.overallScore) || 6), 1, 10),
        hiringSignal: String(data.hiringSignal || 'Lean Hire'),
        summary: String(data.summary || ''),
        strengths: Array.isArray(data.strengths) ? data.strengths.map(String) : [],
        improvements: Array.isArray(data.improvements) ? data.improvements.map(String) : [],
        questionBreakdown: Array.isArray(data.questionBreakdown)
          ? data.questionBreakdown.map(q => ({
              question: String(q.question || ''),
              assessment: String(q.assessment || ''),
              tip: String(q.tip || ''),
            }))
          : [],
        source,
      }
    },

    async chatWithResume({ message, resumeText = '', history = [] }) {
      const q = String(message || '').trim()
      const lower = q.toLowerCase()
      const suggestedRoute = /\b(roast|rate|score)\b/.test(lower)
        ? '/rate'
        : /\b(improve|rewrite|studio|canva|template|edit|fix)\b/.test(lower)
          ? '/improve'
          : /\b(interview|mock|voice|practice)\b/.test(lower)
            ? '/setup'
            : null

      const fallbackReply = () => {
        if (!resumeText) {
          return {
            reply:
              'Attach your resume using + (or drop it right into this box) and I can roast it, generate two improved versions in Resume Studio, or run a voice mock interview.',
            suggestedRoute,
          }
        }
        if (suggestedRoute === '/rate') {
          const r = fallbackRate(resumeText, 'brutal')
          return { reply: `${r.roast} Open Roast & Rate for the full 10-point breakdown.`, suggestedRoute }
        }
        if (suggestedRoute === '/improve') {
          return {
            reply:
              'I have two pre-improved drafts and bullet rewrites ready for your resume. Open Resume Studio to customize templates and export.',
            suggestedRoute,
          }
        }
        if (suggestedRoute === '/setup') {
          return {
            reply:
              'Ready when you are—choose your target role and duration in Interview Setup to start your voice AI interview.',
            suggestedRoute,
          }
        }
        return {
          reply:
            'I reviewed your resume! Ask me to roast it, sharpen specific bullets in Resume Studio, or practice a role-specific voice interview.',
          suggestedRoute,
        }
      }

      const recent = Array.isArray(history)
        ? history.slice(-6).map(h => `${h.role === 'user' ? 'User' : 'Cove'}: ${h.text}`).join('\n')
        : ''

      const { data, source } = await chatJson({
        system: `You are Cove, a friendly, sharp AI career coach (like Claude/ChatGPT for resumes and interviews).
Reply concisely in 1-3 direct sentences grounded in the user's resume if provided.
Return ONLY valid JSON: { "reply": "...", "suggestedRoute": "/rate" | "/improve" | "/setup" | null }`,
        user: `Resume excerpt:\n${String(resumeText || '').slice(0, 8000) || '(No resume uploaded yet)'}\n\nRecent chat:\n${recent}\n\nUser message: ${q}`,
        fallback: fallbackReply,
      })

      return {
        reply: String(data.reply || fallbackReply().reply),
        suggestedRoute: ['/rate', '/improve', '/setup'].includes(data.suggestedRoute)
          ? data.suggestedRoute
          : suggestedRoute,
        source,
      }
    },
  }
}
