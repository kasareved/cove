import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export function createDb(dbPath) {
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), { recursive: true })
  }
  const db = new DatabaseSync(dbPath)
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;')
  }
  db.exec('PRAGMA foreign_keys = ON;')

  db.exec(`
    CREATE TABLE IF NOT EXISTS resumes (
      id TEXT PRIMARY KEY,
      filename TEXT NOT NULL,
      content_type TEXT NOT NULL,
      size INTEGER NOT NULL,
      storage_key TEXT NOT NULL,
      storage_url TEXT,
      extracted_text TEXT NOT NULL DEFAULT '',
      saved INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS resume_analyses (
      id TEXT PRIMARY KEY,
      resume_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      tone TEXT NOT NULL DEFAULT 'brutal',
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (resume_id) REFERENCES resumes(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS interviews (
      id TEXT PRIMARY KEY,
      resume_id TEXT,
      role TEXT NOT NULL,
      minutes INTEGER NOT NULL,
      room_name TEXT NOT NULL,
      questions_json TEXT NOT NULL DEFAULT '[]',
      feedback_json TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      started_at TEXT NOT NULL,
      finished_at TEXT,
      FOREIGN KEY (resume_id) REFERENCES resumes(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS interview_turns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      interview_id TEXT NOT NULL,
      speaker TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (interview_id) REFERENCES interviews(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS activity_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      resume_id TEXT,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS resume_drafts (
      resume_id TEXT PRIMARY KEY,
      active_id TEXT NOT NULL DEFAULT 'impact',
      content TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (resume_id) REFERENCES resumes(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      provider TEXT NOT NULL DEFAULT 'email',
      password_hash TEXT,
      linkedin_url TEXT,
      linkedin_headline TEXT,
      linkedin_summary TEXT,
      use_profile_for_interview INTEGER NOT NULL DEFAULT 1,
      plan TEXT NOT NULL DEFAULT 'free',
      avatar_url TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auth_sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `)

  const userCols = new Set(db.prepare('PRAGMA table_info(users)').all().map(c => c.name))
  if (!userCols.has('linkedin_headline')) db.exec('ALTER TABLE users ADD COLUMN linkedin_headline TEXT')
  if (!userCols.has('linkedin_summary')) db.exec('ALTER TABLE users ADD COLUMN linkedin_summary TEXT')
  if (!userCols.has('use_profile_for_interview')) db.exec('ALTER TABLE users ADD COLUMN use_profile_for_interview INTEGER NOT NULL DEFAULT 1')
  if (!userCols.has('plan')) db.exec("ALTER TABLE users ADD COLUMN plan TEXT NOT NULL DEFAULT 'free'")

  const stmts = {
    insertResume: db.prepare(`
      INSERT INTO resumes (id, filename, content_type, size, storage_key, storage_url, extracted_text, saved, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        filename = excluded.filename,
        content_type = excluded.content_type,
        size = excluded.size,
        storage_key = excluded.storage_key,
        storage_url = excluded.storage_url,
        extracted_text = excluded.extracted_text
    `),
    getResume: db.prepare('SELECT * FROM resumes WHERE id = ?'),
    setResumeSaved: db.prepare('UPDATE resumes SET saved = ? WHERE id = ?'),
    insertAnalysis: db.prepare(`
      INSERT INTO resume_analyses (id, resume_id, kind, tone, payload_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `),
    getLatestAnalysis: db.prepare(`
      SELECT * FROM resume_analyses WHERE resume_id = ? AND kind = ? AND tone = ?
      ORDER BY created_at DESC LIMIT 1
    `),
    insertInterview: db.prepare(`
      INSERT INTO interviews (id, resume_id, role, minutes, room_name, questions_json, status, started_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `),
    getInterview: db.prepare('SELECT * FROM interviews WHERE id = ?'),
    completeInterview: db.prepare(`
      UPDATE interviews SET feedback_json = ?, status = 'completed', finished_at = ? WHERE id = ?
    `),
    insertTurn: db.prepare(`
      INSERT INTO interview_turns (interview_id, speaker, text, created_at)
      VALUES (?, ?, ?, ?)
    `),
    getTurns: db.prepare(`
      SELECT id, speaker, text, created_at FROM interview_turns WHERE interview_id = ? ORDER BY id ASC
    `),
    insertHistory: db.prepare(`
      INSERT INTO activity_history (resume_id, text, created_at) VALUES (?, ?, ?)
    `),
    listHistory: db.prepare(`
      SELECT id, resume_id, text, created_at FROM activity_history ORDER BY id DESC LIMIT ?
    `),
    listInterviews: db.prepare(`
      SELECT id, resume_id, role, minutes, status, started_at, finished_at, feedback_json
      FROM interviews ORDER BY started_at DESC LIMIT ?
    `),
    upsertDraft: db.prepare(`
      INSERT INTO resume_drafts (resume_id, active_id, content, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(resume_id) DO UPDATE SET
        active_id = excluded.active_id,
        content = excluded.content,
        updated_at = excluded.updated_at
    `),
    getDraft: db.prepare('SELECT resume_id, active_id, content, updated_at FROM resume_drafts WHERE resume_id = ?'),
    insertUser: db.prepare(`
      INSERT INTO users (id, email, name, provider, password_hash, linkedin_url, linkedin_headline, linkedin_summary, use_profile_for_interview, avatar_url, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `),
    getUserByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
    getUserById: db.prepare('SELECT * FROM users WHERE id = ?'),
    updateUserProfile: db.prepare(`
      UPDATE users SET
        name = COALESCE(NULLIF(?, ''), name),
        provider = COALESCE(NULLIF(?, ''), provider),
        linkedin_url = COALESCE(?, linkedin_url),
        linkedin_headline = COALESCE(?, linkedin_headline),
        linkedin_summary = COALESCE(?, linkedin_summary),
        use_profile_for_interview = COALESCE(?, use_profile_for_interview),
        plan = COALESCE(NULLIF(?, ''), plan),
        avatar_url = COALESCE(?, avatar_url)
      WHERE id = ?
    `),
    insertSession: db.prepare('INSERT INTO auth_sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'),
    getSession: db.prepare(`
      SELECT s.token, s.expires_at, u.id, u.email, u.name, u.provider, u.linkedin_url, u.linkedin_headline, u.linkedin_summary, u.use_profile_for_interview, u.plan, u.avatar_url
      FROM auth_sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token = ?
    `),
    deleteSession: db.prepare('DELETE FROM auth_sessions WHERE token = ?'),
  }

  return {
    db,
    close() {
      db.close()
    },
    saveResume({ id, filename, contentType, size, storageKey, storageUrl = null, extractedText = '', saved = 0 }) {
      const now = new Date().toISOString()
      stmts.insertResume.run(id, filename, contentType, size, storageKey, storageUrl, extractedText, saved ? 1 : 0, now)
      return stmts.getResume.get(id)
    },
    getResume(id) {
      return stmts.getResume.get(id) || null
    },
    setResumeSaved(id, saved) {
      stmts.setResumeSaved.run(saved ? 1 : 0, id)
      return stmts.getResume.get(id) || null
    },
    saveAnalysis({ id, resumeId, kind, tone = 'brutal', payload }) {
      const now = new Date().toISOString()
      stmts.insertAnalysis.run(id, resumeId, kind, tone, JSON.stringify(payload), now)
    },
    getLatestAnalysis(resumeId, kind, tone = 'brutal') {
      const row = stmts.getLatestAnalysis.get(resumeId, kind, tone)
      if (!row) return null
      return { ...row, payload: JSON.parse(row.payload_json) }
    },
    createInterview({ id, resumeId = null, role, minutes, roomName, questions = [] }) {
      const now = new Date().toISOString()
      stmts.insertInterview.run(id, resumeId, role, minutes, roomName, JSON.stringify(questions), 'active', now)
      return this.getInterview(id)
    },
    getInterview(id) {
      const row = stmts.getInterview.get(id)
      if (!row) return null
      return {
        ...row,
        questions: JSON.parse(row.questions_json || '[]'),
        feedback: row.feedback_json ? JSON.parse(row.feedback_json) : null,
      }
    },
    completeInterview(id, feedback) {
      const now = new Date().toISOString()
      stmts.completeInterview.run(JSON.stringify(feedback), now, id)
      return this.getInterview(id)
    },
    addTurn(interviewId, speaker, text) {
      if (!text || !text.trim()) return
      stmts.insertTurn.run(interviewId, speaker, text.trim(), new Date().toISOString())
    },
    getTurns(interviewId) {
      return stmts.getTurns.all(interviewId)
    },
    logHistory(text, resumeId = null) {
      stmts.insertHistory.run(resumeId, text, new Date().toISOString())
    },
    getHistory(limit = 30) {
      return stmts.listHistory.all(limit)
    },
    listInterviews(limit = 20) {
      return stmts.listInterviews.all(limit).map(r => ({
        ...r,
        feedback: r.feedback_json ? JSON.parse(r.feedback_json) : null,
      }))
    },
    saveDraft(resumeId, { activeId = 'impact', content }) {
      const now = new Date().toISOString()
      stmts.upsertDraft.run(resumeId, activeId, content, now)
      return stmts.getDraft.get(resumeId)
    },
    getDraft(resumeId) {
      return stmts.getDraft.get(resumeId) || null
    },
    createUser({
      id,
      email,
      name = '',
      provider = 'email',
      passwordHash = null,
      linkedinUrl = null,
      linkedinHeadline = null,
      linkedinSummary = null,
      useProfileForInterview = true,
      avatarUrl = null,
    }) {
      const cleanEmail = String(email).trim().toLowerCase()
      stmts.insertUser.run(
        id,
        cleanEmail,
        name,
        provider,
        passwordHash,
        linkedinUrl,
        linkedinHeadline,
        linkedinSummary,
        useProfileForInterview ? 1 : 0,
        avatarUrl,
        new Date().toISOString()
      )
      return stmts.getUserById.get(id)
    },
    getUserByEmail(email) {
      return stmts.getUserByEmail.get(String(email || '').trim().toLowerCase()) || null
    },
    updateUserProfile(
      id,
      { name = '', provider = '', linkedinUrl = null, linkedinHeadline = null, linkedinSummary = null, useProfileForInterview = null, plan = '', avatarUrl = null }
    ) {
      stmts.updateUserProfile.run(
        name,
        provider,
        linkedinUrl,
        linkedinHeadline,
        linkedinSummary,
        useProfileForInterview === null ? null : useProfileForInterview ? 1 : 0,
        plan,
        avatarUrl,
        id
      )
      return stmts.getUserById.get(id)
    },
    createAuthSession({ token, userId, ttlMs = 7 * 24 * 60 * 60 * 1000 }) {
      const now = Date.now()
      stmts.insertSession.run(token, userId, new Date(now).toISOString(), new Date(now + ttlMs).toISOString())
    },
    getAuthSession(token) {
      if (!token) return null
      const row = stmts.getSession.get(token)
      if (!row) return null
      if (Date.now() > Date.parse(row.expires_at)) {
        stmts.deleteSession.run(token)
        return null
      }
      return {
        token: row.token,
        user: {
          id: row.id,
          email: row.email,
          name: row.name,
          provider: row.provider,
          linkedinUrl: row.linkedin_url,
          linkedinHeadline: row.linkedin_headline,
          linkedinSummary: row.linkedin_summary,
          useProfileForInterview: Boolean(row.use_profile_for_interview),
          plan: row.plan || 'free',
          avatarUrl: row.avatar_url,
        },
      }
    },
    deleteAuthSession(token) {
      if (token) stmts.deleteSession.run(token)
    },
  }
}
