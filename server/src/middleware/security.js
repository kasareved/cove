const DEFAULT_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
]

export function getAllowedOrigins(config) {
  const set = new Set(DEFAULT_ORIGINS)
  if (config?.publicApiUrl) {
    try {
      set.add(new URL(config.publicApiUrl).origin)
    } catch {
      // Ignore invalid URL
    }
  }
  if (config?.frontendUrl) {
    try {
      set.add(new URL(config.frontendUrl).origin)
    } catch {
      // Ignore invalid URL
    }
  }
  for (const raw of config?.allowedOrigins || []) {
    try {
      set.add(new URL(raw).origin)
    } catch {
      // Ignore invalid URL
    }
  }
  return set
}

export function sanitizeOrigin(candidate, config) {
  const fallback = config?.frontendUrl || 'http://localhost:5173'
  if (!candidate) return fallback
  try {
    const parsed = new URL(String(candidate))
    const allowed = getAllowedOrigins(config)
    return allowed.has(parsed.origin) ? parsed.origin : fallback
  } catch {
    return fallback
  }
}

export function sanitizeReturnTo(value) {
  const raw = String(value || '').trim()
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) {
    return '/'
  }
  return raw.slice(0, 256)
}

export function isSafeHttpUrl(value) {
  if (value === null || value === undefined || value === '') return true
  try {
    const u = new URL(String(value).trim())
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch {
    return false
  }
}

export function isSafeAvatarUrl(value) {
  if (value === null || value === undefined || value === '') return true
  const raw = String(value).trim()
  if (raw.length > 500_000) return false
  if (/^https?:\/\//i.test(raw)) return isSafeHttpUrl(raw)
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(raw)) return true
  if (/^data:image\/svg\+xml(;utf8)?,/i.test(raw)) {
    let decoded = raw
    try {
      decoded = decodeURIComponent(raw)
    } catch {
      return false
    }
    if (/<\s*script|on[a-z]+\s*=|javascript:|<\s*foreignObject/i.test(decoded)) {
      return false
    }
    return true
  }
  return false
}

export function createSecurityHeaders(config) {
  return function securityHeaders(req, res, next) {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site')
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
    if (config?.isProduction || req.secure || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
    }
    next()
  }
}

export function createRateLimiter({ windowMs, max, keyPrefix = 'global', enabled = true }) {
  const buckets = new Map()

  return function rateLimit(req, res, next) {
    if (!enabled) return next()

    const now = Date.now()
    const ip = req.ip || req.socket?.remoteAddress || 'unknown'
    const key = `${keyPrefix}:${ip}`
    let entry = buckets.get(key)

    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs }
      buckets.set(key, entry)
    }

    entry.count += 1

    // Bound memory growth lazily without keeping open timers in tests
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) {
        if (now >= v.resetAt) buckets.delete(k)
      }
    }

    if (entry.count > max) {
      const retrySec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000))
      res.setHeader('Retry-After', String(retrySec))
      return res.status(429).json({ error: 'Too many requests. Please try again shortly.' })
    }

    next()
  }
}
