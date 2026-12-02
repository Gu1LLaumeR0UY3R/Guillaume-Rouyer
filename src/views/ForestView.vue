<script setup>
// La grande forêt : un grand terrain partagé où chaque visiteur peut planter un arbre sur une case libre.
// Dessin en canvas (déplacer = glisser, zoom = molette ou pincement). Alternative clavier : flèches pour choisir une case, Entrée pour planter.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { lang } from '../i18n/index.js'
import { unlock } from '../lib/achievements.js'

const TXT = {
  fr: { title: 'La grande forêt', lead: 'Un terrain partagé : chaque visiteur peut y planter un arbre. Clique une case libre pour la choisir, puis plante.', trees: 'arbres plantés', plant: 'Planter ici', random: 'Planter au hasard', free: 'Case libre', taken: 'Un arbre pousse déjà ici', pick: 'Choisis une case libre', ok: 'Arbre planté, merci !', fail: 'Plantation impossible pour le moment.', mine: 'Tes arbres', help: 'Glisse pour te déplacer, molette ou pincement pour zoomer, flèches pour choisir une case.', loading: 'Chargement de la forêt…', zoomIn: 'Zoomer', zoomOut: 'Dézoomer', recenter: 'Recentrer' },
  en: { title: 'The great forest', lead: 'A shared field: every visitor can plant a tree in it. Click a free cell to select it, then plant.', trees: 'trees planted', plant: 'Plant here', random: 'Plant at random', free: 'Free cell', taken: 'A tree already grows here', pick: 'Pick a free cell', ok: 'Tree planted, thank you!', fail: 'Cannot plant right now.', mine: 'Your trees', help: 'Drag to move, wheel or pinch to zoom, arrow keys to pick a cell.', loading: 'Loading the forest…', zoomIn: 'Zoom in', zoomOut: 'Zoom out', recenter: 'Recenter' },
}
const tx = computed(() => TXT[lang.value] ?? TXT.fr)

const canvas = ref(null)
const trees = ref(new Map()) // "x,y" -> essence
const size = ref({ w: 120, h: 80 })
const loaded = ref(false)
const sel = ref(null) // [x, y]
const msg = ref('')
const busy = ref(false)
const total = computed(() => trees.value.size)
const mineKey = 'foret-mes-arbres'
const mine = ref(new Set((() => { try { return JSON.parse(localStorage.getItem(mineKey) || '[]') } catch { return [] } })()))
const selTaken = computed(() => sel.value && trees.value.has(sel.value.join(',')))

// Caméra : cam = coin haut-gauche du monde visible (en cases), z = pixels par case
const cam = { x: 0, y: 0, z: 14 }
let ctx, cssW = 0, cssH = 0, dpr = 1, raf = 0, dirty = false, ro

const GROUND = { light: ['#cfe8c4', '#c4e0b8'], dark: ['#18301f', '#142a1b'] }
const TREES = [ // essences : tronc, feuillage
  ['#6b4423', '#2f7d3a'], ['#6b4423', '#3f9a4a'], ['#d8d2c4', '#7cbf5a'], ['#6b4423', '#e58fb0'], ['#6b4423', '#d98a2b'],
]
function draw() {
  dirty = false
  if (!ctx) return
  const dark = document.documentElement.dataset.theme === 'dark'
  const g = dark ? GROUND.dark : GROUND.light
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.fillStyle = dark ? '#0b1710' : '#a9cf9d'
  ctx.fillRect(0, 0, cssW, cssH)
  const { w, h } = size.value, z = cam.z
  const x0 = Math.max(0, Math.floor(cam.x)), y0 = Math.max(0, Math.floor(cam.y))
  const x1 = Math.min(w, Math.ceil(cam.x + cssW / z)), y1 = Math.min(h, Math.ceil(cam.y + cssH / z))
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    ctx.fillStyle = g[(x + y) & 1]
    ctx.fillRect((x - cam.x) * z, (y - cam.y) * z, z + 0.5, z + 0.5)
  }
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const k = trees.value.get(x + ',' + y)
    if (k === undefined) continue
    const px = (x - cam.x) * z, py = (y - cam.y) * z, [trunk, leaf] = TREES[k]
    ctx.fillStyle = trunk; ctx.fillRect(px + z * 0.44, py + z * 0.55, z * 0.12, z * 0.38)
    ctx.fillStyle = leaf
    if (k === 0) { // sapin : trois étages
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(px + z * 0.5, py + z * (0.08 + i * 0.2)); ctx.lineTo(px + z * (0.82 - i * 0.04), py + z * (0.4 + i * 0.2)); ctx.lineTo(px + z * (0.18 + i * 0.04), py + z * (0.4 + i * 0.2)); ctx.fill() }
    } else { ctx.beginPath(); ctx.arc(px + z * 0.5, py + z * 0.38, z * 0.32, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(px + z * 0.34, py + z * 0.48, z * 0.2, 0, 7); ctx.arc(px + z * 0.66, py + z * 0.48, z * 0.2, 0, 7); ctx.fill() }
    if (mine.value.has(x + ',' + y)) { ctx.strokeStyle = dark ? '#ffe28a' : '#7a5a14'; ctx.lineWidth = 2; ctx.strokeRect(px + 1, py + 1, z - 2, z - 2) }
  }
  // bordure du terrain et case choisie
  ctx.strokeStyle = dark ? '#6cc08a' : '#14532d'; ctx.lineWidth = 3
  ctx.strokeRect(-cam.x * z, -cam.y * z, w * z, h * z)
  if (sel.value) { ctx.strokeStyle = dark ? '#fff' : '#111'; ctx.lineWidth = 3; ctx.strokeRect((sel.value[0] - cam.x) * z + 1.5, (sel.value[1] - cam.y) * z + 1.5, z - 3, z - 3) }
}
const redraw = () => { if (!dirty) { dirty = true; raf = requestAnimationFrame(draw) } }

function clampCam() {
  const { w, h } = size.value
  cam.x = Math.min(Math.max(cam.x, -2), Math.max(-2, w - cssW / cam.z + 2))
  cam.y = Math.min(Math.max(cam.y, -2), Math.max(-2, h - cssH / cam.z + 2))
}
function fit() {
  const rect = canvas.value.getBoundingClientRect()
  cssW = rect.width; cssH = rect.height; dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.value.width = Math.round(cssW * dpr); canvas.value.height = Math.round(cssH * dpr)
  ctx = canvas.value.getContext('2d')
  clampCam(); redraw()
}
function recenter() {
  const { w, h } = size.value
  cam.z = Math.max(8, Math.min(24, Math.min(cssW / (w * 0.5), cssH / (h * 0.5))))
  cam.x = w / 2 - cssW / cam.z / 2; cam.y = h / 2 - cssH / cam.z / 2; clampCam(); redraw()
}
function zoom(f, cx = cssW / 2, cy = cssH / 2) {
  const wx = cam.x + cx / cam.z, wy = cam.y + cy / cam.z
  cam.z = Math.min(48, Math.max(5, cam.z * f))
  cam.x = wx - cx / cam.z; cam.y = wy - cy / cam.z; clampCam(); redraw()
}
const cellAt = (e) => {
  const r = canvas.value.getBoundingClientRect()
  const x = Math.floor(cam.x + (e.clientX - r.left) / cam.z), y = Math.floor(cam.y + (e.clientY - r.top) / cam.z)
  return x >= 0 && y >= 0 && x < size.value.w && y < size.value.h ? [x, y] : null
}

// Pointeurs : un doigt/souris = déplacer ou choisir une case ; deux doigts = pincer
const pts = new Map()
let moved = 0, pinch = 0
function down(e) { canvas.value.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; pinch = pts.size === 2 ? dist() : 0 }
function dist() { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) }
function move(e) {
  const p = pts.get(e.pointerId); if (!p) return
  if (pts.size === 2) {
    pts.set(e.pointerId, [e.clientX, e.clientY]); const d = dist(); if (pinch) zoom(d / pinch); pinch = d; moved = 99; return
  }
  const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy)
  pts.set(e.pointerId, [e.clientX, e.clientY])
  if (moved > 6) { cam.x -= dx / cam.z; cam.y -= dy / cam.z; clampCam(); redraw() }
}
function up(e) {
  if (pts.size === 1 && moved <= 6) { const c = cellAt(e); if (c) { sel.value = c; msg.value = ''; redraw() } }
  pts.delete(e.pointerId); pinch = 0
}
const wheel = (e) => { e.preventDefault(); const r = canvas.value.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top) }
function key(e) {
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
  if (d) {
    e.preventDefault()
    const s = sel.value ?? [Math.floor(size.value.w / 2), Math.floor(size.value.h / 2)]
    sel.value = [Math.min(size.value.w - 1, Math.max(0, s[0] + d[0])), Math.min(size.value.h - 1, Math.max(0, s[1] + d[1]))]
    cam.x = Math.min(Math.max(cam.x, sel.value[0] - cssW / cam.z + 2), sel.value[0] - 1); cam.y = Math.min(Math.max(cam.y, sel.value[1] - cssH / cam.z + 2), sel.value[1] - 1)
    clampCam(); redraw()
  } else if (e.key === 'Enter' && sel.value && !selTaken.value) { e.preventDefault(); plant() }
}

async function load() {
  try {
    const r = await fetch('/api/forest', { headers: { Accept: 'application/json' } })
    if (!r.ok) throw new Error()
    const d = await r.json()
    size.value = { w: d.w, h: d.h }
    trees.value = new Map(d.trees.map(([x, y, k]) => [x + ',' + y, k]))
  } catch { /* on garde ce qu'on a */ }
  loaded.value = true; redraw()
}
async function plant(cell = sel.value) {
  if (!cell || busy.value) return
  busy.value = true; msg.value = ''
  try {
    const r = await fetch('/api/forest', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ x: cell[0], y: cell[1] }) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { msg.value = d.error || tx.value.fail; if (r.status === 409) load(); return }
    const [x, y, k] = d.tree
    trees.value = new Map(trees.value).set(x + ',' + y, k)
    mine.value = new Set(mine.value).add(x + ',' + y)
    try { localStorage.setItem(mineKey, JSON.stringify([...mine.value].slice(-500))) } catch { /* stockage indisponible */ }
    sel.value = [x, y]; msg.value = tx.value.ok; unlock('forestier'); redraw()
  } catch { msg.value = tx.value.fail } finally { busy.value = false }
}
function plantRandom() {
  const { w, h } = size.value
  for (let i = 0; i < 300; i++) {
    const c = [Math.floor(Math.random() * w), Math.floor(Math.random() * h)]
    if (!trees.value.has(c.join(','))) { sel.value = c; return plant(c) }
  }
}

let poll
onMounted(async () => {
  fit(); recenter(); await load(); recenter()
  ro = new ResizeObserver(fit); ro.observe(canvas.value)
  canvas.value.addEventListener('wheel', wheel, { passive: false })
  poll = setInterval(() => { if (document.visibilityState === 'visible') load() }, 30_000)
})
onBeforeUnmount(() => { ro?.disconnect(); clearInterval(poll); cancelAnimationFrame(raf); canvas.value?.removeEventListener('wheel', wheel) })
const status = computed(() => (!sel.value ? tx.value.pick : selTaken.value ? tx.value.taken : tx.value.free) + (sel.value ? ` (${sel.value[0] + 1}, ${sel.value[1] + 1})` : ''))
</script>

<template>
  <section class="container fr">
    <h1>{{ tx.title }}</h1>
    <p class="lead">{{ tx.lead }}</p>
    <div class="bar">
      <span class="count"><b>{{ total }}</b> {{ tx.trees }} <template v-if="mine.size">· {{ tx.mine }} : <b>{{ mine.size }}</b></template></span>
      <span class="sp" />
      <button type="button" class="btn btn-ghost sm" :aria-label="tx.zoomOut" @click="zoom(1 / 1.3)">−</button>
      <button type="button" class="btn btn-ghost sm" :aria-label="tx.zoomIn" @click="zoom(1.3)">+</button>
      <button type="button" class="btn btn-ghost sm" @click="recenter">{{ tx.recenter }}</button>
    </div>
    <canvas ref="canvas" tabindex="0" role="application" :aria-label="`${tx.title} : ${total} ${tx.trees}. ${tx.help}`" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @keydown="key" />
    <p v-if="!loaded" class="hint">{{ tx.loading }}</p>
    <div class="act">
      <p class="sel" role="status" aria-live="polite">{{ msg || status }}</p>
      <button type="button" class="btn btn-primary" :disabled="!sel || selTaken || busy" @click="plant()">{{ tx.plant }}</button>
      <button type="button" class="btn btn-ghost" :disabled="busy" @click="plantRandom">{{ tx.random }}</button>
    </div>
    <p class="hint">{{ tx.help }}</p>
  </section>
</template>

<style scoped>
.fr{display:grid;gap:12px;padding:32px 0 64px}
h1{margin:0}
.lead{margin:0;max-width:64ch;color:var(--muted);font-size:17px}
.bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.sp{flex:1}
.count{font-size:15px}
.sm{min-height:40px;min-width:40px;padding:0 12px}
canvas{display:block;width:100%;height:min(62vh,560px);border:2px solid var(--fg);border-radius:16px;touch-action:none;cursor:grab;background:#a9cf9d}
canvas:active{cursor:grabbing}
canvas:focus-visible{outline:3px solid var(--neon);outline-offset:3px}
.act{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.sel{margin:0;flex:1 1 220px;font-weight:600}
.hint{margin:0;color:var(--muted);font-size:14px}
</style>
