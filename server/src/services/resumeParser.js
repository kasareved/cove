import mammoth from 'mammoth'
import pdfParse from 'pdf-parse/lib/pdf-parse.js'

function cleanText(raw) {
  return String(raw || '')
    .replace(/\r\n/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export async function extractResumeText(buffer, filename = '', contentType = '') {
  const lower = String(filename).toLowerCase()
  const mime = String(contentType).toLowerCase()

  if (!buffer || !buffer.length) return ''

  if (lower.endsWith('.pdf') || mime.includes('pdf')) {
    try {
      const parsed = await pdfParse(buffer)
      const text = cleanText(parsed.text)
      if (text) return text
    } catch {
      // Fall through to plain-text recovery for malformed or text-like uploads
    }
  }

  if (lower.endsWith('.docx') || mime.includes('wordprocessingml')) {
    try {
      const result = await mammoth.extractRawText({ buffer })
      const text = cleanText(result.value)
      if (text) return text
    } catch {
      // Fall through
    }
  }

  if (lower.endsWith('.doc') || mime.includes('msword')) {
    // Legacy binary .doc: extract printable ASCII/UTF-8 runs as best-effort fallback
    const asciiRuns = buffer
      .toString('latin1')
      .match(/[A-Za-z0-9@.,:;!?/()\-+'& \n]{4,}/g)
    const text = cleanText((asciiRuns || []).join('\n'))
    if (text) return text
  }

  return cleanText(buffer.toString('utf8'))
}
