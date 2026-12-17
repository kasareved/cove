export const TEMPLATES = [
  { id: 'classic', name: 'Classic Editorial', desc: 'Timeless serif headings with crisp dividers' },
  { id: 'executive', name: 'Executive Banner', desc: 'Bold colored header block & clean sections' },
  { id: 'sidebar', name: 'Modern Sidebar', desc: 'Two-column layout with skills sidebar' },
  { id: 'minimal', name: 'Swiss Minimal', desc: 'Open whitespace & sharp typographic grid' },
]

export const PALETTES = [
  { id: 'ocean', name: 'Cove Teal', primary: '#0b3a4a', accent: '#0e7fa3', tint: '#edf8fa' },
  { id: 'navy', name: 'Midnight Navy', primary: '#14213d', accent: '#2563eb', tint: '#eff6ff' },
  { id: 'charcoal', name: 'Editorial Ink', primary: '#18181b', accent: '#52525b', tint: '#f4f4f5' },
  { id: 'forest', name: 'Forest Pine', primary: '#14362b', accent: '#15803d', tint: '#ecfdf5' },
  { id: 'burgundy', name: 'Burgundy', primary: '#4c1121', accent: '#9f1239', tint: '#fff1f2' },
  { id: 'indigo', name: 'Royal Indigo', primary: '#1e1b4b', accent: '#4f46e5', tint: '#eef2ff' },
]

export const STUDIO_FONTS = [
  { id: 'times', label: 'Times New Roman', css: '"Times New Roman", Times, Georgia, serif' },
  { id: 'georgia', label: 'Georgia Serif', css: 'Georgia, "Times New Roman", serif' },
  { id: 'jakarta', label: 'Plus Jakarta Sans', css: '"Plus Jakarta Sans", "Inter", system-ui, sans-serif' },
  { id: 'garamond', label: 'Garamond Classic', css: 'Garamond, "Times New Roman", serif' },
]

const KNOWN_HEADINGS = new Set([
  'SUMMARY',
  'PROFILE',
  'OBJECTIVE',
  'CORE SKILLS',
  'SKILLS',
  'TECHNICAL SKILLS',
  'TECHNICAL TOOLKIT',
  'EXPERIENCE',
  'EXPERIENCE & KEY PROJECTS',
  'WORK EXPERIENCE',
  'SELECTED WORK & EXPERIENCE',
  'PROJECTS',
  'KEY PROJECTS',
  'EDUCATION',
  'CERTIFICATIONS',
  'ACHIEVEMENTS',
  'AWARDS',
])

function isHeadingLine(line) {
  const clean = line.replace(/[:#]/g, '').trim()
  if (!clean || clean.length > 48) return false
  if (KNOWN_HEADINGS.has(clean.toUpperCase())) return true
  return /^[A-Z0-9 &/+-]{3,42}$/.test(clean) && !/@/.test(clean)
}

export function parseResumeText(rawText) {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n')
  const nonEmpty = lines.map(l => l.trim()).filter(Boolean)
  const name = nonEmpty[0] && !isHeadingLine(nonEmpty[0]) ? nonEmpty[0] : 'Candidate Name'
  let startIdx = 0
  if (nonEmpty[0] === name) startIdx = 1

  let contact = ''
  if (nonEmpty[startIdx] && !isHeadingLine(nonEmpty[startIdx]) && nonEmpty[startIdx].length < 120) {
    contact = nonEmpty[startIdx]
    startIdx += 1
  }

  const sections = []
  let current = null

  // Walk original lines after header/contact to preserve blank-line formatting inside sections
  let skipped = 0
  for (const raw of lines) {
    const t = raw.trim()
    if (skipped < startIdx) {
      if (t) skipped += 1
      continue
    }
    if (isHeadingLine(t)) {
      if (current) sections.push(current)
      current = {
        id: `sec-${sections.length}-${t.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        title: t.replace(/^#+\s*/, '').replace(/:$/, ''),
        lines: [],
      }
    } else {
      if (!current && !t) continue
      if (!current) {
        current = { id: 'sec-0-summary', title: 'SUMMARY', lines: [] }
      }
      current.lines.push(raw)
    }
  }
  if (current) sections.push(current)

  if (!sections.length) {
    sections.push({
      id: 'sec-0-summary',
      title: 'SUMMARY',
      lines: ['Results-driven professional focused on measurable impact.'],
    })
  }

  return {
    name,
    contact,
    sections: sections.map(s => ({
      id: s.id,
      title: s.title,
      body: s.lines.join('\n').trim(),
    })),
  }
}

export function serializeResumeDoc(doc) {
  if (!doc) return ''
  const parts = []
  if (doc.name) parts.push(doc.name.trim())
  if (doc.contact) parts.push(doc.contact.trim())
  for (const sec of doc.sections || []) {
    if (!sec.title && !sec.body) continue
    parts.push('')
    if (sec.title) parts.push(sec.title.trim().toUpperCase())
    if (sec.body) parts.push(sec.body.trim())
  }
  return parts.join('\n').trim()
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export function toStyledWordHtml(doc, { palette, font }) {
  const sectionHtml = (doc.sections || [])
    .map(sec => {
      const bodyLines = String(sec.body || '')
        .split('\n')
        .map(line => {
          const t = line.trim()
          if (!t) return ''
          if (/^[-•*]\s+/.test(t)) {
            return `<p style="margin:3px 0 3px 16px">• ${escapeHtml(t.replace(/^[-•*]\s+/, ''))}</p>`
          }
          return `<p style="margin:4px 0">${escapeHtml(t)}</p>`
        })
        .join('')
      return `<h2 style="font-size:12pt;letter-spacing:.06em;color:${palette.accent};border-bottom:1px solid ${palette.accent};padding-bottom:3px;margin:14px 0 6px">${escapeHtml(sec.title)}</h2>${bodyLines}`
    })
    .join('')

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(doc.name)}</title></head><body style="font-family:${font.css};font-size:11pt;line-height:1.45;color:#111;max-width:760px;margin:28px auto"><h1 style="margin:0;font-size:22pt;color:${palette.primary}">${escapeHtml(doc.name)}</h1><p style="margin:4px 0 12px;color:#475569;font-size:10pt">${escapeHtml(doc.contact)}</p>${sectionHtml}</body></html>`
}
