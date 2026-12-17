import {
  AccessToken,
  AgentDispatchClient,
  RoomAgentDispatch,
  RoomConfiguration,
} from 'livekit-server-sdk'

function toHttpUrl(wsUrl) {
  return String(wsUrl || '')
    .replace(/^wss:\/\//i, 'https://')
    .replace(/^ws:\/\//i, 'http://')
}

export function createLivekitService(config) {
  return {
    enabled: config.livekit.enabled,
    voiceAgentReady: config.livekit.voiceAgentReady,

    async createInterviewSession({ interviewId, roomName, participantIdentity, role, minutes, resumeText, questions }) {
      if (!config.livekit.enabled) {
        return {
          livekitEnabled: false,
          voiceAgentReady: false,
          livekitUrl: null,
          roomName,
          token: null,
        }
      }

      const dispatchMetadata = JSON.stringify({
        interviewId,
        role,
        minutes,
        questions,
        resumeText: String(resumeText || '').slice(0, 8000),
      })

      const token = new AccessToken(config.livekit.apiKey, config.livekit.apiSecret, {
        identity: participantIdentity,
        name: 'Candidate',
        ttl: `${Math.max(30, Number(minutes || 20) + 20)}m`,
      })
      token.addGrant({
        roomJoin: true,
        room: roomName,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true,
      })
      token.roomConfig = new RoomConfiguration({
        agents: [
          new RoomAgentDispatch({
            agentName: config.livekit.agentName,
            metadata: dispatchMetadata,
          }),
        ],
      })

      const jwt = await token.toJwt()

      // Best-effort explicit dispatch as well in case room already exists
      try {
        const dispatchClient = new AgentDispatchClient(
          toHttpUrl(config.livekit.url),
          config.livekit.apiKey,
          config.livekit.apiSecret
        )
        await dispatchClient.createDispatch(roomName, config.livekit.agentName, {
          metadata: dispatchMetadata,
        })
      } catch {
        // Token roomConfig handles dispatch on participant join when server supports it
      }

      return {
        livekitEnabled: true,
        voiceAgentReady: config.livekit.voiceAgentReady,
        livekitUrl: config.livekit.url,
        roomName,
        token: jwt,
      }
    },
  }
}
