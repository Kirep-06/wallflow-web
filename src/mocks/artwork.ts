/**
 * 程序化高质感 SVG 艺术壁纸与风格头像生成器
 * 保障离线/任意网络环境下 100% 秒开零裂图，并严格保持真实 width x height 比例
 */

export type ArtworkScene =
  | 'cyberpunk'
  | 'aurora'
  | 'sunset'
  | 'anime'
  | 'minimal'
  | 'abstract'
  | 'architecture'
  | 'forest'
  | 'cosmos'
  | 'crystal'

export interface ArtworkSpec {
  seed: number
  scene: ArtworkScene
  width: number
  height: number
  palette: [string, string, string, string]
}

function createRng(seed: number): () => number {
  let s = (seed * 1664525 + 1013904223) >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0xffffffff
  }
}

function encodeSvg(svg: string): string {
  const compact = svg.replace(/\s{2,}/g, ' ').replace(/>\s+</g, '><').trim()
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(compact)}`
}

function renderStars(rand: () => number, w: number, h: number, count: number, maxYRatio = 0.65): string {
  let out = ''
  for (let i = 0; i < count; i++) {
    const x = (rand() * w).toFixed(1)
    const y = (rand() * h * maxYRatio).toFixed(1)
    const r = (0.7 + rand() * 1.9).toFixed(1)
    const op = (0.25 + rand() * 0.72).toFixed(2)
    out += `<circle cx="${x}" cy="${y}" r="${r}" fill="#FFFFFF" opacity="${op}"/>`
  }
  return out
}

function renderCyberpunk(w: number, h: number, p: [string, string, string, string], rand: () => number): string {
  const horizon = Math.round(h * 0.66)
  let buildings = ''
  let cursor = -10
  while (cursor < w + 20) {
    const bw = Math.round(w * (0.045 + rand() * 0.065))
    const bh = Math.round(h * (0.14 + rand() * 0.36))
    const by = horizon - bh + 20
    const shade = rand() > 0.5 ? '#0A0D18' : '#0E1324'
    buildings += `<rect x="${cursor}" y="${by}" width="${bw}" height="${bh + 120}" fill="${shade}"/>`
    // 霓虹楼顶线或窗户
    const accent = rand() > 0.45 ? p[2] : p[3]
    buildings += `<rect x="${cursor + 4}" y="${by}" width="${Math.max(4, bw - 8)}" height="3" fill="${accent}" opacity="0.85"/>`
    const rows = Math.floor(bh / 22)
    for (let r = 1; r < rows; r++) {
      if (rand() > 0.35) {
        const wy = by + r * 18
        const wx = cursor + 6 + Math.floor(rand() * Math.max(4, bw - 18))
        const ww = Math.min(bw - 12, 8 + Math.floor(rand() * 14))
        buildings += `<rect x="${wx}" y="${wy}" width="${ww}" height="4" rx="1" fill="${accent}" opacity="${(0.28 + rand() * 0.6).toFixed(2)}"/>`
      }
    }
    cursor += bw - 4
  }

  let grid = ''
  for (let i = 0; i <= 10; i++) {
    const gx = (w / 10) * i
    grid += `<line x1="${w * 0.5}" y1="${horizon}" x2="${gx.toFixed(1)}" y2="${h}" stroke="${p[2]}" stroke-opacity="0.28" stroke-width="1.2"/>`
  }
  for (let j = 1; j <= 7; j++) {
    const t = Math.pow(j / 7, 1.8)
    const gy = horizon + t * (h - horizon)
    grid += `<line x1="0" y1="${gy.toFixed(1)}" x2="${w}" y2="${gy.toFixed(1)}" stroke="${p[3]}" stroke-opacity="${(0.14 + t * 0.35).toFixed(2)}" stroke-width="1.2"/>`
  }

  const sunR = Math.round(Math.min(w, h) * 0.16)
  return `
    <rect width="${w}" height="${h}" fill="url(#bg)"/>
    ${renderStars(rand, w, h, 46, 0.52)}
    <circle cx="${w * 0.52}" cy="${horizon - sunR * 0.25}" r="${sunR * 1.9}" fill="${p[3]}" opacity="0.16" filter="url(#blurLg)"/>
    <circle cx="${w * 0.52}" cy="${horizon - sunR * 0.25}" r="${sunR}" fill="url(#accent)" opacity="0.92"/>
    ${buildings}
    <rect x="0" y="${horizon}" width="${w}" height="${h - horizon}" fill="#070912" opacity="0.86"/>
    ${grid}
    <line x1="0" y1="${horizon}" x2="${w}" y2="${horizon}" stroke="${p[2]}" stroke-width="2" opacity="0.7"/>
  `
}

function renderAurora(w: number, h: number, p: [string, string, string, string], rand: () => number): string {
  const lakeY = Math.round(h * 0.72)
  const peak1 = `0,${lakeY} ${w * 0.16},${h * 0.48} ${w * 0.34},${h * 0.64} ${w * 0.54},${h * 0.42} ${w * 0.74},${h * 0.6} ${w * 0.89},${h * 0.46} ${w},${lakeY}`
  const peak2 = `0,${lakeY} ${w * 0.12},${h * 0.59} ${w * 0.28},${h * 0.52} ${w * 0.48},${h * 0.66} ${w * 0.68},${h * 0.5} ${w * 0.84},${h * 0.62} ${w},${h * 0.55} ${w},${lakeY}`

  return `
    <rect width="${w}" height="${h}" fill="url(#bg)"/>
    ${renderStars(rand, w, h, 68, 0.6)}
    <path d="M-40,${h * 0.36} C${w * 0.22},${h * 0.1} ${w * 0.48},${h * 0.48} ${w * 0.74},${h * 0.18} C${w * 0.88},${h * 0.06} ${w * 0.98},${h * 0.24} ${w + 40},${h * 0.14} L${w + 40},${h * 0.46} C${w * 0.72},${h * 0.56} ${w * 0.42},${h * 0.24} -40,${h * 0.52} Z" fill="url(#accent)" opacity="0.58" filter="url(#blurLg)"/>
    <path d="M-20,${h * 0.28} C${w * 0.3},${h * 0.42} ${w * 0.58},${h * 0.12} ${w + 20},${h * 0.3} L${w + 20},${h * 0.44} C${w * 0.58},${h * 0.26} ${w * 0.3},${h * 0.52} -20,${h * 0.4} Z" fill="${p[3]}" opacity="0.38" filter="url(#blurMd)"/>
    <polygon points="${peak1}" fill="#0C1422" opacity="0.88"/>
    <polygon points="${peak2}" fill="#070B14"/>
    <rect x="0" y="${lakeY}" width="${w}" height="${h - lakeY}" fill="url(#lake)"/>
    <ellipse cx="${w * 0.52}" cy="${lakeY + (h - lakeY) * 0.35}" rx="${w * 0.34}" ry="${(h - lakeY) * 0.22}" fill="${p[2]}" opacity="0.22" filter="url(#blurMd)"/>
  `
}

function renderSunset(w: number, h: number, p: [string, string, string, string], rand: () => number): string {
  const seaY = Math.round(h * 0.64)
  const sunX = w * (0.42 + rand() * 0.18)
  const sunR = Math.min(w, h) * 0.14
  let shimmer = ''
  for (let i = 0; i < 16; i++) {
    const ry = seaY + 12 + i * ((h - seaY - 24) / 16)
    const rw = sunR * (1.8 - i * 0.08) * (0.65 + rand() * 0.45)
    shimmer += `<rect x="${(sunX - rw / 2).toFixed(1)}" y="${ry.toFixed(1)}" width="${Math.max(12, rw).toFixed(1)}" height="${(2.5 + rand() * 2.5).toFixed(1)}" rx="2" fill="${p[3]}" opacity="${(0.68 - i * 0.032).toFixed(2)}"/>`
  }

  return `
    <rect width="${w}" height="${h}" fill="url(#bg)"/>
    <circle cx="${sunX.toFixed(1)}" cy="${seaY - sunR * 0.35}" r="${(sunR * 2.2).toFixed(1)}" fill="${p[3]}" opacity="0.28" filter="url(#blurLg)"/>
    <circle cx="${sunX.toFixed(1)}" cy="${seaY - sunR * 0.35}" r="${sunR.toFixed(1)}" fill="url(#accent)"/>
    <path d="M0,${seaY} Q${w * 0.28},${seaY - h * 0.08} ${w * 0.54},${seaY - h * 0.02} T${w},${seaY - h * 0.04} L${w},${seaY} Z" fill="${p[0]}" opacity="0.55"/>
    <rect x="0" y="${seaY}" width="${w}" height="${h - seaY}" fill="url(#lake)"/>
    ${shimmer}
  `
}

function renderAnime(w: number, h: number, p: [string, string, string, string], rand: () => number): string {
  const cloudY = h * 0.72
  let petals = ''
  for (let i = 0; i < 24; i++) {
    const px = rand() * w
    const py = rand() * h
    const pr = 3 + rand() * 5
    const rot = Math.round(rand() * 180)
    petals += `<ellipse cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" rx="${pr.toFixed(1)}" ry="${(pr * 0.45).toFixed(1)}" fill="${p[3]}" opacity="${(0.35 + rand() * 0.55).toFixed(2)}" transform="rotate(${rot} ${px.toFixed(1)} ${py.toFixed(1)})"/>`
  }

  return `
    <rect width="${w}" height="${h}" fill="url(#bg)"/>
    ${renderStars(rand, w, h, 72, 0.72)}
    <line x1="${w * 0.78}" y1="${h * 0.14}" x2="${w * 0.56}" y2="${h * 0.34}" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" opacity="0.85"/>
    <line x1="${w * 0.34}" y1="${h * 0.1}" x2="${w * 0.22}" y2="${h * 0.22}" stroke="${p[2]}" stroke-width="1.6" stroke-linecap="round" opacity="0.72"/>
    <circle cx="${w * 0.26}" cy="${h * 0.24}" r="${Math.min(w, h) * 0.11}" fill="#FFF7ED" opacity="0.92"/>
    <circle cx="${w * 0.26}" cy="${h * 0.24}" r="${Math.min(w, h) * 0.26}" fill="${p[2]}" opacity="0.22" filter="url(#blurLg)"/>
    <path d="M0,${cloudY} C${w * 0.18},${cloudY - h * 0.12} ${w * 0.35},${cloudY + h * 0.05} ${w * 0.55},${cloudY - h * 0.08} C${w * 0.75},${cloudY - h * 0.18} ${w * 0.9},${cloudY + h * 0.02} ${w},${cloudY - h * 0.06} L${w},${h} L0,${h} Z" fill="url(#accent)" opacity="0.34"/>
    <path d="M0,${h * 0.84} Q${w * 0.24},${h * 0.74} ${w * 0.5},${h * 0.82} T${w},${h * 0.77} L${w},${h} L0,${h} Z" fill="#0B1020" opacity="0.92"/>
    ${petals}
  `
}

function renderMinimal(w: number, h: number, p: [string, string, string, string], rand: () => number): string {
  const cx = w * (0.42 + rand() * 0.16)
  const cy = h * (0.42 + rand() * 0.16)
  const r = Math.min(w, h) * 0.28
  return `
    <rect width="${w}" height="${h}" fill="url(#bg)"/>
    <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r * 1.55).toFixed(1)}" fill="none" stroke="${p[2]}" stroke-width="1.5" stroke-opacity="0.25"/>
    <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r * 1.15).toFixed(1)}" fill="${p[3]}" opacity="0.16" filter="url(#blurLg)"/>
    <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="url(#accent)"/>
    <path d="M0,${h * 0.62} L${w},${h * 0.32} L${w},${h} L0,${h} Z" fill="#07090E" opacity="0.38"/>
    <circle cx="${(cx + r * 0.78).toFixed(1)}" cy="${(cy - r * 0.62).toFixed(1)}" r="${(r * 0.18).toFixed(1)}" fill="${p[3]}" opacity="0.88"/>
  `
}

function renderAbstract(w: number, h: number, p: [string, string, string, string], rand: () => number): string {
  let waves = ''
  for (let i = 0; i < 6; i++) {
    const y0 = h * (0.16 + i * 0.13)
    const c1y = y0 + (rand() - 0.5) * h * 0.38
    const c2y = y0 + (rand() - 0.5) * h * 0.38
    const color = i % 2 === 0 ? p[2] : p[3]
    waves += `<path d="M-40,${y0.toFixed(1)} C${w * 0.32},${c1y.toFixed(1)} ${w * 0.68},${c2y.toFixed(1)} ${w + 40},${(y0 + 30).toFixed(1)}" fill="none" stroke="${color}" stroke-width="${(18 + i * 7).toFixed(1)}" stroke-opacity="${(0.16 + (5 - i) * 0.05).toFixed(2)}" filter="url(#blurMd)"/>`
  }
  return `
    <rect width="${w}" height="${h}" fill="url(#bg)"/>
    <ellipse cx="${w * 0.25}" cy="${h * 0.3}" rx="${w * 0.34}" ry="${h * 0.32}" fill="${p[2]}" opacity="0.28" filter="url(#blurLg)"/>
    <ellipse cx="${w * 0.78}" cy="${h * 0.72}" rx="${w * 0.36}" ry="${h * 0.34}" fill="${p[3]}" opacity="0.26" filter="url(#blurLg)"/>
    ${waves}
    <path d="M-20,${h * 0.56} C${w * 0.28},${h * 0.22} ${w * 0.64},${h * 0.86} ${w + 20},${h * 0.38}" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-opacity="0.35"/>
  `
}

function renderArchitecture(w: number, h: number, p: [string, string, string, string], rand: () => number): string {
  const split = w * (0.44 + rand() * 0.14)
  let louvers = ''
  for (let i = 0; i < 14; i++) {
    const x = split + i * ((w - split) / 14)
    louvers += `<line x1="${x.toFixed(1)}" y1="0" x2="${(x - w * 0.12).toFixed(1)}" y2="${h}" stroke="${p[3]}" stroke-opacity="0.18" stroke-width="2"/>`
  }
  return `
    <rect width="${w}" height="${h}" fill="url(#bg)"/>
    <polygon points="0,0 ${split.toFixed(1)},0 ${(split - w * 0.14).toFixed(1)},${h} 0,${h}" fill="#0D1119"/>
    <polygon points="${split.toFixed(1)},0 ${w},0 ${w},${h * 0.74} ${(split - w * 0.08).toFixed(1)},${h * 0.52}" fill="url(#accent)" opacity="0.46"/>
    ${louvers}
    <polygon points="0,${h * 0.7} ${w * 0.55},${h * 0.34} ${w},${h * 0.62} ${w},${h} 0,${h}" fill="#090C12" opacity="0.88"/>
    <line x1="0" y1="${h * 0.7}" x2="${w * 0.55}" y2="${h * 0.34}" stroke="${p[2]}" stroke-width="2.5" opacity="0.8"/>
    <line x1="${w * 0.55}" y1="${h * 0.34}" x2="${w}" y2="${h * 0.62}" stroke="#FFFFFF" stroke-width="1.4" opacity="0.45"/>
  `
}

function renderForest(w: number, h: number, p: [string, string, string, string], rand: () => number): string {
  const layers = [0.58, 0.68, 0.79]
  let ridges = ''
  layers.forEach((ratio, idx) => {
    const baseY = h * ratio
    let pts = `0,${h} 0,${baseY.toFixed(1)}`
    const steps = 18
    for (let s = 1; s <= steps; s++) {
      const px = (w / steps) * s
      const py = baseY - (8 + rand() * (34 - idx * 6))
      pts += ` ${px.toFixed(1)},${py.toFixed(1)}`
    }
    pts += ` ${w},${h}`
    const opacity = (0.45 + idx * 0.25).toFixed(2)
    ridges += `<polygon points="${pts}" fill="#071014" opacity="${opacity}"/>`
  })
  return `
    <rect width="${w}" height="${h}" fill="url(#bg)"/>
    <polygon points="${w * 0.2},0 ${w * 0.42},0 ${w * 0.7},${h} ${w * 0.38},${h}" fill="${p[3]}" opacity="0.16" filter="url(#blurMd)"/>
    <polygon points="${w * 0.52},0 ${w * 0.66},0 ${w * 0.92},${h} ${w * 0.72},${h}" fill="${p[2]}" opacity="0.14" filter="url(#blurMd)"/>
    <circle cx="${w * 0.35}" cy="${h * 0.24}" r="${Math.min(w, h) * 0.16}" fill="${p[3]}" opacity="0.28" filter="url(#blurLg)"/>
    ${ridges}
    <rect x="0" y="${h * 0.58}" width="${w}" height="${h * 0.22}" fill="url(#mist)" opacity="0.36"/>
  `
}

function renderCosmos(w: number, h: number, p: [string, string, string, string], rand: () => number): string {
  const cx = w * 0.54
  const cy = h * 0.48
  const pr = Math.min(w, h) * 0.2
  return `
    <rect width="${w}" height="${h}" fill="url(#bg)"/>
    ${renderStars(rand, w, h, 96, 1)}
    <ellipse cx="${w * 0.3}" cy="${h * 0.35}" rx="${w * 0.38}" ry="${h * 0.26}" fill="${p[2]}" opacity="0.22" filter="url(#blurLg)"/>
    <ellipse cx="${w * 0.72}" cy="${h * 0.62}" rx="${w * 0.34}" ry="${h * 0.24}" fill="${p[3]}" opacity="0.22" filter="url(#blurLg)"/>
    <ellipse cx="${cx}" cy="${cy}" rx="${(pr * 2.15).toFixed(1)}" ry="${(pr * 0.48).toFixed(1)}" fill="none" stroke="${p[3]}" stroke-width="5" stroke-opacity="0.52" transform="rotate(-18 ${cx} ${cy})"/>
    <circle cx="${cx}" cy="${cy}" r="${pr.toFixed(1)}" fill="url(#accent)"/>
    <circle cx="${(cx + pr * 0.26).toFixed(1)}" cy="${(cy + pr * 0.14).toFixed(1)}" r="${(pr * 0.96).toFixed(1)}" fill="#060812" opacity="0.72"/>
    <ellipse cx="${cx}" cy="${cy}" rx="${(pr * 2.15).toFixed(1)}" ry="${(pr * 0.48).toFixed(1)}" fill="none" stroke="${p[2]}" stroke-width="2" stroke-opacity="0.72" stroke-dasharray="${Math.round(pr * 3.4)} ${Math.round(pr * 6)}" transform="rotate(-18 ${cx} ${cy})"/>
  `
}

function renderCrystal(w: number, h: number, p: [string, string, string, string], rand: () => number): string {
  let facets = ''
  const cx = w * 0.5
  const cy = h * 0.5
  const rad = Math.min(w, h) * 0.42
  for (let i = 0; i < 8; i++) {
    const a1 = (Math.PI * 2 * i) / 8 + rand() * 0.18
    const a2 = (Math.PI * 2 * (i + 1)) / 8 + rand() * 0.18
    const r1 = rad * (0.68 + rand() * 0.45)
    const r2 = rad * (0.68 + rand() * 0.45)
    const x1 = cx + Math.cos(a1) * r1
    const y1 = cy + Math.sin(a1) * r1
    const x2 = cx + Math.cos(a2) * r2
    const y2 = cy + Math.sin(a2) * r2
    const fill = i % 2 === 0 ? p[2] : p[3]
    facets += `<polygon points="${cx.toFixed(1)},${cy.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}" fill="${fill}" opacity="${(0.18 + (i % 4) * 0.12).toFixed(2)}" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="1"/>`
  }
  return `
    <rect width="${w}" height="${h}" fill="url(#bg)"/>
    <circle cx="${cx}" cy="${cy}" r="${(rad * 1.1).toFixed(1)}" fill="${p[2]}" opacity="0.2" filter="url(#blurLg)"/>
    ${facets}
  `
}

/**
 * 按真实宽高比将视图尺寸归一化到 960 长边，避免浏览器渲染 SVG filter 过重，同时保持精确宽高比
 */
export function generateArtworkDataUri(spec: ArtworkSpec): string {
  const maxDim = 960
  const scale = maxDim / Math.max(spec.width, spec.height)
  const w = Math.max(240, Math.round(spec.width * scale))
  const h = Math.max(240, Math.round(spec.height * scale))
  const rand = createRng(spec.seed)
  const [c0, c1, c2, c3] = spec.palette

  let body = ''
  switch (spec.scene) {
    case 'cyberpunk':
      body = renderCyberpunk(w, h, spec.palette, rand)
      break
    case 'aurora':
      body = renderAurora(w, h, spec.palette, rand)
      break
    case 'sunset':
      body = renderSunset(w, h, spec.palette, rand)
      break
    case 'anime':
      body = renderAnime(w, h, spec.palette, rand)
      break
    case 'minimal':
      body = renderMinimal(w, h, spec.palette, rand)
      break
    case 'abstract':
      body = renderAbstract(w, h, spec.palette, rand)
      break
    case 'architecture':
      body = renderArchitecture(w, h, spec.palette, rand)
      break
    case 'forest':
      body = renderForest(w, h, spec.palette, rand)
      break
    case 'cosmos':
      body = renderCosmos(w, h, spec.palette, rand)
      break
    case 'crystal':
      body = renderCrystal(w, h, spec.palette, rand)
      break
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${c0}"/>
        <stop offset="100%" stop-color="${c1}"/>
      </linearGradient>
      <linearGradient id="accent" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${c2}"/>
        <stop offset="100%" stop-color="${c3}"/>
      </linearGradient>
      <linearGradient id="lake" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="${c1}" stop-opacity="0.92"/>
        <stop offset="100%" stop-color="#05070C"/>
      </linearGradient>
      <linearGradient id="mist" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0"/>
        <stop offset="50%" stop-color="${c3}" stop-opacity="0.5"/>
        <stop offset="100%" stop-color="#071014" stop-opacity="0"/>
      </linearGradient>
      <filter id="blurLg" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="36"/>
      </filter>
      <filter id="blurMd" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="16"/>
      </filter>
    </defs>
    ${body}
  </svg>`

  return encodeSvg(svg)
}

export function generateAvatarDataUri(c1: string, c2: string, glyph: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160">
    <defs>
      <linearGradient id="av" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${c1}"/>
        <stop offset="100%" stop-color="${c2}"/>
      </linearGradient>
    </defs>
    <rect width="160" height="160" fill="url(#av)"/>
    <circle cx="124" cy="34" r="42" fill="#FFFFFF" opacity="0.14"/>
    <circle cx="34" cy="134" r="48" fill="#000000" opacity="0.16"/>
    <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#FFFFFF" font-family="Inter, PingFang SC, sans-serif" font-size="64" font-weight="600">${glyph}</text>
  </svg>`
  return encodeSvg(svg)
}
