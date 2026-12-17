import { getConfig } from './config.js'
import { createDb } from './db.js'
import { createStorageService } from './services/storage.js'
import { createLlmService } from './services/llm.js'
import { createLivekitService } from './services/livekit.js'
import { createApp } from './app.js'

const config = getConfig()
const db = createDb(config.dbPath)
const storage = createStorageService(config)
const llm = createLlmService(config)
const livekit = createLivekitService(config)

const app = createApp({ config, db, storage, llm, livekit })

app.listen(config.port, () => {
  console.log(`[Cove API] listening on http://localhost:${config.port}`)
  console.log(`[Cove API] storage=${storage.mode} openrouter=${config.openrouter.enabled} livekit=${config.livekit.enabled} voiceAgentReady=${config.livekit.voiceAgentReady}`)
})
