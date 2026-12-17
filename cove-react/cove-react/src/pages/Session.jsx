import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Room, RoomEvent, Track } from 'livekit-client'
import Orb from '../components/Orb.jsx'
import { useResume } from '../context/ResumeContext.jsx'
import { callApi, DEMO, fmt, postJson } from '../lib/api.js'
import { getStructuredStages } from '../lib/interviewPlan.js'

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export default function Session() {
  const { file, resumeId, role, minutes, log, refreshHistory } = useResume()
  const nav = useNavigate()
  const [qs, setQs] = useState([])
  const [stages, setStages] = useState([])
  const [qi, setQi] = useState(0)
  const [currentPrompt, setCurrentPrompt] = useState('')
  const [status, setStatus] = useState('Connecting interviewer…')
  const [cap, setCap] = useState('')
  const [err, setErr] = useState('')
  const [left, setLeft] = useState(minutes * 60)
  const [listening, setListening] = useState(false)
  const [muted, setMuted] = useState(false)
  const [camOn, setCamOn] = useState(false)
  const [done, setDone] = useState(false)
  const [livekitMode, setLivekitMode] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [evaluating, setEvaluating] = useState(false)
  const [responding, setResponding] = useState(false)
  const [draftAnswer, setDraftAnswer] = useState('')

  const mode = useRef('idle')
  const level = useRef(() => 0.12)
  const interviewIdRef = useRef(null)
  const turnsRef = useRef([])
  const qiRef = useRef(0)
  const skipAutoSpeakRef = useRef(false)
  const roomRef = useRef(null)
  const aStream = useRef(null), vStream = useRef(null), rec = useRef(null), mediaRec = useRef(null), video = useRef(null), remoteAudio = useRef(null)
  const audioCtx = useRef(null), alive = useRef(true), finished = useRef(false), manualStop = useRef(false)

  useEffect(() => { qiRef.current = qi }, [qi])

  const recordTurn = (speaker, text) => {
    const clean = String(text || '').trim()
    if (!clean) return
    const prev = turnsRef.current[turnsRef.current.length - 1]
    if (prev && prev.speaker === speaker && prev.text === clean) return
    turnsRef.current.push({ speaker, text: clean })
  }

  const stopVoice = () => {
    window.speechSynthesis?.cancel()
    manualStop.current = true
    const activeRec = rec.current
    rec.current = null
    activeRec?.stop?.()
    if (mediaRec.current && mediaRec.current.state !== 'inactive') {
      try { mediaRec.current.stop() } catch {}
    }
    mediaRec.current = null
    mode.current = 'idle'
  }

  const stopAll = () => {
    stopVoice()
    if (roomRef.current) {
      roomRef.current.disconnect()
      roomRef.current = null
    }
    aStream.current?.getTracks().forEach(t => t.stop())
    aStream.current = null
    audioCtx.current?.close()
    audioCtx.current = null
    level.current = () => 0.12
    vStream.current?.getTracks().forEach(t => t.stop())
    vStream.current = null
  }

  const speak = (text, idleStatus = 'Tap Answer when you are ready.') => {
    if (!text) return
    setCurrentPrompt(text)
    recordTurn('interviewer', text)
    if (!window.speechSynthesis) {
      mode.current = 'idle'
      setStatus(idleStatus)
      return
    }
    speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.onstart = () => { mode.current = 'speak'; setStatus('Speaking…') }
    u.onend = u.onerror = () => {
      if (mode.current === 'speak') {
        mode.current = 'idle'
        setStatus(idleStatus)
      }
    }
    speechSynthesis.speak(u)
  }

  const submitCandidateAnswer = async rawText => {
    const clean = String(rawText || '').trim()
    if (!clean || finished.current || !alive.current) return
    setCap(clean)
    setDraftAnswer('')
    recordTurn('candidate', clean)

    const id = interviewIdRef.current
    if (!id) {
      const nextIdx = qiRef.current + 1
      if (nextIdx < qs.length) {
        skipAutoSpeakRef.current = true
        qiRef.current = nextIdx
        setQi(nextIdx)
        speak(`Thanks for sharing that. Next question: ${qs[nextIdx]}`)
      } else {
        speak('Thanks for walking me through your experience. Click End when you are ready for feedback.', 'Tap End for your feedback report.')
      }
      return
    }

    setResponding(true)
    setStatus('Thinking…')
    try {
      const res = await postJson(`/api/interview/${id}/respond`, {
        answer: clean,
        turns: turnsRef.current,
        questionIndex: qiRef.current,
      })
      if (!alive.current || finished.current) return
      if (res.advanceQuestion && qiRef.current + 1 < qs.length) {
        const nextIdx = qiRef.current + 1
        skipAutoSpeakRef.current = true
        qiRef.current = nextIdx
        setQi(nextIdx)
      }
      if (res.reply) {
        speak(res.reply, res.done ? 'Interview complete — tap End for feedback.' : 'Tap Answer when you are ready.')
      } else {
        setStatus('Tap Answer or Next question when ready.')
      }
    } catch {
      if (alive.current && !finished.current) {
        setStatus('Could not reach interviewer — tap Next question or try again.')
      }
    } finally {
      if (alive.current) setResponding(false)
    }
  }

  const finish = async () => {
    if (finished.current) return
    finished.current = true
    setDone(true)
    setCamOn(false)
    stopAll()
    setStatus('Generating interview feedback…')
    setEvaluating(true)
    log('Finished interview')

    const id = interviewIdRef.current
    if (id) {
      try {
        const res = await postJson(`/api/interview/${id}/finish`, { turns: turnsRef.current })
        if (alive.current) {
          setFeedback(res.feedback)
          setStatus('Interview complete.')
          setEvaluating(false)
          void refreshHistory()
          return
        }
      } catch {
        // Fall through to demo feedback
      }
    }
    if (alive.current) {
      setFeedback(DEMO.feedback)
      setStatus('Interview complete.')
      setEvaluating(false)
    }
  }

  async function openMicAnalyser() {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!alive.current) { s.getTracks().forEach(t => t.stop()); return }
      aStream.current = s
      const ac = new (window.AudioContext || window.webkitAudioContext)()
      audioCtx.current = ac
      const an = ac.createAnalyser()
      an.fftSize = 512
      ac.createMediaStreamSource(s).connect(an)
      const buf = new Uint8Array(an.fftSize)
      level.current = () => {
        an.getByteTimeDomainData(buf)
        let sum = 0
        for (const v of buf) sum += (v - 128) ** 2
        return Math.min(1, Math.sqrt(sum / buf.length) / 28)
      }
    } catch {
      setErr('Microphone is blocked. Allow access to answer by voice.')
    }
  }

  async function toggleCam() {
    if (vStream.current) {
      vStream.current.getTracks().forEach(t => t.stop())
      vStream.current = null
      setCamOn(false)
      return
    }
    try {
      vStream.current = await navigator.mediaDevices.getUserMedia({ video: true })
      setCamOn(true)
      setErr('')
    } catch {
      setErr('Camera is blocked. Allow access in your browser settings.')
    }
  }
  useEffect(() => { if (camOn && video.current) video.current.srcObject = vStream.current }, [camOn])

  async function connectLiveKit({ livekitUrl, token }) {
    const room = new Room({ adaptiveStream: true, dynacast: true })
    roomRef.current = room

    room.on(RoomEvent.TrackSubscribed, track => {
      if (track.kind === Track.Kind.Audio && remoteAudio.current) {
        track.attach(remoteAudio.current)
      }
    })

    room.on(RoomEvent.DataReceived, (payload, _participant, _kind, topic) => {
      if (topic && topic !== 'cove.interview') return
      try {
        const msg = JSON.parse(decoder.decode(payload))
        if (msg.type === 'agent_state') {
          if (msg.state === 'speaking') {
            mode.current = 'speak'
            setStatus('Interviewer speaking…')
          } else if (msg.state === 'listening') {
            mode.current = 'listen'
            setStatus('Listening… speak naturally.')
          } else if (msg.state === 'thinking') {
            mode.current = 'idle'
            setStatus('Thinking…')
          } else {
            mode.current = 'idle'
            setStatus('Connected')
          }
        } else if (msg.type === 'user_transcript') {
          setCap(msg.text || '')
          if (msg.isFinal && msg.text) recordTurn('candidate', msg.text)
        } else if (msg.type === 'turn') {
          recordTurn(msg.speaker, msg.text)
          if (msg.speaker === 'interviewer') {
            setCurrentPrompt(msg.text)
            setCap('')
          }
        }
      } catch {
        // Ignore malformed data packet
      }
    })

    room.on(RoomEvent.Disconnected, () => {
      if (!finished.current && alive.current) {
        setStatus('Disconnected from voice room.')
      }
    })

    await room.connect(livekitUrl, token)
    await room.localParticipant.setMicrophoneEnabled(true)
    setLivekitMode(true)
    setStatus('LiveKit voice interviewer connected. Listening…')
  }

  function sendLiveKitControl(type) {
    if (!roomRef.current) return
    try {
      roomRef.current.localParticipant.publishData(encoder.encode(JSON.stringify({ type })), {
        reliable: true,
        topic: 'cove.interview',
      })
    } catch {
      // Ignore transient data errors
    }
  }

  async function toggleMute() {
    if (!roomRef.current) return
    const next = !muted
    await roomRef.current.localParticipant.setMicrophoneEnabled(!next)
    setMuted(next)
  }

  async function answerFallback() {
    if (listening) {
      manualStop.current = true
      rec.current?.stop?.()
      if (mediaRec.current && mediaRec.current.state !== 'inactive') {
        try { mediaRec.current.stop() } catch {}
      }
      return
    }

    stopVoice()
    manualStop.current = false
    setErr('')

    if (!aStream.current) {
      await openMicAnalyser()
    }
    if (audioCtx.current?.state === 'suspended') {
      try { await audioCtx.current.resume() } catch {}
    }

    mode.current = 'listen'
    setListening(true)
    setStatus('Listening… speak now, then click Finish answer.')
    setCap('')

    let baseAccumulated = ''
    let sessionFinals = ''
    let sessionInterim = ''
    let ended = false
    let srBroken = false
    let srSettled = false
    let mrSettled = true
    let srTimeout = null
    const chunks = []

    const finishTurn = async () => {
      if (ended) return
      ended = true
      if (srTimeout) clearTimeout(srTimeout)
      rec.current = null
      setListening(false)
      if (mode.current === 'listen') {
        mode.current = 'idle'
        setStatus('Tap Next question when ready.')
      }

      const spoken = `${baseAccumulated} ${sessionFinals} ${sessionInterim}`.trim()
      if (spoken) {
        await submitCandidateAnswer(spoken)
        return
      }

      if (chunks.length && interviewIdRef.current) {
        try {
          setStatus('Transcribing your answer…')
          const blob = new Blob(chunks, { type: chunks[0].type || 'audio/webm' })
          const fd = new FormData()
          fd.append('audio', blob, 'answer.webm')
          const r = await fetch(`/api/interview/${interviewIdRef.current}/audio`, { method: 'POST', body: fd })
          if (r.ok) {
            const j = await r.json()
            if (j.transcript) {
              await submitCandidateAnswer(j.transcript)
              return
            }
          }
        } catch {
          // Ignore audio upload failure in offline/demo mode
        }
      }

      setStatus('Did not catch speech — try Answer again or type below.')
    }

    const maybeFinish = () => {
      if (manualStop.current && srSettled && mrSettled) {
        void finishTurn()
      }
    }

    // Start MediaRecorder backup so listening stays active even if Web Speech API fails or is unsupported
    if (aStream.current && typeof window.MediaRecorder !== 'undefined') {
      try {
        const mr = new window.MediaRecorder(aStream.current)
        mrSettled = false
        mr.ondataavailable = ev => { if (ev.data && ev.data.size > 0) chunks.push(ev.data) }
        mr.onstop = () => {
          mrSettled = true
          maybeFinish()
        }
        mr.start(500)
        mediaRec.current = mr
      } catch {
        mediaRec.current = null
        mrSettled = true
      }
    }

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) {
      srSettled = true
      setCap('Recording via microphone… speak your answer, then click Finish answer.')
      rec.current = {
        stop: () => { maybeFinish() },
      }
      return
    }

    const startRecognizer = () => {
      if (manualStop.current || srBroken || !alive.current) {
        srSettled = true
        maybeFinish()
        return
      }
      const r = new SR()
      r.lang = 'en-US'
      r.interimResults = true
      r.continuous = true
      sessionFinals = ''
      sessionInterim = ''

      r.onresult = e => {
        let finals = ''
        let currentInterim = ''
        for (let i = 0; i < e.results.length; i++) {
          const txt = e.results[i][0]?.transcript || ''
          if (e.results[i].isFinal) finals += txt + ' '
          else currentInterim += txt
        }
        sessionFinals = finals.trim()
        sessionInterim = currentInterim.trim()
        const combined = `${baseAccumulated} ${sessionFinals} ${sessionInterim}`.trim()
        if (combined) setCap(combined)
      }

      r.onerror = e => {
        if (e.error === 'no-speech' || e.error === 'aborted') return
        if (e.error === 'not-allowed') {
          manualStop.current = true
          srSettled = true
          setErr('Microphone permission denied. Allow mic access in browser settings.')
          if (mediaRec.current && mediaRec.current.state !== 'inactive') {
            try { mediaRec.current.stop() } catch {}
          } else {
            maybeFinish()
          }
          return
        }
        // For 'network', 'service-not-allowed', or 'audio-capture', keep mic recording active
        srBroken = true
        srSettled = true
        if (mediaRec.current) {
          setCap('Live captions unavailable here—recording via microphone. Click Finish answer when done.')
        } else {
          setCap('Speak your answer, then click Finish answer.')
        }
        maybeFinish()
      }

      r.onend = () => {
        baseAccumulated = `${baseAccumulated} ${sessionFinals} ${sessionInterim}`.trim()
        sessionFinals = ''
        sessionInterim = ''
        if (manualStop.current || srBroken) {
          srSettled = true
          maybeFinish()
          return
        }
        // Keep listening continuously until the user explicitly clicks Finish answer
        if (alive.current) {
          try {
            startRecognizer()
          } catch {
            srBroken = true
            srSettled = true
            maybeFinish()
          }
        }
      }

      rec.current = {
        stop: () => {
          try { r.stop() } catch { srSettled = true }
          if (!srSettled) {
            srTimeout = setTimeout(() => {
              srSettled = true
              maybeFinish()
            }, 500)
          }
          maybeFinish()
        },
      }
      try {
        r.start()
      } catch {
        srBroken = true
        srSettled = true
        maybeFinish()
      }
    }

    startRecognizer()
  }

  useEffect(() => {
    alive.current = true
    const demoPlan = getStructuredStages(role, minutes)
    const demoQs = demoPlan.stages.map(s => s.question)

    callApi(
      '/api/interview/start',
      { interviewId: null, questions: demoQs, stages: demoPlan.stages, livekitEnabled: false },
      resumeId || file,
      { role, minutes }
    ).then(async ({ data }) => {
      if (!alive.current) return
      interviewIdRef.current = data.interviewId || null
      setQs(data.questions || demoQs)
      setStages(Array.isArray(data.stages) && data.stages.length ? data.stages : demoPlan.stages)
      log(`Started ${minutes} min interview for ${role}`)
      void refreshHistory()

      await openMicAnalyser()
      if (data.livekitEnabled && data.voiceAgentReady && data.token && data.livekitUrl) {
        try {
          await connectLiveKit(data)
        } catch (e) {
          setErr(`LiveKit unavailable (${e.message}); using browser voice mode.`)
        }
      }
    })

    const timer = setInterval(() => setLeft(l => l - 1), 1000)
    return () => {
      alive.current = false
      clearInterval(timer)
      stopAll()
    }
  }, [])

  useEffect(() => {
    if (livekitMode || !qs.length || finished.current) return
    if (skipAutoSpeakRef.current) {
      skipAutoSpeakRef.current = false
      return
    }
    if (qi >= qs.length) void finish()
    else {
      setCap('')
      speak(qs[qi])
    }
  }, [qs, qi, livekitMode])

  useEffect(() => {
    if (left <= 0 && !finished.current) void finish()
  }, [left])

  if (done) {
    return (
      <section className="view on" id="session">
        <div className="card glass scroll-card">
          <h2>Interview Feedback</h2>
          <p className="sub">{role} · {minutes} min session</p>
          {evaluating && <p className="status">Evaluating your responses…</p>}
          {feedback && (
            <>
              <div className="feedback-head">
                <div className="score">{feedback.overallScore}<small>/10</small></div>
                <span className="signal">{feedback.hiringSignal}</span>
              </div>
              <p className="roast" style={{ marginTop: 12 }}>{feedback.summary}</p>
              <h2>Strengths</h2>
              {feedback.strengths.map((s, i) => <div className="ck" style={{ cursor: 'default' }} key={i}>✓ <span>{s}</span></div>)}
              <h2 style={{ marginTop: 12 }}>Areas to improve</h2>
              {feedback.improvements.map((s, i) => <div className="ck" style={{ cursor: 'default' }} key={i}>• <span>{s}</span></div>)}
              {feedback.questionBreakdown?.length > 0 && (
                <>
                  <h2 style={{ marginTop: 14 }}>Question breakdown</h2>
                  {feedback.questionBreakdown.map((qb, i) => (
                    <div className="qb-item" key={i}>
                      <b>{qb.question}</b>
                      <small>{qb.assessment}</small>
                      <p>{qb.tip}</p>
                    </div>
                  ))}
                </>
              )}
            </>
          )}
          <div className="ctl" style={{ marginTop: 16 }}>
            <button className="b" onClick={() => nav('/improve')}>Improve resume</button>
            <button className="b" onClick={() => nav('/setup')}>Practice again</button>
            <button className="b p" onClick={() => nav('/')}>Done</button>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="view on" id="session">
      <div className="timer">{fmt(Math.max(left, 0))} left · {role} {livekitMode ? '· LiveKit Voice' : ''}</div>
      <Orb mode={mode} level={level} />
      <div className="status">{status}</div>
      {qs.length > 0 && (
        <div className="stage-pill">
          Round {Math.min(qi + 1, qs.length)} of {qs.length} · {stages[qi]?.label || 'Interview'}
        </div>
      )}
      <p className="sq">{currentPrompt || qs[qi] || 'Preparing your interview…'}</p>
      <p className="cap">{cap}</p>
      <div className="ctl">
        <button className="b" onClick={toggleCam}>{camOn ? 'Camera on' : 'Camera off'}</button>
        {livekitMode ? (
          <button className="b p" onClick={toggleMute}>{muted ? 'Unmute mic' : 'Mic live'}</button>
        ) : (
          <button
            className={'b p' + (listening ? ' rec' : '')}
            disabled={responding}
            onClick={() => void answerFallback()}
          >
            {listening ? 'Finish answer' : responding ? 'Thinking…' : 'Answer'}
          </button>
        )}
        <button
          className="b"
          disabled={responding}
          onClick={() => (livekitMode ? sendLiveKitControl('repeat_question') : (stopVoice(), speak(currentPrompt || qs[qi])))}
        >
          Repeat
        </button>
        <button
          className="b"
          disabled={responding}
          onClick={() => (livekitMode ? sendLiveKitControl('next_question') : (stopVoice(), setListening(false), setQi(qi + 1)))}
        >
          Next question
        </button>
        <button className="b" onClick={() => void finish()}>End</button>
      </div>
      {!livekitMode && (
        <form
          className="reply-form"
          onSubmit={e => {
            e.preventDefault()
            if (!responding && draftAnswer.trim()) {
              stopVoice()
              setListening(false)
              void submitCandidateAnswer(draftAnswer)
            }
          }}
        >
          <input
            className="fld"
            type="text"
            value={draftAnswer}
            onChange={e => setDraftAnswer(e.target.value)}
            placeholder="Or type your answer and press Enter…"
            disabled={responding || listening}
            aria-label="Type your interview answer"
          />
          <button type="submit" className="b" disabled={responding || listening || !draftAnswer.trim()}>
            Send
          </button>
        </form>
      )}
      <p className="err">{err}</p>
      <audio ref={remoteAudio} autoPlay playsInline hidden />
      <video id="cam" ref={video} className={camOn ? 'on' : ''} autoPlay muted playsInline aria-label="Your camera" />
    </section>
  )
}
