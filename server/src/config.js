import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'

const __dirname = dirname(fileURLToPath(import.meta.url))
const serverRoot = resolve(__dirname, '..')
const projectRoot = resolve(serverRoot, '..')

// Load .env from server/, repo root, or frontend folder (first value wins).
for (const envPath of [
  resolve(serverRoot, '.env'),
  resolve(projectRoot, '.env'),
  resolve(projectRoot, 'cove-react', 'cove-react', '.env'),
]) {
  if (existsSync(envPath)) {
    dotenv.config({ path: envPath, override: false })
  }
}

function parseSpacesConfig() {
  const originUrl = (process.env.DO_SPACES_ORIGIN_URL || '').trim()
  const cdnUrl = (process.env.DO_SPACES_CDN_URL || '').trim()
  const accessKey = (process.env.DO_SPACES_ACCESS_KEY || process.env.DO_SPACES_API_KEY || '').trim()
  const secretKey = (process.env.DO_SPACES_SECRET_KEY || process.env.DO_SPACES_API_SECRET || '').trim()
  let bucket = (process.env.DO_SPACES_BUCKET || '').trim()
  let region = (process.env.DO_SPACES_REGION || '').trim()
  let endpoint = ''

  if (originUrl) {
    try {
      const u = new URL(originUrl)
      const hostParts = u.hostname.split('.')
      // Virtual-hosted style: <bucket>.<region>.digitaloceanspaces.com
      if (hostParts.length >= 4 && hostParts.slice(-2).join('.') === 'digitaloceanspaces.com') {
        if (!bucket) bucket = hostParts[0]
        if (!region) region = hostParts[1]
        endpoint = `${u.protocol}//${hostParts.slice(1).join('.')}`
      } else {
        endpoint = originUrl.replace(/\/+$/, '')
      }
    } catch {
      endpoint = originUrl.replace(/\/+$/, '')
    }
  }

  const enabled = Boolean(endpoint && bucket && accessKey && secretKey)
  return {
    enabled,
    originUrl,
    cdnUrl: cdnUrl.replace(/\/+$/, ''),
    endpoint,
    bucket,
    region: region || 'us-east-1',
    accessKey,
    secretKey,
  }
}

export function getConfig() {
  const port = Number(process.env.PORT || 5000)
  const isProduction = process.env.NODE_ENV === 'production'
  const livekitUrl = (process.env.LIVEKIT_URL || '').trim()
  const livekitApiKey = (process.env.LIVEKIT_API_KEY || '').trim()
  const livekitApiSecret = (process.env.LIVEKIT_API_SECRET || '').trim()
  const openrouterApiKey = (process.env.OPENROUTER_API_KEY || '').trim()
  const deepgramApiKey = (process.env.DEEPGRAM_API_KEY || '').trim()
  const elevenlabsApiKey = (process.env.ELEVENLABS_API_KEY || '').trim()
  const configuredSecret = (process.env.STORAGE_SIGNING_SECRET || '').trim()
  const hasStrongSecret = Boolean(configuredSecret && configuredSecret !== 'change-me-in-production' && configuredSecret !== 'cove-local-dev-secret')
  if (isProduction && !hasStrongSecret) {
    console.warn('[Security] STORAGE_SIGNING_SECRET is missing or default in production; using an ephemeral random secret.')
  }
  const storageSecret = hasStrongSecret ? configuredSecret : (livekitApiSecret || randomBytes(32).toString('hex'))

  return {
    port,
    isProduction,
    trustProxy: process.env.TRUST_PROXY === '1',
    allowDevAuth: !isProduction || process.env.ALLOW_DEV_AUTH === '1',
    frontendUrl: (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, ''),
    allowedOrigins: (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean),
    rateLimit: {
      enabled: process.env.DISABLE_RATE_LIMIT !== '1',
    },
    serverRoot,
    dataDir: resolve(serverRoot, 'data'),
    dbPath: process.env.COVE_DB_PATH || resolve(serverRoot, 'data', 'cove.sqlite'),
    publicApiUrl: (process.env.PUBLIC_API_URL || `http://localhost:${port}`).replace(/\/+$/, ''),
    storageSecret,
    openrouter: {
      enabled: Boolean(openrouterApiKey),
      apiKey: openrouterApiKey,
      baseUrl: (process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/+$/, ''),
      model: process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini',
    },
    livekit: {
      enabled: Boolean(livekitUrl && livekitApiKey && livekitApiSecret),
      voiceAgentReady: Boolean(
        livekitUrl && livekitApiKey && livekitApiSecret && openrouterApiKey && deepgramApiKey && elevenlabsApiKey
      ),
      url: livekitUrl,
      apiKey: livekitApiKey,
      apiSecret: livekitApiSecret,
      agentName: process.env.LIVEKIT_AGENT_NAME || 'cove-interviewer',
    },
    deepgram: {
      enabled: Boolean(deepgramApiKey),
      apiKey: deepgramApiKey,
    },
    elevenlabs: {
      enabled: Boolean(elevenlabsApiKey),
      apiKey: elevenlabsApiKey,
      voiceId: (process.env.ELEVENLABS_VOICE_ID || '').trim(),
    },
    spaces: parseSpacesConfig(),
    google: {
      enabled: Boolean((process.env.GOOGLE_CLIENT_ID || '').trim() && (process.env.GOOGLE_CLIENT_SECRET || '').trim()),
      clientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
      clientSecret: (process.env.GOOGLE_CLIENT_SECRET || '').trim(),
      redirectUri: (process.env.GOOGLE_REDIRECT_URI || `http://localhost:${port}/api/auth/google/callback`).trim(),
    },
    linkedin: {
      enabled: Boolean((process.env.LINKEDIN_CLIENT_ID || '').trim() && (process.env.LINKEDIN_CLIENT_SECRET || '').trim()),
      clientId: (process.env.LINKEDIN_CLIENT_ID || '').trim(),
      clientSecret: (process.env.LINKEDIN_CLIENT_SECRET || '').trim(),
      redirectUri: (process.env.LINKEDIN_REDIRECT_URI || `http://localhost:${port}/api/auth/linkedin/callback`).trim(),
    },
  }
}
