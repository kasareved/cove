import { useState } from 'react'

export default function Checklist({ items, rich, countLabel, onApply }) {
  const [on, setOn] = useState({})
  const done = Object.values(on).filter(Boolean).length
  const total = items.length || 1

  const handleApply = (e, item, i) => {
    e.preventDefault()
    e.stopPropagation()
    setOn(prev => ({ ...prev, [i]: true }))
    onApply?.(item, i)
  }

  return (
    <>
      <div className="bar"><i style={{ width: (done / total) * 100 + '%' }} /></div>
      {countLabel && <p className="note">{done} of {items.length} {countLabel}</p>}
      <div>
        {items.map((x, i) => (
          <label key={i} className={'ck' + (on[i] ? ' done' : '')}>
            <input type="checkbox" checked={!!on[i]} onChange={e => setOn({ ...on, [i]: e.target.checked })} />
            <span style={{ flex: 1 }}>
              {rich ? (
                <>
                  {x.t}
                  <em className="ba">
                    Before: {x.b}
                    <br />
                    After: {x.a}
                    {x.reason && <><br />Why: {x.reason}</>}
                  </em>
                  {onApply && x.a && (
                    <button type="button" className="apply-btn" onClick={e => handleApply(e, x, i)}>
                      {on[i] ? 'Applied' : 'Apply to draft'}
                    </button>
                  )}
                </>
              ) : (
                x
              )}
            </span>
          </label>
        ))}
      </div>
    </>
  )
}
