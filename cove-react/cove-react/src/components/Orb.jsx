import { useEffect, useRef } from 'react'

const BLOBS = [['#7ff0ff', .9, 1.1], ['#4aa8ff', 1.3, .8], ['#a78bfa', 1.7, 1.3], ['#ffffff', 2.1, .6]]

// mode.current: 'idle' | 'speak' | 'listen'. level.current(): mic volume 0..1
export default function Orb({ mode, level }) {
  const ref = useRef(null)
  useEffect(() => {
    const c = ref.current, x = c.getContext('2d')
    let T = 0, amp = 0, raf
    const size = () => { const d = devicePixelRatio || 1; c.width = c.height = c.clientWidth * d; x.setTransform(d, 0, 0, d, 0, 0) }
    const frame = () => {
      const w = c.clientWidth, m = w / 2
      T += .016
      const tgt = mode.current === 'speak' ? .45 + .3 * Math.sin(T * 9) * Math.sin(T * 3.1) + .15 * Math.sin(T * 17)
        : mode.current === 'listen' ? level.current() : .08 + .04 * Math.sin(T * 1.5)
      amp += (Math.max(0, tgt) - amp) * .12
      x.clearRect(0, 0, w, w)
      x.globalCompositeOperation = 'lighter'
      BLOBS.forEach(([col, sp, ph], k) => {
        const R = w * (.27 + .04 * amp), g = x.createRadialGradient(m, m, R * .1, m, m, R * 1.25)
        g.addColorStop(0, col + 'cc'); g.addColorStop(1, col + '00')
        x.fillStyle = g; x.beginPath()
        for (let i = 0; i <= 90; i++) {
          const a = i / 90 * 6.2832
          const r = R * (1 + (.07 + amp * .35) * Math.sin(a * (k + 2) + T * sp * 2 + ph * k) + (.03 + amp * .15) * Math.sin(a * (k + 4) - T * sp * 3))
          const px = m + Math.cos(a) * r, py = m + Math.sin(a) * r
          i ? x.lineTo(px, py) : x.moveTo(px, py)
        }
        x.fill()
      })
      x.globalCompositeOperation = 'source-over'
      raf = requestAnimationFrame(frame)
    }
    size(); frame()
    addEventListener('resize', size)
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', size) }
  }, [mode, level])
  return <canvas id="orb" ref={ref} aria-label="AI interviewer" />
}
