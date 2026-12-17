import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import express from 'express'
import cors from 'cors'
import multer from 'multer'
import { extractResumeText } from './services/resumeParser.js'

const ALLOWED_EXT = new Set(['pdf', 'doc', 'docx'])

function hasAllowedExtension(filename = '') {
  const ext = String(filename).split('.').pop()?.toLowerCase()
  return Boolean(ext && ALLOWED_EXT.has(ext))
}

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(String(password), salt, 64).toString('hex')
  return `${salt}:${derived}`
}

function verifyPassword(password, stored) {
  const [salt, expectedHex] = String(stored || '').split(':')
  if (!salt || !expectedHex) return false
  const derived = scryptSync(String(password), salt, 64)
  const expected = Buffer.from(expectedHex, 'hex')
  return derived.length === expected.length && timingSafeEqual(derived, expected)
}

function parseCookies(header = '') {
  const out = {}
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    const k = part.slice(0, idx).trim()
    const v = part.slice(idx + 1).trim()
    if (k) out[k] = decodeURIComponent(v)
  }
  return out
}

function readAuthToken(req) {
  const auth = req.headers.authorization || ''
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim()
  return parseCookies(req.headers.cookie).cove_session || ''
}

function sanitizeUser(u) {
  if (!u) return null
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    provider: u.provider,
    linkedinUrl: u.linkedinUrl ?? u.linkedin_url ?? null,
    linkedinHeadline: u.linkedinHeadline ?? u.linkedin_headline ?? null,
    linkedinSummary: u.linkedinSummary ?? u.linkedin_summary ?? null,
    useProfileForInterview: u.useProfileForInterview ?? Boolean(u.use_profile_for_interview ?? 1),
    plan: u.plan || 'free',
    avatarUrl: u.avatarUrl ?? u.avatar_url ?? null,
  }
}

function appendUserProfileContext(resumeText, req, db) {
  const token = readAuthToken(req)
  const session = db.getAuthSession(token)
  const user = session?.user
  if (!user || !user.useProfileForInterview) return resumeText
  const parts = []
  if (user.name) parts.push(`Candidate name: ${user.name}`)
  if (user.linkedinHeadline) parts.push(`LinkedIn headline: ${user.linkedinHeadline}`)
  if (user.linkedinSummary) parts.push(`LinkedIn profile & experience: ${user.linkedinSummary}`)
  if (user.linkedinUrl) parts.push(`LinkedIn URL: ${user.linkedinUrl}`)
  if (!parts.length) return resumeText
  return `${resumeText}\n\n[User Profile Info for Interview Personalization]\n${parts.join('\n')}`
}

export function createApp({ config, db, storage, llm, livekit }) {
  const app = express()
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
  })

  app.use(cors())
  app.use(express.json({ limit: '2mb' }))

  async function resolveResumeContext(req) {
    // 1. Existing resume registered via presigned Object Store upload
    const resumeId = req.body?.resumeId || req.query?.resumeId
    if (resumeId) {
      const existing = db.getResume(String(resumeId))
      if (existing) {
        return {
          resumeId: existing.id,
          resumeText: existing.extracted_text,
          interviewText: appendUserProfileContext(existing.extracted_text, req, db),
          filename: existing.filename,
        }
      }
    }

    // 2. Direct multipart upload fallback (compatible with original cove-react README contract)
    if (req.file) {
      const id = randomUUID()
      const key = storage.makeKey(id, req.file.originalname)
      const [storageUrl, extractedText] = await Promise.all([
        storage.saveDirect(key, req.file.buffer),
        extractResumeText(req.file.buffer, req.file.originalname, req.file.mimetype),
      ])
      db.saveResume({
        id,
        filename: req.file.originalname,
        contentType: req.file.mimetype || 'application/octet-stream',
        size: req.file.size,
        storageKey: key,
        storageUrl,
        extractedText,
      })
      return {
        resumeId: id,
        resumeText: extractedText,
        interviewText: appendUserProfileContext(extractedText, req, db),
        filename: req.file.originalname,
      }
    }

    // 3. Raw text passed directly in JSON body
    if (typeof req.body?.resumeText === 'string' && req.body.resumeText.trim()) {
      return {
        resumeId: null,
        resumeText: req.body.resumeText,
        interviewText: appendUserProfileContext(req.body.resumeText, req, db),
        filename: req.body.filename || 'resume.txt',
      }
    }

    return null
  }

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      storageMode: storage.mode,
      integrations: {
        openrouter: config.openrouter.enabled,
        livekit: config.livekit.enabled,
        deepgram: config.deepgram.enabled,
        elevenlabs: config.elevenlabs.enabled,
        voiceAgentReady: config.livekit.voiceAgentReady,
        doSpaces: config.spaces.enabled,
      },
    })
  })

  // Local signed Object Store endpoints (dev fallback for DO Spaces presigned PUT/GET)
  app.put('/api/storage/upload/:key(*)', express.raw({ type: () => true, limit: '6mb' }), async (req, res, next) => {
    try {
      const key = decodeURIComponent(req.params.key)
      const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)
      const result = await storage.saveLocalSigned({
        key,
        exp: req.query.exp,
        sig: req.query.sig,
        buffer,
      })
      res.status(200).json({ ok: true, ...result })
    } catch (err) {
      next(err)
    }
  })

  app.get('/api/storage/file/:key(*)', async (req, res, next) => {
    try {
      const key = decodeURIComponent(req.params.key)
      const buf = await storage.readLocalSigned({
        key,
        exp: req.query.exp,
        sig: req.query.sig,
      })
      res.send(buf)
    } catch (err) {
      next(err)
    }
  })

  // Step 1 of Frontend <-> Object Store flow: mint presigned PUT URL
  app.post('/api/resumes/presign', async (req, res, next) => {
    try {
      const { filename, contentType = 'application/octet-stream', size = 0 } = req.body || {}
      if (!filename || !hasAllowedExtension(filename)) {
        return res.status(400).json({ error: 'Only PDF, DOC and DOCX files are supported.' })
      }
      if (Number(size) > 5 * 1024 * 1024) {
        return res.status(400).json({ error: 'File size exceeds 5 MB limit.' })
      }
      const resumeId = randomUUID()
      const key = storage.makeKey(resumeId, filename)
      const signed = await storage.createPresignedUpload({ key, contentType })
      res.json({ resumeId, ...signed })
    } catch (err) {
      next(err)
    }
  })

  // Step 2: Frontend notifies backend after PUT to Object Store; backend parses & persists text
  app.post('/api/resumes/complete', async (req, res, next) => {
    try {
      const { resumeId, key, filename, contentType = 'application/octet-stream', size = 0, publicUrl = null } =
        req.body || {}
      if (!resumeId || !key || !filename) {
        return res.status(400).json({ error: 'resumeId, key, and filename are required.' })
      }
      const buffer = await storage.getObjectBuffer(key)
      const extractedText = await extractResumeText(buffer, filename, contentType)
      const row = db.saveResume({
        id: resumeId,
        filename,
        contentType,
        size: Number(size) || buffer.length,
        storageKey: key,
        storageUrl: publicUrl,
        extractedText,
      })
      db.logHistory(`Uploaded ${filename}`, resumeId)
      res.json({
        resumeId: row.id,
        filename: row.filename,
        extractedChars: extractedText.length,
        storageMode: storage.mode,
        saved: Boolean(row.saved),
      })
    } catch (err) {
      next(err)
    }
  })

  app.patch('/api/resumes/:id/save', (req, res) => {
    const saved = Boolean(req.body?.saved)
    const row = db.setResumeSaved(req.params.id, saved)
    if (!row) return res.status(404).json({ error: 'Resume not found.' })
    db.logHistory(`${saved ? 'Bookmarked' : 'Unbookmarked'} ${row.filename}`, row.id)
    res.json({ resumeId: row.id, saved: Boolean(row.saved) })
  })

  // Rate + Roast resume
  app.post('/api/resume/rate', upload.single('resume'), async (req, res, next) => {
    try {
      const ctx = await resolveResumeContext(req)
      if (!ctx) return res.status(400).json({ error: 'Resume file or resumeId is required.' })

      const tone = req.body?.tone === 'balanced' ? 'balanced' : 'brutal'
      const result = await llm.rateAndRoastResume(ctx.resumeText, { tone })

      if (ctx.resumeId) {
        db.saveAnalysis({
          id: randomUUID(),
          resumeId: ctx.resumeId,
          kind: 'rate',
          tone,
          payload: result,
        })
        db.logHistory(`Roasted & rated resume: ${result.score}/10`, ctx.resumeId)
      }

      res.json({ ...result, resumeId: ctx.resumeId })
    } catch (err) {
      next(err)
    }
  })

  // Improve resume (+ 2 pre-improved drafts + saved user draft if present)
  app.post('/api/resume/improve', upload.single('resume'), async (req, res, next) => {
    try {
      const ctx = await resolveResumeContext(req)
      if (!ctx) return res.status(400).json({ error: 'Resume file or resumeId is required.' })

      const result = await llm.improveResume(ctx.resumeText)
      let savedDraft = null
      if (ctx.resumeId) {
        db.saveAnalysis({
          id: randomUUID(),
          resumeId: ctx.resumeId,
          kind: 'improve',
          tone: 'default',
          payload: result,
        })
        savedDraft = db.getDraft(ctx.resumeId)
        db.logHistory('Generated resume improvements', ctx.resumeId)
      }

      res.json({ ...result, savedDraft, resumeId: ctx.resumeId })
    } catch (err) {
      next(err)
    }
  })

  app.put('/api/resumes/:id/draft', (req, res) => {
    const row = db.getResume(req.params.id)
    if (!row) return res.status(404).json({ error: 'Resume not found.' })
    const content = String(req.body?.content || '')
    const activeId = String(req.body?.activeId || 'impact')
    const draft = db.saveDraft(row.id, { activeId, content })
    res.json({ ok: true, draft })
  })

  // Compatibility questions endpoint
  app.post('/api/interview/questions', upload.single('resume'), async (req, res, next) => {
    try {
      const ctx = await resolveResumeContext(req)
      if (!ctx) return res.status(400).json({ error: 'Resume file or resumeId is required.' })
      const role = String(req.body?.role || 'Software Engineer').trim()
      const minutes = Number(req.body?.minutes || 20)
      const result = await llm.generateInterviewQuestions(ctx.interviewText || ctx.resumeText, { role, minutes })
      res.json({ ...result, resumeId: ctx.resumeId })
    } catch (err) {
      next(err)
    }
  })

  // Start LiveKit voice interview session
  app.post('/api/interview/start', upload.single('resume'), async (req, res, next) => {
    try {
      const ctx = await resolveResumeContext(req)
      if (!ctx) return res.status(400).json({ error: 'Resume file or resumeId is required.' })

      const role = String(req.body?.role || 'Software Engineer').trim()
      const minutes = Math.max(5, Math.min(60, Number(req.body?.minutes || 20)))
      const contextText = ctx.interviewText || ctx.resumeText
      const { questions } = await llm.generateInterviewQuestions(contextText, { role, minutes })

      const interviewId = randomUUID()
      const roomName = `cove-${interviewId.slice(0, 8)}`
      db.createInterview({
        id: interviewId,
        resumeId: ctx.resumeId,
        role,
        minutes,
        roomName,
        questions,
      })
      db.logHistory(`Started ${minutes} min interview for ${role}`, ctx.resumeId)

      const lk = await livekit.createInterviewSession({
        interviewId,
        roomName,
        participantIdentity: `candidate-${interviewId.slice(0, 8)}`,
        role,
        minutes,
        resumeText: contextText,
        questions,
      })

      res.json({
        interviewId,
        resumeId: ctx.resumeId,
        role,
        minutes,
        questions,
        ...lk,
      })
    } catch (err) {
      next(err)
    }
  })

  // Record a transcript turn (from LiveKit agent or browser fallback)
  app.post('/api/interview/:id/transcript', (req, res) => {
    const interview = db.getInterview(req.params.id)
    if (!interview) return res.status(404).json({ error: 'Interview not found.' })

    const turns = Array.isArray(req.body?.turns)
      ? req.body.turns
      : req.body?.text
        ? [{ speaker: req.body.speaker || 'candidate', text: req.body.text }]
        : []

    for (const turn of turns) {
      const speaker = turn.speaker === 'interviewer' ? 'interviewer' : 'candidate'
      db.addTurn(interview.id, speaker, String(turn.text || ''))
    }
    res.json({ ok: true, count: db.getTurns(interview.id).length })
  })

  // Generate contextual interviewer response (follow-up or transition) after a candidate answer
  app.post('/api/interview/:id/respond', async (req, res, next) => {
    try {
      const interview = db.getInterview(req.params.id)
      if (!interview) return res.status(404).json({ error: 'Interview not found.' })

      const answer = String(req.body?.answer || '').trim()
      const existingTurns = db.getTurns(interview.id)

      if (existingTurns.length === 0 && Array.isArray(req.body?.turns)) {
        for (const t of req.body.turns) {
          const text = String(t?.text || '').trim()
          if (!text) continue
          db.addTurn(interview.id, t.speaker === 'interviewer' ? 'interviewer' : 'candidate', text)
        }
      }

      if (answer) {
        const latest = db.getTurns(interview.id).at(-1)
        if (!latest || latest.speaker !== 'candidate' || latest.text !== answer) {
          db.addTurn(interview.id, 'candidate', answer)
        }
      }

      const turns = db.getTurns(interview.id)
      const resume = interview.resume_id ? db.getResume(interview.resume_id) : null
      const resumeText = appendUserProfileContext(resume?.extracted_text || '', req, db)

      const result = await llm.nextInterviewTurn({
        resumeText,
        role: interview.role,
        minutes: interview.minutes,
        questions: interview.questions,
        turns,
        questionIndex: Number(req.body?.questionIndex || 0),
      })

      db.addTurn(interview.id, 'interviewer', result.reply)
      res.json(result)
    } catch (err) {
      next(err)
    }
  })

  // Fallback audio answer upload -> Deepgram REST transcription when Web Speech API is unavailable
  app.post('/api/interview/:id/audio', upload.single('audio'), async (req, res, next) => {
    try {
      const interview = db.getInterview(req.params.id)
      if (!interview) return res.status(404).json({ error: 'Interview not found.' })
      if (!req.file || !req.file.buffer?.length) return res.json({ transcript: '' })

      let transcript = ''
      if (config.deepgram.enabled) {
        const dgRes = await fetch('https://api.deepgram.com/v1/listen?model=nova-3&smart_format=true&punctuate=true', {
          method: 'POST',
          headers: {
            Authorization: `Token ${config.deepgram.apiKey}`,
            'Content-Type': req.file.mimetype || 'audio/webm',
          },
          body: req.file.buffer,
        })
        if (dgRes.ok) {
          const dgJson = await dgRes.json()
          transcript = dgJson?.results?.channels?.[0]?.alternatives?.[0]?.transcript?.trim() || ''
        }
      } else if (config.openrouter.enabled) {
        transcript = await llm.transcribeAudio({
          buffer: req.file.buffer,
          mimeType: req.file.mimetype || 'audio/webm',
        })
      }

      if (transcript) {
        db.addTurn(interview.id, 'candidate', transcript)
      }
      res.json({ transcript, count: db.getTurns(interview.id).length })
    } catch (err) {
      next(err)
    }
  })

  // Finish interview and generate structured feedback
  app.post('/api/interview/:id/finish', async (req, res, next) => {
    try {
      const interview = db.getInterview(req.params.id)
      if (!interview) return res.status(404).json({ error: 'Interview not found.' })

      if (Array.isArray(req.body?.turns)) {
        const existingTurns = db.getTurns(interview.id)
        if (existingTurns.length === 0) {
          for (const t of req.body.turns) {
            db.addTurn(interview.id, t.speaker === 'interviewer' ? 'interviewer' : 'candidate', String(t.text || ''))
          }
        }
      }

      if (interview.status === 'completed' && interview.feedback) {
        return res.json({
          interviewId: interview.id,
          role: interview.role,
          minutes: interview.minutes,
          feedback: interview.feedback,
          turns: db.getTurns(interview.id),
        })
      }

      const resume = interview.resume_id ? db.getResume(interview.resume_id) : null
      const turns = db.getTurns(interview.id)
      const feedback = await llm.evaluateInterview({
        resumeText: resume?.extracted_text || '',
        role: interview.role,
        minutes: interview.minutes,
        questions: interview.questions,
        turns,
      })

      db.completeInterview(interview.id, feedback)
      db.logHistory(`Finished ${interview.role} interview (${feedback.overallScore}/10)`, interview.resume_id)

      res.json({
        interviewId: interview.id,
        role: interview.role,
        minutes: interview.minutes,
        feedback,
        turns,
      })
    } catch (err) {
      next(err)
    }
  })

  app.get('/api/interview/:id', (req, res) => {
    const interview = db.getInterview(req.params.id)
    if (!interview) return res.status(404).json({ error: 'Interview not found.' })
    res.json({
      ...interview,
      turns: db.getTurns(interview.id),
    })
  })

  app.get('/api/history', (_req, res) => {
    res.json({
      items: db.getHistory(30),
      interviews: db.listInterviews(15),
    })
  })

  app.post('/api/chat', upload.single('resume'), async (req, res, next) => {
    try {
      const message = String(req.body?.message || '').trim()
      if (!message) return res.status(400).json({ error: 'Message is required.' })
      const ctx = await resolveResumeContext(req)
      const result = await llm.chatWithResume({
        message,
        resumeText: ctx?.interviewText || ctx?.resumeText || '',
        history: Array.isArray(req.body?.history) ? req.body.history : [],
      })
      res.json(result)
    } catch (err) {
      next(err)
    }
  })

  // Optional authentication (gated on Export PDF & Start Interview)
  function signOAuthState(payload) {
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url')
    const sig = createHmac('sha256', config.storageSecret || 'cove-oauth').update(encoded).digest('base64url')
    return `${encoded}.${sig}`
  }

  function verifyOAuthState(state) {
    const [encoded, sig] = String(state || '').split('.')
    if (!encoded || !sig) return null
    const expected = createHmac('sha256', config.storageSecret || 'cove-oauth').update(encoded).digest('base64url')
    const a = Buffer.from(expected)
    const b = Buffer.from(sig)
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null
    try {
      const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
      if (Date.now() > Number(parsed.exp || 0)) return null
      return parsed
    } catch {
      return null
    }
  }

  function issueSession(res, user) {
    const token = randomBytes(24).toString('hex')
    db.createAuthSession({ token, userId: user.id })
    res.cookie('cove_session', token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    })
    return token
  }

  app.get('/api/auth/me', (req, res) => {
    const token = readAuthToken(req)
    const session = db.getAuthSession(token)
    res.json({
      user: session?.user || null,
      googleConfigured: Boolean(config.google?.enabled),
      linkedinConfigured: Boolean(config.linkedin?.enabled),
    })
  })

  app.post('/api/auth/register', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase()
    const password = String(req.body?.password || '')
    const name = String(req.body?.name || '').trim()

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Enter a valid email address.' })
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' })
    }
    if (db.getUserByEmail(email)) {
      return res.status(409).json({ error: 'An account with this email already exists. Sign in instead.' })
    }

    const user = db.createUser({
      id: randomUUID(),
      email,
      name: name || email.split('@')[0],
      provider: 'email',
      passwordHash: hashPassword(password),
    })
    const token = issueSession(res, user)
    res.json({ token, user: sanitizeUser(user) })
  })

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase()
    const password = String(req.body?.password || '')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Enter a valid email address.' })
    }
    const user = db.getUserByEmail(email)
    if (!user) {
      return res.status(401).json({ error: 'No account found for this email. Click Register to create one.' })
    }
    if (!user.password_hash) {
      return res.status(409).json({ error: `This email is linked to ${user.provider}. Continue with ${user.provider} instead.` })
    }
    if (!verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Incorrect email or password.' })
    }
    const token = issueSession(res, user)
    res.json({ token, user: sanitizeUser(user) })
  })

  app.post('/api/auth/email', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase()
    const password = String(req.body?.password || '')
    const name = String(req.body?.name || '').trim()
    const mode = req.body?.mode

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Enter a valid email address.' })
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' })
    }

    let user = db.getUserByEmail(email)
    if (mode === 'register' && user) {
      return res.status(409).json({ error: 'Account already exists. Switch to Sign in.' })
    }
    if (mode === 'login' && !user) {
      return res.status(401).json({ error: 'No account found. Switch to Register for new users.' })
    }

    if (user) {
      if (!user.password_hash) {
        return res.status(409).json({ error: `This email is registered with ${user.provider}.` })
      }
      if (!verifyPassword(password, user.password_hash)) {
        return res.status(401).json({ error: 'Incorrect email or password.' })
      }
    } else {
      user = db.createUser({
        id: randomUUID(),
        email,
        name: name || email.split('@')[0],
        provider: 'email',
        passwordHash: hashPassword(password),
      })
    }

    const token = issueSession(res, user)
    res.json({ token, user: sanitizeUser(user) })
  })

  // Google account selection + creation
  app.get('/api/auth/google/start', (req, res) => {
    if (!config.google?.enabled) {
      return res.status(501).json({ error: 'Google OAuth is not configured on the server.' })
    }
    const returnTo = String(req.query.returnTo || '/')
    const frontendOrigin = String(req.query.origin || 'http://localhost:5173')
    const state = signOAuthState({
      nonce: randomBytes(12).toString('hex'),
      returnTo,
      frontendOrigin,
      exp: Date.now() + 10 * 60 * 1000,
    })
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: config.google.clientId,
      redirect_uri: config.google.redirectUri,
      scope: 'openid email profile',
      prompt: 'select_account',
      state,
    })
    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`)
  })

  app.get('/api/auth/google/callback', async (req, res, next) => {
    try {
      if (!config.google?.enabled) return res.status(501).send('Google OAuth is not configured.')
      const parsed = verifyOAuthState(req.query.state)
      if (!parsed) return res.status(400).send('Invalid or expired Google OAuth state.')

      if (req.query.error || !req.query.code) {
        const failUrl = `${parsed.frontendOrigin}/#/login?error=${encodeURIComponent(String(req.query.error || 'Google sign-in cancelled'))}`
        return res.redirect(failUrl)
      }

      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code: String(req.query.code),
          client_id: config.google.clientId,
          client_secret: config.google.clientSecret,
          redirect_uri: config.google.redirectUri,
        }),
      })
      if (!tokenRes.ok) throw new Error(`Google token error (${tokenRes.status})`)
      const tokenJson = await tokenRes.json()

      const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      })
      if (!infoRes.ok) throw new Error(`Google userinfo error (${infoRes.status})`)
      const profile = await infoRes.json()

      const email = String(profile.email || `${profile.sub}@google.local`).toLowerCase()
      let user = db.getUserByEmail(email)
      if (user) {
        user = db.updateUserProfile(user.id, {
          name: profile.name || user.name,
          provider: 'google',
          avatarUrl: profile.picture || null,
        })
      } else {
        user = db.createUser({
          id: randomUUID(),
          email,
          name: profile.name || email.split('@')[0],
          provider: 'google',
          avatarUrl: profile.picture || null,
        })
      }

      const sessionToken = issueSession(res, user)
      const dest = `${parsed.frontendOrigin}/#/login?token=${encodeURIComponent(sessionToken)}&returnTo=${encodeURIComponent(parsed.returnTo || '/')}`
      res.redirect(dest)
    } catch (err) {
      next(err)
    }
  })

  app.post('/api/auth/google/dev', (req, res) => {
    if (config.google?.enabled) {
      return res.status(400).json({ error: 'Live Google OAuth is configured; use /api/auth/google/start.' })
    }
    const email = String(req.body?.email || '').trim().toLowerCase()
    const name = String(req.body?.name || '').trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Enter a valid Google email address.' })
    }

    let user = db.getUserByEmail(email)
    if (user) {
      user = db.updateUserProfile(user.id, { name: name || user.name, provider: 'google' })
    } else {
      user = db.createUser({
        id: randomUUID(),
        email,
        name: name || email.split('@')[0],
        provider: 'google',
      })
    }

    const token = issueSession(res, user)
    res.json({ token, user: sanitizeUser(user) })
  })

  app.post('/api/auth/linkedin/dev', (req, res) => {
    if (config.linkedin?.enabled) {
      return res.status(400).json({ error: 'Live LinkedIn OAuth is configured; use /api/auth/linkedin/start.' })
    }
    const email = String(req.body?.email || '').trim().toLowerCase()
    const name = String(req.body?.name || '').trim()
    const linkedinUrl = String(req.body?.linkedinUrl || '').trim() || null
    const linkedinHeadline = String(req.body?.linkedinHeadline || '').trim() || null
    const linkedinSummary = String(req.body?.linkedinSummary || '').trim() || null
    const useProfileForInterview = req.body?.useProfileForInterview !== false

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Enter your LinkedIn email address.' })
    }

    let user = db.getUserByEmail(email)
    if (user) {
      user = db.updateUserProfile(user.id, {
        name: name || user.name,
        provider: 'linkedin',
        linkedinUrl,
        linkedinHeadline,
        linkedinSummary,
        useProfileForInterview,
      })
    } else {
      user = db.createUser({
        id: randomUUID(),
        email,
        name: name || email.split('@')[0],
        provider: 'linkedin',
        linkedinUrl,
        linkedinHeadline,
        linkedinSummary,
        useProfileForInterview,
      })
    }

    const token = issueSession(res, user)
    res.json({ token, user: sanitizeUser(user) })
  })

  app.get('/api/auth/linkedin/start', (req, res) => {
    if (!config.linkedin?.enabled) {
      return res.status(501).json({ error: 'LinkedIn OAuth is not configured on the server.' })
    }
    const returnTo = String(req.query.returnTo || '/')
    const frontendOrigin = String(req.query.origin || 'http://localhost:5173')
    const useProfileForInterview = req.query.useProfile !== '0'
    const state = signOAuthState({
      nonce: randomBytes(12).toString('hex'),
      returnTo,
      frontendOrigin,
      useProfileForInterview,
      exp: Date.now() + 10 * 60 * 1000,
    })
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: config.linkedin.clientId,
      redirect_uri: config.linkedin.redirectUri,
      scope: 'openid profile email',
      state,
    })
    res.redirect(`https://www.linkedin.com/oauth/v2/authorization?${params.toString()}`)
  })

  app.get('/api/auth/linkedin/callback', async (req, res, next) => {
    try {
      if (!config.linkedin?.enabled) {
        return res.status(501).send('LinkedIn OAuth is not configured.')
      }
      const parsed = verifyOAuthState(req.query.state)
      if (!parsed) return res.status(400).send('Invalid or expired LinkedIn OAuth state.')

      if (req.query.error || !req.query.code) {
        const failUrl = `${parsed.frontendOrigin}/#/login?error=${encodeURIComponent(String(req.query.error_description || req.query.error || 'LinkedIn login cancelled'))}`
        return res.redirect(failUrl)
      }

      const tokenRes = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code: String(req.query.code),
          client_id: config.linkedin.clientId,
          client_secret: config.linkedin.clientSecret,
          redirect_uri: config.linkedin.redirectUri,
        }),
      })
      if (!tokenRes.ok) throw new Error(`LinkedIn token error (${tokenRes.status})`)
      const tokenJson = await tokenRes.json()

      const infoRes = await fetch('https://api.linkedin.com/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      })
      if (!infoRes.ok) throw new Error(`LinkedIn userinfo error (${infoRes.status})`)
      const profile = await infoRes.json()

      const email = String(profile.email || `${profile.sub}@linkedin.local`).toLowerCase()
      let user = db.getUserByEmail(email)
      if (user) {
        user = db.updateUserProfile(user.id, {
          name: profile.name || user.name,
          provider: 'linkedin',
          useProfileForInterview: parsed.useProfileForInterview !== false,
          avatarUrl: profile.picture || null,
        })
      } else {
        user = db.createUser({
          id: randomUUID(),
          email,
          name: profile.name || email.split('@')[0],
          provider: 'linkedin',
          useProfileForInterview: parsed.useProfileForInterview !== false,
          avatarUrl: profile.picture || null,
        })
      }

      const sessionToken = issueSession(res, user)
      const dest = `${parsed.frontendOrigin}/#/oauth/linkedin?token=${encodeURIComponent(sessionToken)}&returnTo=${encodeURIComponent(parsed.returnTo || '/')}`
      res.redirect(dest)
    } catch (err) {
      next(err)
    }
  })

  app.patch('/api/auth/profile', (req, res) => {
    const token = readAuthToken(req)
    const session = db.getAuthSession(token)
    if (!session?.user) return res.status(401).json({ error: 'Authentication required.' })

    const avatarUrl = typeof req.body?.avatarUrl === 'string' ? req.body.avatarUrl : null
    if (avatarUrl && avatarUrl.length > 500_000) {
      return res.status(400).json({ error: 'Profile picture is too large.' })
    }

    const allowedPlans = new Set(['free', 'pro', 'career'])
    const plan = allowedPlans.has(req.body?.plan) ? req.body.plan : ''

    const updated = db.updateUserProfile(session.user.id, {
      name: typeof req.body?.name === 'string' ? req.body.name.trim() : '',
      avatarUrl,
      plan,
      linkedinUrl: req.body?.linkedinUrl ?? null,
      linkedinHeadline: req.body?.linkedinHeadline ?? null,
      linkedinSummary: req.body?.linkedinSummary ?? null,
      useProfileForInterview:
        typeof req.body?.useProfileForInterview === 'boolean' ? req.body.useProfileForInterview : null,
    })
    res.json({ user: sanitizeUser(updated) })
  })

  app.post('/api/auth/logout', (req, res) => {
    const token = readAuthToken(req)
    db.deleteAuthSession(token)
    res.clearCookie('cove_session', { path: '/' })
    res.json({ ok: true })
  })

  app.use((err, _req, res, _next) => {
    const status = err.status || 500
    res.status(status).json({ error: err.message || 'Internal server error' })
  })

  return app
}
