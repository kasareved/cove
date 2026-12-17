import { useEffect, useRef } from 'react'

const CELL = 7;
function rnd(s){return()=>(s=(s*16807)%2147483647)/2147483647}
function mkIsland(seed,r){
  const R=rnd(seed),n=r*2+6,oc=document.createElement('canvas');
  oc.width=oc.height=n*CELL+CELL*4;const o=oc.getContext('2d');
  const lobes=[...Array(4)].map(()=>({a:R()*6.28,d:R()*r*.5,s:r*(.35+R()*.3)}));
  const pal=['#8a7a3c','#a08c46','#c9b36a','#6f7f4a','#e9e2c4'];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const px=x-n/2,py=y-n/2;let inside=Math.hypot(px,py)<r*.55;
    for(const l of lobes){if(Math.hypot(px-Math.cos(l.a)*l.d,py-Math.sin(l.a)*l.d)<l.s)inside=true}
    if(!inside)continue;
    o.fillStyle='rgba(8,70,100,.28)';o.fillRect(x*CELL+CELL*2,y*CELL+CELL*2,CELL,CELL);
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const px=x-n/2,py=y-n/2;let inside=Math.hypot(px,py)<r*.55;
    for(const l of lobes){if(Math.hypot(px-Math.cos(l.a)*l.d,py-Math.sin(l.a)*l.d)<l.s)inside=true}
    if(!inside)continue;
    o.fillStyle=pal[Math.floor(R()*pal.length)];
    o.fillRect(x*CELL,y*CELL,CELL-1,CELL-1);
  }
  return oc;
}

const SPEC = [[.1, .22, 5, 1], [.82, .14, 7, 2], [.9, .55, 5, 3], [.2, .78, 4, 4], [.7, .86, 6, 5], [.05, .5, 3, 6]]

export default function Ocean() {
  const ref = useRef(null)
  useEffect(() => {
    const cv = ref.current, cx = cv.getContext('2d')
    const still = matchMedia('(prefers-reduced-motion:reduce)').matches
    let raf, t = 0, items = []
    const setup = () => {
      cv.width = innerWidth; cv.height = innerHeight
      const k = Math.min(1, innerWidth / 900 + .4)
      items = SPEC.map(([fx, fy, r, s]) => ({ img: mkIsland(s * 977, r), x: fx * innerWidth, y: fy * innerHeight, k, ph: s }))
    }
    const draw = () => {
      cx.clearRect(0, 0, cv.width, cv.height)
      for (const i of items) {
        const w = i.img.width * i.k
        cx.drawImage(i.img, i.x - w / 2 + Math.sin(t / 900 + i.ph) * 10, i.y - w / 2 + Math.cos(t / 1100 + i.ph) * 8, w, w)
      }
      t++
      if (!still) raf = requestAnimationFrame(draw)
    }
    const onResize = () => { cancelAnimationFrame(raf); setup(); draw() }
    setup(); draw()
    addEventListener('resize', onResize)
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', onResize) }
  }, [])
  return <canvas id="sea" ref={ref} aria-hidden="true" />
}
