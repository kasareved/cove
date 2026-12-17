import { fileURLToPath } from 'node:url'
import { ServerOptions, cli, defineAgent, voice } from '@livekit/agents'
import * as deepgram from '@livekit/agents-plugin-deepgram'
import * as elevenlabs from '@livekit/agents-plugin-elevenlabs'
import * as livekitPlugin from '@livekit/agents-plugin-livekit'
import * as openai from '@livekit/agents-plugin-openai'
import * as silero from '@livekit/agents-plugin-silero'
import { getConfig } from '../config.js'
import { buildInterviewBlueprint } from '../services/interviewPlan.js'

const config = getConfig()
const encoder = new TextEncoder()
const decoder = new TextDecoder()

function parseMetadata(raw) {
  try {
    return JSON.parse(raw || '{}')
  } catch {
    return {}
  }
}

function extractItemText(item) {
  if (!item) return ''
  if (typeof item.textContent === 'string' && item.textContent.trim()) {
    return item.textContent.trim()
  }
  if (Array.isArray(item.content)) {
    return item.content
      .map(c => (typeof c === 'string' ? c : c?.text || ''))
      .join(' ')
      .trim()
  }
  return ''
}

function buildInterviewerPrompt({ role, minutes, resumeText, questions }) {
  const blueprint = buildInterviewBlueprint(role, minutes)
  const qList = Array.isArray(questions) && questions.length
    ? questions.map((q, i) => `${i + 1}. [${blueprint.stages[i]?.label || 'Round'}] ${q}`).join('\n')
    : blueprint.stages.map((s, i) => `${i + 1}. [${s.label}] ${s.fallbackQuestion}`).join('\n')

  return `You are Cove, a sharp, human-sounding voice technical interviewer conducting a structured ${minutes}-minute interview for a "${role}" candidate (${blueprint.trackLabel} track).

Voice & structured round rules:
- Follow the numbered rounds strictly in order, starting with Round 1 (Introduction) before moving into technical/role rounds.
- Speak naturally in 1 to 3 concise sentences per turn. Never use markdown, bullet lists, or emojis.
- Ask ONE question at a time and wait for the candidate's response.
- Ground your questions and follow-ups in the candidate's actual resume projects, metrics, and claims.
- If an answer is vague or skips complexity, trade-offs, or details, ask one focused follow-up before moving smoothly to the next round.
- When advancing to a new round, briefly signal the transition (for example, moving from Introduction into DSA or OOP).
- After covering the final round or when asked to wrap up, give a brief warm closing remark and tell the candidate they can click End to view their feedback report.

Candidate resume excerpt:
${String(resumeText || 'No resume text extracted.').slice(0, 6000)}

Structured interview plan:
${qList}`
}

async function postTurn(interviewId, speaker, text) {
  if (!interviewId || !text) return
  try {
    await fetch(`${config.publicApiUrl}/api/interview/${interviewId}/transcript`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ speaker, text }),
    })
  } catch (err) {
    console.warn('[Agent] Failed to record transcript turn:', err.message)
  }
}

export default defineAgent({
  prewarm: async proc => {
    try {
      proc.userData.vad = await silero.VAD.load()
    } catch (err) {
      console.warn('[Agent] Silero VAD prewarm skipped:', err.message)
    }
  },

  entry: async ctx => {
    const meta = parseMetadata(ctx.job?.metadata || ctx.room?.metadata)
    const interviewId = meta.interviewId || ''
    const role = meta.role || 'Software Engineer'
    const minutes = Number(meta.minutes || 20)
    const questions = Array.isArray(meta.questions) ? meta.questions : []
    const resumeText = meta.resumeText || ''

    const agent = new voice.Agent({
      instructions: buildInterviewerPrompt({ role, minutes, resumeText, questions }),
    })

    let turnDetection = 'vad'
    try {
      turnDetection = new livekitPlugin.turnDetector.EnglishModel()
    } catch (err) {
      console.warn('[Agent] TurnDetector unavailable, using VAD endpointing:', err.message)
    }

    const stt = new deepgram.STT({
      apiKey: config.deepgram.apiKey,
      model: 'nova-3',
      interimResults: true,
      smartFormat: true,
      punctuate: true,
    })

    const llm = new openai.LLM({
      apiKey: config.openrouter.apiKey,
      baseURL: config.openrouter.baseUrl,
      model: config.openrouter.model,
      temperature: 0.4,
    })

    const ttsOpts = {
      apiKey: config.elevenlabs.apiKey,
      model: 'eleven_turbo_v2_5',
    }
    if (config.elevenlabs.voiceId) {
      ttsOpts.voiceId = config.elevenlabs.voiceId
    }
    const tts = new elevenlabs.TTS(ttsOpts)

    const session = new voice.AgentSession({
      vad: ctx.proc?.userData?.vad ?? null,
      stt,
      llm,
      tts,
      turnHandling: { turnDetection },
    })

    let lastInterviewerLine = ''

    const publishEvent = payload => {
      try {
        ctx.room?.localParticipant?.publishData(encoder.encode(JSON.stringify(payload)), {
          reliable: true,
          topic: 'cove.interview',
        })
      } catch {
        // Ignore transient publish errors when participant is disconnecting
      }
    }

    session.on(voice.AgentSessionEventTypes.AgentStateChanged, ev => {
      publishEvent({ type: 'agent_state', state: ev.newState })
    })

    session.on(voice.AgentSessionEventTypes.UserInputTranscribed, ev => {
      publishEvent({
        type: 'user_transcript',
        text: ev.transcript,
        isFinal: Boolean(ev.isFinal),
      })
    })

    session.on(voice.AgentSessionEventTypes.ConversationItemAdded, ev => {
      const item = ev.item
      const text = extractItemText(item)
      if (!text) return
      const speaker = item.role === 'assistant' ? 'interviewer' : item.role === 'user' ? 'candidate' : null
      if (!speaker) return
      if (speaker === 'interviewer') lastInterviewerLine = text
      publishEvent({ type: 'turn', speaker, text })
      void postTurn(interviewId, speaker, text)
    })

    ctx.room.on('dataReceived', (payload, _participant, _kind, topic) => {
      if (topic && topic !== 'cove.interview') return
      try {
        const msg = JSON.parse(decoder.decode(payload))
        if (msg.type === 'next_question') {
          session.generateReply({
            instructions: 'Acknowledge briefly and move smoothly to the next interview question from the plan.',
          })
        } else if (msg.type === 'repeat_question' && lastInterviewerLine) {
          session.say(lastInterviewerLine, { addToChatCtx: false })
        }
      } catch {
        // Ignore malformed control packet
      }
    })

    await ctx.connect()
    await session.start({ agent, room: ctx.room })

    session.generateReply({
      instructions: `Greet the candidate warmly for the ${role} interview, briefly mention you reviewed their resume, and start with Round 1 (Introduction).`,
    })
  },
})

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!config.livekit.voiceAgentReady) {
    console.warn(
      '[Agent] Missing one or more required env vars (LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET, DEEPGRAM_API_KEY, ELEVENLABS_API_KEY, OPENROUTER_API_KEY).'
    )
  }
  cli.runApp(
    new ServerOptions({
      agent: fileURLToPath(import.meta.url),
      agentName: config.livekit.agentName,
      wsURL: config.livekit.url,
      apiKey: config.livekit.apiKey,
      apiSecret: config.livekit.apiSecret,
    })
  )
}
