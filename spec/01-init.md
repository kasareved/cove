# Cove — Resume Roaster, Improver & Voice AI Interviewer

## 1. Overview
Cove is a full-stack resume evaluation, rewriting, and voice AI mock-interview platform built on the existing React + Vite frontend (`cove-react/cove-react`), an Express API backend (`server/`), an S3-compatible Object Store (DigitalOcean Spaces with local signed-storage fallback), SQLite persistence (`node:sqlite`), OpenRouter LLM inference, and a LiveKit real-time voice agent (`@livekit/agents`).

## 2. System Architecture

```
+-----------+  presigned PUT/GET   +------------------------+
|  Frontend | <------------------> | Object Store           |
| (React +  |                      | (DO Spaces / local dev)|
|  Vite)    |  REST (/api/*)       +------------------------+
|           | -------------------> +-----------+   HTTPS    +------------+
|           |                      | Backend   | ---------> | LLM        |
|           |                      | (Express  |            | (OpenRouter|
|           |                      |  + SQLite)|            |  API)      |
|           |                      +-----------+            +------------+
|           |                            ^                        ^
|           |  WebRTC + Data Channel     | metadata / transcript  |
|           | <==================> +-----------------------------+
+-----------+                      | LiveKit                     |
                                   | - SFU                       |
                                   | - Small model (Turn/VAD)    |
                                   | - Deepgram STT              |
                                   | - ElevenLabs TTS            |
                                   +-----------------------------+
```

### Component Responsibilities
1. **Frontend (`cove-react/cove-react`)**
   - **Home (`/`)**: Drag-and-drop / file picker for PDF, DOC, DOCX (<= 5 MB). Requests a presigned upload URL from the backend, uploads directly to the Object Store via `PUT`, then registers/extracts the resume with the backend (`resumeId`).
   - **Rate & Roast (`/rate`)**: Displays animated score (`/10`), a **Roast Verdict** card (blunt, witty critique grounded in the resume), **Working well**, and an interactive **Fix these** checklist. Supports tone toggle (`Brutal` / `Balanced`).
   - **Improve (`/improve`)**: Displays specific resume rewrite tips with `Before` / `After` examples, impact rationale, and interactive progress tracking.
   - **Setup (`/setup`)**: Configures target role and interview duration (`10`, `20`, `30`, `45` min).
   - **Voice Session (`/session`)**:
     - Connects to LiveKit WebRTC SFU using `livekit-client` with microphone audio publishing, optional camera preview, reactive `Orb` visualization, live question/transcript captions, and countdown timer.
     - Automatically falls back to browser Web Speech (`SpeechRecognition` + `speechSynthesis`) when LiveKit keys are not configured.
     - On completion (`End` or timer expiry), requests end-of-interview feedback (`POST /api/interview/:id/finish`) and displays an **Interview Feedback Report** (overall score, hiring signal, strengths, areas to improve, and per-question breakdown).
   - **History & Saved State**: Persisted in SQLite and synced via `/api/history` and `/api/resumes/:id/save`.

2. **Object Store (`server/src/services/storage.js`)**
   - **Production (DO Spaces)**: Uses `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` configured via `DO_SPACES_ORIGIN_URL`, `DO_SPACES_CDN_URL`, and Spaces credentials (`DO_SPACES_ACCESS_KEY` / `DO_SPACES_API_KEY` + `DO_SPACES_SECRET_KEY` / `DO_SPACES_API_SECRET`).
   - **Development Fallback**: When DO Spaces keys are omitted, exposes signed local endpoints (`PUT /api/storage/upload/:key`, `GET /api/storage/file/:key`) storing objects in `server/data/uploads/` so the presigned upload flow works identically offline.

3. **Express Backend (`server/src/app.js`, `server/src/routes/*`)**
   - `GET /api/health` — Service & integration readiness check (LLM, LiveKit, Deepgram, ElevenLabs, DO Spaces).
   - `POST /api/resumes/presign` — Mints `resumeId` and presigned `PUT` URL.
   - `POST /api/resumes/complete` — Downloads from Object Store, extracts text (`pdf-parse` / `mammoth`), stores resume record in SQLite.
   - `PATCH /api/resumes/:id/save` — Toggles saved bookmark state.
   - `POST /api/resume/rate` — Accepts `{ resumeId, tone }` or `multipart/form-data` (`resume`). Calls OpenRouter to produce `{ score, roast, verdict, good, fix }`.
   - `POST /api/resume/improve` — Accepts `{ resumeId }` or `multipart/form-data` (`resume`). Calls OpenRouter to produce `{ summary, tips: [{ t, b, a, reason }] }`.
   - `POST /api/interview/start` — Creates an interview session in SQLite, generates tailored question plan via OpenRouter, mints LiveKit room + participant token (`livekit-server-sdk`), dispatches LiveKit agent, and returns `{ interviewId, roomName, token, livekitUrl, questions, livekitEnabled }`.
   - `POST /api/interview/questions` — Compatibility endpoint returning `{ questions }` from `resumeId` or `multipart/form-data`.
   - `POST /api/interview/:id/transcript` — Appends/updates interview transcript turns (called by agent or fallback client).
   - `POST /api/interview/:id/finish` — Evaluates transcript against resume & role via OpenRouter and returns `{ overallScore, hiringSignal, summary, strengths, improvements, questionBreakdown }`.
   - `GET /api/interview/:id` — Fetches interview details, transcript, and feedback.
   - `GET /api/history` — Returns persisted activity history and recent interviews.

4. **LiveKit Voice Agent (`server/src/agent/worker.js`)**
   - Built with `@livekit/agents` (`defineAgent`, `voice.AgentSession`, `voice.Agent`).
   - Pipeline:
     - **VAD**: `@livekit/agents-plugin-silero`
     - **Small model (Turn Detection)**: `@livekit/agents-plugin-livekit` (`TurnDetector`)
     - **STT**: `@livekit/agents-plugin-deepgram`
     - **LLM**: `@livekit/agents-plugin-openai` pointed at OpenRouter (`https://openrouter.ai/api/v1`)
     - **TTS**: `@livekit/agents-plugin-elevenlabs`
   - Reads room metadata (`interviewId`, `role`, `minutes`, `resumeText`, `questions`), conducts a structured, conversational resume-grounded interview, streams transcript/state events over LiveKit data packets, and posts final transcript turns to the backend.

5. **SQLite Database (`server/src/db.js`)**
   - Uses Node 22 built-in `node:sqlite` (`DatabaseSync`) stored at `server/data/cove.sqlite`.
   - Tables: `resumes`, `resume_analyses`, `interviews`, `interview_turns`, `activity_history`.
