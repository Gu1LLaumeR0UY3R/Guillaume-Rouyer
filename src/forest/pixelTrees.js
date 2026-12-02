// Arbres et sol en pixel art de la grande forêt, dessinés par le code (aucune image). Chaque essence a 6 étapes de croissance.
export const SPECIES = [
  { id: 0, fr: 'Chêne', en: 'Oak', shape: 'round', trunk: '#6b4423', leaf: ['#2f7d3a', '#3f9a4a', '#6cc070'] },
  { id: 1, fr: 'Sapin', en: 'Fir', shape: 'cone', trunk: '#5a3a1e', leaf: ['#1f5f33', '#2b7a42', '#4fa264'] },
  { id: 2, fr: 'Bouleau', en: 'Birch', shape: 'round', trunk: '#e4e0d4', leaf: ['#5da34a', '#7cc05a', '#a8dc82'], slim: true, spots: true },
  { id: 3, fr: 'Cerisier', en: 'Cherry', shape: 'round', trunk: '#5b3a2a', leaf: ['#d96b92', '#ee8fb0', '#ffc2d6'] },
  { id: 4, fr: 'Érable', en: 'Maple', shape: 'round', trunk: '#6b4423', leaf: ['#c4561c', '#e58a2b', '#f6b84b'] },
  { id: 5, fr: 'Saule', en: 'Willow', shape: 'weep', trunk: '#5f4a2e', leaf: ['#6d9a3c', '#8fbd55', '#b9dc82'] },
  { id: 6, fr: 'Palmier', en: 'Palm', shape: 'palm', trunk: '#9a6b3a', leaf: ['#2f8f4a', '#46b061', '#7ad68e'] },
  { id: 7, fr: 'Cèdre bleu', en: 'Blue cedar', shape: 'cone', trunk: '#4a3524', leaf: ['#2a5f78', '#3b7f9c', '#74b3cc'] },
]
// Âge minimal (en jours) de chaque étape : graine, pousse, arbuste, jeune arbre, arbre, grand arbre
export const STAGE_DAYS = [0, 1, 3, 7, 14, 30]
export const STAGE_NAMES = {
  fr: ['Graine', 'Pousse', 'Arbuste', 'Jeune arbre', 'Arbre', 'Grand arbre'],
  en: ['Seed', 'Sprout', 'Shrub', 'Young tree', 'Tree', 'Tall tree'],
}
export const stageOf = (days) => STAGE_DAYS.reduce((s, d, i) => (days >= d ? i : s), 0)

export const SPR_W = 24, SPR_H = 30 // taille d'un sprite en pixels ; le pied du tronc est en bas au milieu
const R = [0, 0, 2.6, 4, 5.6, 7.2] // rayon du feuillage par étape
const H = [0, 3, 4, 6, 8, 10] // hauteur du tronc par étape

function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
const px = (g, x, y, col) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), 1, 1) }
const shade = (hex, f) => '#' + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * f))).toString(16).padStart(2, '0')).join('')

// Dessine un ensemble de pixels avec contour foncé et reflet clair en haut à gauche
function paintBlob(g, pts, leaf, cx, cy, r) {
  const set = new Set(pts.map(([x, y]) => x + ',' + y))
  for (const [x, y] of pts) {
    const edge = !(set.has(x - 1 + ',' + y) && set.has(x + 1 + ',' + y) && set.has(x + ',' + (y - 1)) && set.has(x + ',' + (y + 1)))
    const t = ((x - cx) + (y - cy)) / (r * 1.6)
    px(g, x, y, edge ? shade(leaf[0], 0.62) : t < -0.35 ? leaf[2] : t < 0.25 ? leaf[1] : leaf[0])
  }
}
const ellipse = (cx, cy, rx, ry) => { const o = []; for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) o.push([x, y]); return o }

function draw(g, sp, stage) {
  const bx = SPR_W / 2, by = SPR_H - 1
  const trunkH = H[stage], r = R[stage]
  if (stage === 0) { // butte de terre et graine
    for (const [x, y] of ellipse(bx, by - 1, 4, 2)) px(g, x, y, '#7a5230')
    for (const [x, y] of ellipse(bx - 1, by - 2, 2.4, 1.2)) px(g, x, y, '#97683c')
    px(g, bx, by - 3, '#e8d9a8'); px(g, bx - 1, by - 3, '#cdbb85')
    return
  }
  const w = sp.slim ? 1 : stage >= 4 ? 3 : 2
  const tx = Math.round(bx - w / 2)
  if (stage === 1) { // pousse : tige et deux feuilles
    for (let i = 0; i < trunkH; i++) px(g, bx, by - i, '#4f9a45')
    for (const [dx, dy] of [[-1, 0], [-2, -1], [1, -1], [2, -2]]) px(g, bx + dx, by - trunkH + dy, sp.leaf[1])
    px(g, bx - 3, by - trunkH - 1, sp.leaf[2]); px(g, bx + 3, by - trunkH - 2, sp.leaf[2])
    return
  }
  const top = by - trunkH
  if (sp.shape === 'palm') {
    for (let i = 0; i < trunkH + 3; i++) { const bend = Math.round(Math.sin(i / (trunkH + 3) * 1.4) * 2); for (let k = 0; k < w; k++) px(g, tx + k + bend, by - i, i % 2 ? sp.trunk : shade(sp.trunk, 0.8)) }
    const hx = tx + Math.round(w / 2) + Math.round(Math.sin(1.4) * 2), hy = by - trunkH - 3, len = 2 + stage
    for (const a of [-2.7, -2.1, -1.5, -0.9, -0.3, -3.1, 0]) for (let i = 1; i <= len; i++) { const droop = (i * i) / (len * 3); px(g, hx + Math.cos(a) * i, hy + Math.sin(a) * i * 0.7 + droop, i > len - 2 ? sp.leaf[0] : sp.leaf[1]) }
    px(g, hx, hy, sp.leaf[2]); px(g, hx + 1, hy + 1, '#6b3d1a')
    return
  }
  // tronc
  for (let i = 0; i < trunkH + (sp.shape === 'cone' ? 2 : 0); i++) for (let k = 0; k < w; k++) px(g, tx + k, by - i, k === 0 && w > 1 ? shade(sp.trunk, 1.15) : sp.trunk)
  if (sp.spots) for (let i = 1; i < trunkH; i += 2) px(g, tx, by - i, '#3b3b3b')
  if (sp.shape === 'cone') { // sapin / cèdre : étages triangulaires
    const tiers = 2 + Math.ceil(stage / 2), th = r * 1.7 / tiers + 1.6, wMax = r + 1
    for (let t = tiers - 1; t >= 0; t--) {
      const yb = top - 2 - t * (th * 0.62) + 3, wi = wMax * (1 - t / (tiers + 0.6))
      const pts = []
      for (let y = 0; y < th * 1.5; y++) { const half = wi * (1 - y / (th * 1.5)); for (let x = Math.round(bx - half); x <= Math.round(bx + half); x++) pts.push([x, Math.round(yb - th * 1.5 + y + th * 0.6)]) }
      paintBlob(g, pts, sp.leaf, bx, yb - th, wMax)
    }
    return
  }
  const cy = top - r * 0.55
  const blob = [...ellipse(bx, cy, r, r * 0.88), ...(stage >= 4 ? ellipse(bx - r * 0.55, cy + r * 0.3, r * 0.6, r * 0.5).concat(ellipse(bx + r * 0.55, cy + r * 0.3, r * 0.6, r * 0.5)) : [])]
  const uniq = [...new Map(blob.map((p) => [p[0] + ',' + p[1], p])).values()]
  paintBlob(g, uniq, sp.leaf, bx, cy, r)
  if (sp.shape === 'weep') { // saule : lianes pendantes
    for (let x = Math.round(bx - r); x <= Math.round(bx + r); x += 2) { const len = 2 + ((x * 7) & 3) + stage; for (let i = 0; i < len; i++) px(g, x, cy + r * 0.7 + i, i % 2 ? sp.leaf[0] : sp.leaf[1]) }
  }
  if (sp.id === 3 && stage >= 3) for (let i = 0; i < stage * 2; i++) px(g, bx + Math.sin(i * 2.4) * r * 0.8, cy + Math.cos(i * 1.7) * r * 0.7, '#fff3f7') // fleurs
}

const cache = new Map()
export function sprite(speciesId, stage) {
  const key = speciesId * 10 + stage
  let c = cache.get(key)
  if (!c) {
    c = mk(SPR_W, SPR_H)
    const g = c.getContext('2d')
    g.imageSmoothingEnabled = false
    draw(g, SPECIES[speciesId] ?? SPECIES[0], stage)
    cache.set(key, c)
  }
  return c
}
export const iconUrl = (speciesId, stage = 5) => sprite(speciesId, stage).toDataURL()

// Sol : quatre variantes d'herbe, avec fleurs ou cailloux selon la case
const GRASS = { light: ['#8fd07a', '#85c870', '#98d684', '#7fc06a'], dark: ['#1f4a2c', '#1a4126', '#245232', '#173a22'] }
const groundCache = new Map()
export function ground(dark, v) {
  const key = (dark ? 'd' : 'l') + v
  let c = groundCache.get(key)
  if (!c) {
    c = mk(16, 16)
    const g = c.getContext('2d')
    const base = GRASS[dark ? 'dark' : 'light'][v & 3]
    g.fillStyle = base; g.fillRect(0, 0, 16, 16)
    let s = (v + 1) * 2654435761 >>> 0
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
    const dk = shade(base, 0.86), lt = shade(base, 1.12)
    for (let i = 0; i < 14; i++) { const x = Math.floor(rnd() * 16), y = Math.floor(rnd() * 15); px(g, x, y, i % 3 ? dk : lt); px(g, x, y + 1, dk) }
    if (v >= 4 && v < 8) { const x = 3 + Math.floor(rnd() * 9), y = 3 + Math.floor(rnd() * 9); const col = ['#fff3a0', '#ffffff', '#ffb3c8', '#c9b3ff'][v - 4]; px(g, x, y, col); px(g, x - 1, y, col); px(g, x + 1, y, col); px(g, x, y - 1, col); px(g, x, y + 1, col); px(g, x, y, '#f2a900') }
    if (v === 8) { const x = 4 + Math.floor(rnd() * 7), y = 6 + Math.floor(rnd() * 6); for (const [a, b] of [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [1, -1]]) px(g, x + a, y + b, '#9aa0a6'); px(g, x + 1, y - 1, '#c8cdd2') }
    groundCache.set(key, c)
  }
  return c
}
// Variante d'une case, stable : surtout de l'herbe, quelques fleurs, de rares cailloux
export function variantAt(x, y) {
  const h = ((x * 73856093) ^ (y * 19349663)) >>> 0
  const m = h % 100
  return m < 8 ? 4 + (h % 4) : m < 11 ? 8 : h % 4
}
