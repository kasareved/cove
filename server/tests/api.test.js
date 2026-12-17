import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createApp } from '../src/app.js'
import { createDb } from '../src/db.js'
import { createLivekitService } from '../src/services/livekit.js'
import { createLlmService } from '../src/services/llm.js'
import { createStorageService } from '../src/services/storage.js'

function startTestServer() {
  const tempDir = mkdtempSync(join(tmpdir(), 'cove-test-'))
  const config = {
    port: 0,
    dataDir: tempDir,
    dbPath: join(tempDir, 'test.sqlite'),
    publicApiUrl: 'http://localhost:5000',
    storageSecret: 'test-secret',
    openrouter: { enabled: false, apiKey: '', baseUrl: '', model: '' },
    livekit: { enabled: false, voiceAgentReady: false, url: '', apiKey: '', apiSecret: '', agentName: 'cove' },
    deepgram: { enabled: false, apiKey: '' },
    elevenlabs: { enabled: false, apiKey: '', voiceId: '' },
    spaces: { enabled: false },
  }
  const db = createDb(config.dbPath)
  const storage = createStorageService(config)
  const llm = createLlmService(config)
  const livekit = createLivekitService(config)
  const app = createApp({ config, db, storage, llm, livekit })

  return new Promise(resolve => {
    const server = app.listen(0, () => {
      const { port } = server.address()
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise(done => {
            server.close(() => {
              db.close()
              rmSync(tempDir, { recursive: true, force: true })
              done()
            })
          }),
      })
    })
  })
}

test('Cove API end-to-end resume upload, roast, improve, and interview feedback flow', async t => {
  const srv = await startTestServer()
  t.after(() => srv.close())

  // 1. Health check
  const health = await fetch(`${srv.baseUrl}/api/health`).then(r => r.json())
  assert.equal(health.ok, true)
  assert.equal(health.storageMode, 'local')

  // 2. Reject invalid file extension on presign
  const badPresign = await fetch(`${srv.baseUrl}/api/resumes/presign`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename: 'malware.exe', size: 100 }),
  })
  assert.equal(badPresign.status, 400)

  // 3. Presign -> PUT to signed local object store -> Complete
  const presign = await fetch(`${srv.baseUrl}/api/resumes/presign`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename: 'vedant_resume.pdf', contentType: 'application/pdf', size: 120 }),
  }).then(r => r.json())
  assert.ok(presign.resumeId)
  assert.ok(presign.uploadUrl.startsWith('/api/storage/upload/'))

  // Reject tampered signature on PUT
  const badPut = await fetch(`${srv.baseUrl}${presign.uploadUrl}tampered`, {
    method: 'PUT',
    body: Buffer.from('bad'),
  })
  assert.equal(badPut.status, 403)

  const sampleResume = 'Vedant\nSkills: React, Node.js, PostgreSQL\nProjects:\nBuilt Cove AI reducing latency by 40% for 500 users.'
  const putRes = await fetch(`${srv.baseUrl}${presign.uploadUrl}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/pdf' },
    body: Buffer.from(sampleResume, 'utf8'),
  })
  assert.equal(putRes.status, 200)

  const complete = await fetch(`${srv.baseUrl}/api/resumes/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      resumeId: presign.resumeId,
      key: presign.key,
      filename: 'vedant_resume.pdf',
      contentType: 'application/pdf',
      size: sampleResume.length,
      publicUrl: presign.publicUrl,
    }),
  }).then(r => r.json())
  assert.equal(complete.resumeId, presign.resumeId)
  assert.ok(complete.extractedChars > 20)

  // 4. Bookmark save toggle
  const savedRes = await fetch(`${srv.baseUrl}/api/resumes/${presign.resumeId}/save`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ saved: true }),
  }).then(r => r.json())
  assert.equal(savedRes.saved, true)

  // 5. Rate & Roast (resumeId)
  const rated = await fetch(`${srv.baseUrl}/api/resume/rate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resumeId: presign.resumeId, tone: 'brutal' }),
  }).then(r => r.json())
  assert.ok(rated.score >= 1 && rated.score <= 10)
  assert.ok(rated.roast.length > 10)
  assert.ok(Array.isArray(rated.good) && rated.good.length > 0)
  assert.ok(Array.isArray(rated.fix) && rated.fix.length > 0)

  // 6. Improve (+ 2 pre-improved drafts + draft save)
  const improved = await fetch(`${srv.baseUrl}/api/resume/improve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resumeId: presign.resumeId }),
  }).then(r => r.json())
  assert.ok(Array.isArray(improved.tips) && improved.tips.length >= 3)
  assert.ok(Array.isArray(improved.preImproved) && improved.preImproved.length === 2)
  assert.ok(improved.preImproved[0].content.length > 40)
  assert.ok(improved.preImproved[1].content.length > 40)

  const savedDraft = await fetch(`${srv.baseUrl}/api/resumes/${presign.resumeId}/draft`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ activeId: 'executive', content: 'Edited custom resume text' }),
  }).then(r => r.json())
  assert.equal(savedDraft.ok, true)
  assert.equal(savedDraft.draft.active_id, 'executive')
  assert.equal(savedDraft.draft.content, 'Edited custom resume text')

  // 7. Interview start -> transcript -> finish -> feedback
  const started = await fetch(`${srv.baseUrl}/api/interview/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resumeId: presign.resumeId, role: 'Backend developer', minutes: 20 }),
  }).then(r => r.json())
  assert.ok(started.interviewId)
  assert.ok(Array.isArray(started.questions) && started.questions.length >= 3)

  const trRes = await fetch(`${srv.baseUrl}/api/interview/${started.interviewId}/transcript`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      turns: [
        { speaker: 'interviewer', text: started.questions[0] },
        { speaker: 'candidate', text: 'I built an Express API handling 2,000 requests per day with PostgreSQL indexing.' },
      ],
    }),
  }).then(r => r.json())
  assert.equal(trRes.count, 2)

  const respondRes = await fetch(`${srv.baseUrl}/api/interview/${started.interviewId}/respond`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      answer: 'I added composite indexes on user_id and created_at, cutting p95 latency from 450ms to 85ms.',
      questionIndex: 0,
    }),
  }).then(r => r.json())
  assert.ok(respondRes.reply.length > 10)
  assert.equal(typeof respondRes.advanceQuestion, 'boolean')
  assert.equal(typeof respondRes.done, 'boolean')

  const finished = await fetch(`${srv.baseUrl}/api/interview/${started.interviewId}/finish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  }).then(r => r.json())
  assert.ok(finished.feedback.overallScore >= 1)
  assert.ok(finished.feedback.hiringSignal)
  assert.equal(finished.turns.length, 4)

  // 8. History persisted
  const history = await fetch(`${srv.baseUrl}/api/history`).then(r => r.json())
  assert.ok(history.items.length >= 4)
  assert.equal(history.interviews.length, 1)

  // 9. Multipart upload fallback on /api/resume/rate
  const fd = new FormData()
  fd.append('resume', new Blob([sampleResume], { type: 'text/plain' }), 'fallback.txt')
  fd.append('tone', 'balanced')
  const mpRated = await fetch(`${srv.baseUrl}/api/resume/rate`, { method: 'POST', body: fd }).then(r => r.json())
  assert.ok(mpRated.score >= 1 && mpRated.score <= 10)
  assert.equal(mpRated.tone, 'balanced')
  assert.ok(mpRated.resumeId)

  // 10. Optional auth: Register, Sign-in, Google account creation, LinkedIn profile consent & session check
  const meAnon = await fetch(`${srv.baseUrl}/api/auth/me`).then(r => r.json())
  assert.equal(meAnon.user, null)

  const reg = await fetch(`${srv.baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'vedant@example.com', password: 'password123', name: 'Vedant' }),
  }).then(r => r.json())
  assert.ok(reg.token)
  assert.equal(reg.user.email, 'vedant@example.com')

  const dupReg = await fetch(`${srv.baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'vedant@example.com', password: 'password123', name: 'Vedant' }),
  })
  assert.equal(dupReg.status, 409)

  const badLogin = await fetch(`${srv.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'vedant@example.com', password: 'wrongpass' }),
  })
  assert.equal(badLogin.status, 401)

  const goodLogin = await fetch(`${srv.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'vedant@example.com', password: 'password123' }),
  }).then(r => r.json())
  assert.ok(goodLogin.token)

  const googleLogin = await fetch(`${srv.baseUrl}/api/auth/google/dev`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'vedant.google@gmail.com', name: 'Vedant G' }),
  }).then(r => r.json())
  assert.equal(googleLogin.user.provider, 'google')
  assert.ok(googleLogin.token)

  const liLogin = await fetch(`${srv.baseUrl}/api/auth/linkedin/dev`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'li.user@example.com',
      name: 'LI User',
      linkedinUrl: 'https://linkedin.com/in/liuser',
      linkedinHeadline: 'Senior Backend Engineer',
      linkedinSummary: 'Built distributed Node.js and PostgreSQL services',
      useProfileForInterview: true,
    }),
  }).then(r => r.json())
  assert.equal(liLogin.user.provider, 'linkedin')
  assert.equal(liLogin.user.linkedinHeadline, 'Senior Backend Engineer')
  assert.equal(liLogin.user.useProfileForInterview, true)

  const patched = await fetch(`${srv.baseUrl}/api/auth/profile`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${liLogin.token}` },
    body: JSON.stringify({
      name: 'Vedant Pro',
      plan: 'pro',
      avatarUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      useProfileForInterview: false,
    }),
  }).then(r => r.json())
  assert.equal(patched.user.useProfileForInterview, false)
  assert.equal(patched.user.name, 'Vedant Pro')
  assert.equal(patched.user.plan, 'pro')
  assert.ok(patched.user.avatarUrl.startsWith('data:image/png;base64,'))

  await fetch(`${srv.baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${goodLogin.token}` },
  })
  const meAfterLogout = await fetch(`${srv.baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${goodLogin.token}` },
  }).then(r => r.json())
  assert.equal(meAfterLogout.user, null)

  // 11. Centered Claude/ChatGPT chat endpoint
  const chatRes = await fetch(`${srv.baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resumeId: presign.resumeId, message: 'Please roast my resume' }),
  }).then(r => r.json())
  assert.ok(chatRes.reply.length > 10)
  assert.equal(chatRes.suggestedRoute, '/rate')
})
