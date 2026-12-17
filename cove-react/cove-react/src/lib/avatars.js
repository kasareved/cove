function svgUri(svg) {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`
}

export const PRESET_AVATARS = [
  {
    id: 'wave',
    label: 'Ocean Wave',
    url: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#7fe3dc"/><stop offset="100%" stop-color="#0b3a4a"/></linearGradient></defs><rect width="120" height="120" fill="url(#g1)"/><circle cx="60" cy="46" r="18" fill="#fef3c7" opacity=".9"/><path d="M0 78 Q30 62 60 78 T120 78 V120 H0 Z" fill="#0e7fa3"/><path d="M0 92 Q30 78 60 92 T120 92 V120 H0 Z" fill="#0b3a4a"/></svg>`),
  },
  {
    id: 'island',
    label: 'Cove Island',
    url: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#2ab3cf"/><circle cx="86" cy="34" r="14" fill="#fde68a"/><path d="M22 84 Q60 54 98 84 Z" fill="#c9b36a"/><rect y="84" width="120" height="36" fill="#0b4f7d"/></svg>`),
  },
  {
    id: 'compass',
    label: 'Navigator',
    url: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#0b3a4a"/><circle cx="60" cy="60" r="38" fill="none" stroke="#7fe3dc" stroke-width="5"/><polygon points="60,26 71,60 60,52 49,60" fill="#7fe3dc"/><polygon points="60,94 71,60 60,68 49,60" fill="#e2e8f0"/></svg>`),
  },
  {
    id: 'coral',
    label: 'Coral Reef',
    url: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#1e1b4b"/><circle cx="42" cy="42" r="24" fill="#fb7185" opacity=".88"/><circle cx="78" cy="54" r="20" fill="#38bdf8" opacity=".82"/><circle cx="58" cy="82" r="22" fill="#34d399" opacity=".82"/></svg>`),
  },
  {
    id: 'aurora',
    label: 'Aurora',
    url: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g5" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#a78bfa"/><stop offset="50%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#2dd4bf"/></linearGradient></defs><rect width="120" height="120" fill="url(#g5)"/><circle cx="60" cy="48" r="18" fill="#fff" opacity=".85"/><path d="M26 102 C26 78 94 78 94 102" fill="#fff" opacity=".85"/></svg>`),
  },
  {
    id: 'minimal',
    label: 'Midnight Pearl',
    url: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#0f172a"/><circle cx="60" cy="46" r="18" fill="#e2e8f0"/><path d="M28 106 C28 78 92 78 92 106" fill="#7fe3dc"/></svg>`),
  },
]
