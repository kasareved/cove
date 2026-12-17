import { createHmac, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { basename, resolve, sep } from 'node:path'
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

function sanitizeKey(key) {
  return String(key)
    .replace(/\\/g, '/')
    .replace(/\.\.+/g, '')
    .replace(/^\/+/, '')
}

function sanitizeFilename(name) {
  return basename(String(name || 'resume.pdf')).replace(/[^a-zA-Z0-9._-]/g, '_')
}

export function createStorageService(config) {
  const localRoot = resolve(config.dataDir, 'uploads')
  mkdirSync(localRoot, { recursive: true })

  let s3 = null
  if (config.spaces.enabled) {
    s3 = new S3Client({
      region: config.spaces.region,
      endpoint: config.spaces.endpoint,
      forcePathStyle: false,
      credentials: {
        accessKeyId: config.spaces.accessKey,
        secretAccessKey: config.spaces.secretKey,
      },
    })
  }

  function signLocalToken(key, action, exp) {
    return createHmac('sha256', config.storageSecret)
      .update(`${action}:${key}:${exp}`)
      .digest('hex')
  }

  function verifyLocalToken(key, action, exp, sig) {
    const numExp = Number(exp)
    if (!Number.isFinite(numExp) || Date.now() > numExp) return false
    const expected = Buffer.from(signLocalToken(key, action, numExp))
    const actual = Buffer.from(String(sig || ''))
    return expected.length === actual.length && timingSafeEqual(expected, actual)
  }

  function resolveLocalPath(key) {
    const clean = sanitizeKey(key)
    const full = resolve(localRoot, clean)
    if (full !== localRoot && !full.startsWith(localRoot + sep)) {
      throw new Error('Invalid storage key')
    }
    return full
  }

  return {
    mode: s3 ? 'do-spaces' : 'local',

    makeKey(resumeId, filename) {
      return `resumes/${resumeId}-${sanitizeFilename(filename)}`
    },

    async createPresignedUpload({ key, contentType }) {
      const cleanKey = sanitizeKey(key)
      if (s3) {
        const cmd = new PutObjectCommand({
          Bucket: config.spaces.bucket,
          Key: cleanKey,
          ContentType: contentType || 'application/octet-stream',
        })
        const uploadUrl = await getSignedUrl(s3, cmd, { expiresIn: 900 })
        const publicBase = config.spaces.cdnUrl || config.spaces.originUrl
        return {
          mode: 'do-spaces',
          key: cleanKey,
          uploadUrl,
          publicUrl: publicBase ? `${publicBase}/${cleanKey}` : uploadUrl.split('?')[0],
          headers: { 'Content-Type': contentType || 'application/octet-stream' },
        }
      }

      const exp = Date.now() + 15 * 60 * 1000
      const sig = signLocalToken(cleanKey, 'put', exp)
      const getSig = signLocalToken(cleanKey, 'get', exp + 24 * 60 * 60 * 1000)
      const encodedKey = encodeURIComponent(cleanKey)
      return {
        mode: 'local',
        key: cleanKey,
        uploadUrl: `/api/storage/upload/${encodedKey}?exp=${exp}&sig=${sig}`,
        publicUrl: `/api/storage/file/${encodedKey}?exp=${exp + 24 * 60 * 60 * 1000}&sig=${getSig}`,
        headers: { 'Content-Type': contentType || 'application/octet-stream' },
      }
    },

    async saveDirect(key, buffer) {
      const cleanKey = sanitizeKey(key)
      if (s3) {
        await s3.send(
          new PutObjectCommand({
            Bucket: config.spaces.bucket,
            Key: cleanKey,
            Body: buffer,
          })
        )
        const publicBase = config.spaces.cdnUrl || config.spaces.originUrl
        return publicBase ? `${publicBase}/${cleanKey}` : cleanKey
      }

      const filePath = resolveLocalPath(cleanKey)
      mkdirSync(resolve(filePath, '..'), { recursive: true })
      await writeFile(filePath, buffer)
      const exp = Date.now() + 24 * 60 * 60 * 1000
      const sig = signLocalToken(cleanKey, 'get', exp)
      return `/api/storage/file/${encodeURIComponent(cleanKey)}?exp=${exp}&sig=${sig}`
    },

    async saveLocalSigned({ key, exp, sig, buffer }) {
      const cleanKey = sanitizeKey(key)
      if (!verifyLocalToken(cleanKey, 'put', exp, sig)) {
        const err = new Error('Invalid or expired upload signature')
        err.status = 403
        throw err
      }
      const filePath = resolveLocalPath(cleanKey)
      mkdirSync(resolve(filePath, '..'), { recursive: true })
      await writeFile(filePath, buffer)
      return { key: cleanKey, size: buffer.length }
    },

    async readLocalSigned({ key, exp, sig }) {
      const cleanKey = sanitizeKey(key)
      if (!sig || !verifyLocalToken(cleanKey, 'get', exp, sig)) {
        const err = new Error('Invalid or expired download signature')
        err.status = 403
        throw err
      }
      const filePath = resolveLocalPath(cleanKey)
      if (!existsSync(filePath)) {
        const err = new Error('Stored object not found')
        err.status = 404
        throw err
      }
      return readFile(filePath)
    },

    async getObjectBuffer(key) {
      const cleanKey = sanitizeKey(key)
      if (s3) {
        const out = await s3.send(
          new GetObjectCommand({
            Bucket: config.spaces.bucket,
            Key: cleanKey,
          })
        )
        const chunks = []
        for await (const chunk of out.Body) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
        }
        return Buffer.concat(chunks)
      }

      const filePath = resolveLocalPath(cleanKey)
      if (!existsSync(filePath)) {
        const err = new Error('Uploaded file not found in storage')
        err.status = 404
        throw err
      }
      return readFile(filePath)
    },
  }
}
