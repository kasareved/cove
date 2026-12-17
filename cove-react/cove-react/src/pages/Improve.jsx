import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Checklist from '../components/Checklist.jsx'
import { useResume } from '../context/ResumeContext.jsx'
import { callApi, DEMO } from '../lib/api.js'
import {
  PALETTES,
  parseResumeText,
  serializeResumeDoc,
  STUDIO_FONTS,
  TEMPLATES,
  toStyledWordHtml,
} from '../lib/resumeStudio.js'

function downloadBlob(filename, content, mime) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 500)
}

function RenderSectionBody({ body }) {
  const lines = String(body || '').split('\n')
  return (
    <div className="paper-body">
      {lines.map((line, i) => {
        const t = line.trim()
        if (!t) return <div key={i} className="paper-gap" />
        if (/^[-•*]\s+/.test(t)) {
          return (
            <div key={i} className="paper-bullet">
              <span aria-hidden="true">•</span>
              <span>{t.replace(/^[-•*]\s+/, '')}</span>
            </div>
          )
        }
        return <p key={i}>{t}</p>
      })}
    </div>
  )
}

const SIDEBAR_TITLES = /skills|toolkit|education|certifications|awards/i

export default function Improve() {
  const { file, resumeId, log, refreshHistory, user, setPendingAction } = useResume()
  const nav = useNavigate()
  const loc = useLocation()

  const [res, setRes] = useState(null)
  const [activeId, setActiveId] = useState('impact')
  const [docs, setDocs] = useState({})
  const [toolTab, setToolTab] = useState('templates') // templates | ai | blocks | style
  const [selectedSecId, setSelectedSecId] = useState(null)

  const [templateId, setTemplateId] = useState('classic')
  const [paletteId, setPaletteId] = useState('ocean')
  const [fontId, setFontId] = useState('times')
  const [fontSize, setFontSize] = useState(11)
  const [density, setDensity] = useState('balanced') // compact | balanced | airy
  const [zoom, setZoom] = useState(0.82)

  const [copied, setCopied] = useState(false)
  const [saveNote, setSaveNote] = useState('')
  const printedPending = useRef(false)
  const cacheKey = `cove_studio_${resumeId || file?.name || 'draft'}`

  useEffect(() => {
    let live = true
    callApi('/api/resume/improve', DEMO.improve, resumeId || file).then(({ data, demo }) => {
      if (!live) return
      const pre = Array.isArray(data.preImproved) && data.preImproved.length ? data.preImproved : DEMO.improve.preImproved
      const initialDocs = {}
      pre.forEach(d => {
        initialDocs[d.id] = parseResumeText(d.content)
      })

      let initialActive =
        data.savedDraft?.active_id && initialDocs[data.savedDraft.active_id] ? data.savedDraft.active_id : pre[0].id
      if (data.savedDraft?.content) {
        initialDocs[initialActive] = parseResumeText(data.savedDraft.content)
      }

      try {
        const cached = sessionStorage.getItem(cacheKey)
        if (cached) {
          const parsed = JSON.parse(cached)
          if (parsed?.docs) Object.assign(initialDocs, parsed.docs)
          if (parsed?.activeId && initialDocs[parsed.activeId]) initialActive = parsed.activeId
          if (parsed?.templateId) setTemplateId(parsed.templateId)
          if (parsed?.paletteId) setPaletteId(parsed.paletteId)
          if (parsed?.fontId) setFontId(parsed.fontId)
          if (parsed?.fontSize) setFontSize(parsed.fontSize)
          if (parsed?.density) setDensity(parsed.density)
        }
      } catch {
        // Ignore sessionStorage parse errors
      }

      setRes({ ...data, preImproved: pre, demo })
      setDocs(initialDocs)
      setActiveId(initialActive)
      setSelectedSecId(initialDocs[initialActive]?.sections?.[0]?.id || null)
      log('Opened Resume Studio')
      void refreshHistory()
    })
    return () => { live = false }
  }, [file, resumeId, cacheKey, log, refreshHistory])

  useEffect(() => {
    if (!res || !Object.keys(docs).length) return
    try {
      sessionStorage.setItem(
        cacheKey,
        JSON.stringify({ activeId, docs, templateId, paletteId, fontId, fontSize, density })
      )
    } catch {
      // Ignore quota errors
    }
  }, [res, activeId, docs, templateId, paletteId, fontId, fontSize, density, cacheKey])

  useEffect(() => {
    if (!res || printedPending.current || !loc.state?.autoExportPdf || !user) return
    printedPending.current = true
    setTimeout(() => window.print(), 220)
  }, [res, loc.state, user])

  const preList = res?.preImproved || []
  const doc = docs[activeId] || { name: '', contact: '', sections: [] }
  const serializedText = useMemo(() => serializeResumeDoc(doc), [doc])
  const wordCount = useMemo(() => serializedText.trim().split(/\s+/).filter(Boolean).length, [serializedText])
  const baseName = useMemo(() => (file?.name || 'resume').replace(/\.[^.]+$/, '') + '-improved', [file])

  const palette = useMemo(() => PALETTES.find(p => p.id === paletteId) || PALETTES[0], [paletteId])
  const font = useMemo(() => STUDIO_FONTS.find(f => f.id === fontId) || STUDIO_FONTS[0], [fontId])

  const updateDoc = updater => {
    setDocs(prev => {
      const curr = prev[activeId] || { name: '', contact: '', sections: [] }
      return { ...prev, [activeId]: typeof updater === 'function' ? updater(curr) : updater }
    })
    setSaveNote('')
  }

  const updateSection = (secId, patch) => {
    updateDoc(curr => ({
      ...curr,
      sections: curr.sections.map(s => (s.id === secId ? { ...s, ...patch } : s)),
    }))
  }

  const moveSection = (idx, dir) => {
    updateDoc(curr => {
      const next = [...curr.sections]
      const target = idx + dir
      if (target < 0 || target >= next.length) return curr
      ;[next[idx], next[target]] = [next[target], next[idx]]
      return { ...curr, sections: next }
    })
  }

  const addSection = () => {
    const id = `sec-${Date.now()}`
    updateDoc(curr => ({
      ...curr,
      sections: [...curr.sections, { id, title: 'PROJECTS', body: '- Built a high-impact feature with measurable results' }],
    }))
    setSelectedSecId(id)
  }

  const removeSection = secId => {
    updateDoc(curr => ({
      ...curr,
      sections: curr.sections.filter(s => s.id !== secId),
    }))
  }

  const applyTipToDraft = tip => {
    const currText = serializeResumeDoc(doc)
    let nextText = currText
    if (tip.b && currText.toLowerCase().includes(tip.b.toLowerCase())) {
      const idx = currText.toLowerCase().indexOf(tip.b.toLowerCase())
      nextText = currText.slice(0, idx) + tip.a + currText.slice(idx + tip.b.length)
      updateDoc(parseResumeText(nextText))
    } else {
      updateDoc(curr => {
        const expIdx = curr.sections.findIndex(s => /experience|projects|work/i.test(s.title))
        const targetIdx = expIdx >= 0 ? expIdx : 0
        const nextSecs = curr.sections.map((s, i) =>
          i === targetIdx && !s.body.includes(tip.a)
            ? { ...s, body: `${s.body ? s.body + '\n' : ''}- ${tip.a}` }
            : s
        )
        return { ...curr, sections: nextSecs }
      })
    }
    setSaveNote(`Applied "${tip.t}"`)
  }

  const resetCurrentDraft = () => {
    const original = preList.find(d => d.id === activeId)
    if (!original) return
    const parsed = parseResumeText(original.content)
    updateDoc(parsed)
    setSelectedSecId(parsed.sections[0]?.id || null)
    setSaveNote('Reset to Cove draft')
  }

  const saveDraftToServer = async () => {
    if (!resumeId) {
      setSaveNote('Saved locally in studio')
      return
    }
    try {
      const r = await fetch(`/api/resumes/${resumeId}/draft`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activeId, content: serializedText }),
      })
      if (!r.ok) throw new Error('Save failed')
      setSaveNote('Saved draft')
    } catch {
      setSaveNote('Saved locally (server offline)')
    }
  }

  const copyDraft = async () => {
    try {
      await navigator.clipboard.writeText(serializedText)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setSaveNote('Clipboard blocked')
    }
  }

  const exportPdf = () => {
    if (!user) {
      const pending = {
        returnTo: '/improve',
        action: 'export-pdf',
        message: 'Sign in with Email or LinkedIn to export your resume as PDF.',
      }
      setPendingAction(pending)
      nav('/login', { state: pending })
      return
    }
    window.print()
  }

  const sidebarSections = doc.sections.filter(s => SIDEBAR_TITLES.test(s.title))
  const mainSections = doc.sections.filter(s => !SIDEBAR_TITLES.test(s.title))

  const padX = density === 'compact' ? '34px' : density === 'airy' ? '52px' : '44px'
  const padY = density === 'compact' ? '28px' : density === 'airy' ? '48px' : '38px'
  const paperStyle = {
    '--p-primary': palette.primary,
    '--p-accent': palette.accent,
    '--p-tint': palette.tint,
    '--p-font': font.css,
    '--p-size': `${fontSize}pt`,
    '--p-px': padX,
    '--p-py': padY,
    '--p-gap': density === 'compact' ? '10px' : density === 'airy' ? '18px' : '14px',
  }

  const renderPaper = (isPrint = false) => (
    <article
      className={`paper tpl-${templateId}`}
      style={{
        ...paperStyle,
        ...(isPrint ? {} : { transform: `scale(${zoom})`, transformOrigin: 'top center' }),
      }}
      aria-label={isPrint ? 'Printable resume' : 'Live resume design canvas'}
    >
      <header className="paper-head">
        <h1>{doc.name || 'Candidate Name'}</h1>
        {doc.contact && <p className="paper-contact">{doc.contact}</p>}
      </header>

      {templateId === 'sidebar' && sidebarSections.length > 0 && mainSections.length > 0 ? (
        <div className="paper-cols">
          <aside className="paper-side">
            {sidebarSections.map(sec => (
              <section
                key={sec.id}
                className={'paper-sec' + (!isPrint && selectedSecId === sec.id ? ' sel' : '')}
                onClick={() => { if (!isPrint) { setSelectedSecId(sec.id); setToolTab('blocks') } }}
              >
                <h3>{sec.title}</h3>
                <RenderSectionBody body={sec.body} />
              </section>
            ))}
          </aside>
          <div className="paper-main">
            {mainSections.map(sec => (
              <section
                key={sec.id}
                className={'paper-sec' + (!isPrint && selectedSecId === sec.id ? ' sel' : '')}
                onClick={() => { if (!isPrint) { setSelectedSecId(sec.id); setToolTab('blocks') } }}
              >
                <h3>{sec.title}</h3>
                <RenderSectionBody body={sec.body} />
              </section>
            ))}
          </div>
        </div>
      ) : (
        <div className="paper-flow">
          {doc.sections.map(sec => (
            <section
              key={sec.id}
              className={'paper-sec' + (!isPrint && selectedSecId === sec.id ? ' sel' : '')}
              onClick={() => { if (!isPrint) { setSelectedSecId(sec.id); setToolTab('blocks') } }}
            >
              <h3>{sec.title}</h3>
              <RenderSectionBody body={sec.body} />
            </section>
          ))}
        </div>
      )}
    </article>
  )

  return (
    <section className="view on" id="improve">
      <div className="studio glass">
        <div className="studio-bar">
          <div className="studio-title">
            <h2>Resume Studio</h2>
            <span className="badge">{wordCount} words</span>
            {saveNote && <span className="note" style={{ margin: 0 }}>{saveNote}</span>}
          </div>
          <div className="studio-actions">
            <div className="zoom-ctl" aria-label="Canvas zoom">
              {[0.7, 0.82, 0.95].map(z => (
                <button key={z} type="button" className={zoom === z ? 'on' : ''} onClick={() => setZoom(z)}>
                  {Math.round(z * 100)}%
                </button>
              ))}
            </div>
            <button type="button" className="b" onClick={() => void saveDraftToServer()}>Save</button>
            <button type="button" className="b" onClick={() => void copyDraft()}>{copied ? 'Copied!' : 'Copy'}</button>
            <button type="button" className="b" onClick={() => downloadBlob(`${baseName}.txt`, serializedText, 'text/plain;charset=utf-8')}>.txt</button>
            <button type="button" className="b" onClick={() => downloadBlob(`${baseName}.md`, serializedText, 'text/markdown;charset=utf-8')}>.md</button>
            <button type="button" className="b" onClick={() => downloadBlob(`${baseName}.doc`, toStyledWordHtml(doc, { palette, font }), 'application/msword')}>.doc</button>
            <button type="button" className="b p" onClick={exportPdf}>Export PDF</button>
            <button type="button" className="b" onClick={() => nav('/setup')}>Interview →</button>
          </div>
        </div>

        {!res && <p className="note" style={{ padding: 20 }}>Preparing Resume Studio &amp; two pre-improved drafts…</p>}

        {res && (
          <div className="studio-body">
            <aside className="studio-rail">
              <div className="rail-tabs" role="tablist" aria-label="Studio tools">
                {[
                  ['templates', 'Templates'],
                  ['ai', 'Cove AI'],
                  ['blocks', 'Edit'],
                  ['style', 'Style'],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={toolTab === id}
                    className={toolTab === id ? 'on' : ''}
                    onClick={() => setToolTab(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="rail-pane">
                {toolTab === 'templates' && (
                  <>
                    <span className="lbl">Cove pre-improved drafts (2 versions)</span>
                    <div className="draft-stack">
                      {preList.map((d, idx) => (
                        <button
                          key={d.id}
                          type="button"
                          className={'draft-tab' + (activeId === d.id ? ' on' : '')}
                          onClick={() => { setActiveId(d.id); setSaveNote('') }}
                        >
                          <b>Draft {idx + 1}: {d.title}</b>
                          <span>{d.tagline}</span>
                        </button>
                      ))}
                    </div>

                    <span className="lbl" style={{ marginTop: 14 }}>Visual templates</span>
                    <div className="tpl-grid">
                      {TEMPLATES.map(t => (
                        <button
                          key={t.id}
                          type="button"
                          className={'tpl-card' + (templateId === t.id ? ' on' : '')}
                          onClick={() => setTemplateId(t.id)}
                        >
                          <div className={`tpl-thumb mini-${t.id}`} aria-hidden="true">
                            <i />
                            <b />
                            <span />
                          </div>
                          <b>{t.name}</b>
                          <small>{t.desc}</small>
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {toolTab === 'ai' && (
                  <>
                    <p className="note" style={{ marginTop: 0 }}>{res.summary}</p>
                    <Checklist items={res.tips} rich countLabel="edits done" onApply={applyTipToDraft} />
                    {res.demo && <p className="note">Demo suggestions. Connect backend for live resume analysis.</p>}
                  </>
                )}

                {toolTab === 'blocks' && (
                  <>
                    <div className="editor-meta">
                      <span>Click any block on the paper or edit below</span>
                      <button type="button" className="link-btn" onClick={resetCurrentDraft}>Reset draft</button>
                    </div>
                    <label className="lbl" htmlFor="st-name">Full name</label>
                    <input
                      id="st-name"
                      className="fld"
                      value={doc.name}
                      onChange={e => updateDoc(curr => ({ ...curr, name: e.target.value }))}
                    />
                    <label className="lbl" htmlFor="st-contact" style={{ marginTop: 8 }}>Contact / Links</label>
                    <input
                      id="st-contact"
                      className="fld"
                      value={doc.contact}
                      onChange={e => updateDoc(curr => ({ ...curr, contact: e.target.value }))}
                    />

                    <div className="sec-head-row">
                      <span className="lbl" style={{ margin: 0 }}>Sections</span>
                      <button type="button" className="link-btn" onClick={addSection}>+ Add section</button>
                    </div>

                    <div className="block-list">
                      {doc.sections.map((sec, idx) => (
                        <div key={sec.id} className={'block-item' + (selectedSecId === sec.id ? ' sel' : '')}>
                          <div className="block-top">
                            <input
                              className="block-title-in"
                              aria-label="Section title"
                              value={sec.title}
                              onFocus={() => setSelectedSecId(sec.id)}
                              onChange={e => updateSection(sec.id, { title: e.target.value })}
                            />
                            <div className="block-btns">
                              <button type="button" title="Move up" disabled={idx === 0} onClick={() => moveSection(idx, -1)}>↑</button>
                              <button type="button" title="Move down" disabled={idx === doc.sections.length - 1} onClick={() => moveSection(idx, 1)}>↓</button>
                              <button type="button" title="Remove section" onClick={() => removeSection(sec.id)}>×</button>
                            </div>
                          </div>
                          <textarea
                            className="block-body-in"
                            aria-label={`${sec.title} content`}
                            rows={selectedSecId === sec.id ? 5 : 3}
                            value={sec.body}
                            onFocus={() => setSelectedSecId(sec.id)}
                            onChange={e => updateSection(sec.id, { body: e.target.value })}
                          />
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {toolTab === 'style' && (
                  <>
                    <span className="lbl">Color palette</span>
                    <div className="swatch-row">
                      {PALETTES.map(p => (
                        <button
                          key={p.id}
                          type="button"
                          title={p.name}
                          className={'swatch' + (paletteId === p.id ? ' on' : '')}
                          style={{ background: `linear-gradient(135deg, ${p.primary} 50%, ${p.accent} 50%)` }}
                          onClick={() => setPaletteId(p.id)}
                        />
                      ))}
                    </div>

                    <span className="lbl" style={{ marginTop: 14 }}>Typography</span>
                    <div className="font-list">
                      {STUDIO_FONTS.map(f => (
                        <button
                          key={f.id}
                          type="button"
                          className={'font-opt' + (fontId === f.id ? ' on' : '')}
                          style={{ fontFamily: f.css }}
                          onClick={() => setFontId(f.id)}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    <label className="lbl" htmlFor="st-size" style={{ marginTop: 14 }}>
                      Font size: {fontSize} pt
                    </label>
                    <input
                      id="st-size"
                      type="range"
                      min="9.5"
                      max="13"
                      step="0.5"
                      value={fontSize}
                      onChange={e => setFontSize(Number(e.target.value))}
                      style={{ width: '100%' }}
                    />

                    <span className="lbl" style={{ marginTop: 14 }}>Spacing</span>
                    <div className="seg compact">
                      {['compact', 'balanced', 'airy'].map(d => (
                        <button key={d} type="button" aria-checked={density === d} onClick={() => setDensity(d)}>
                          {d.charAt(0).toUpperCase() + d.slice(1)}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </aside>

            <div className="studio-stage">
              <div className="paper-wrap" style={{ height: `${Math.round(1123 * zoom)}px` }}>
                {renderPaper(false)}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="print-sheet" aria-hidden="true">
        {renderPaper(true)}
      </div>
    </section>
  )
}
