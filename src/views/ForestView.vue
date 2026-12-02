<script setup>
// La grande forêt : un terrain en pixel art partagé. Chaque visiteur choisit une essence et plante un arbre sur une case libre ;
// l'arbre grandit au fil des jours (graine, pousse, arbuste, jeune arbre, arbre, grand arbre).
// Déplacer = glisser, zoom = molette ou pincement. Alternative clavier : flèches pour choisir une case, Entrée pour planter.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { lang } from '../i18n/index.js'
import { unlock } from '../lib/achievements.js'
import { SPECIES, SPR_H, SPR_W, STAGE_DAYS, STAGE_NAMES, ground, iconUrl, sprite, stageOf, variantAt } from '../forest/pixelTrees.js'

const TXT = {
  fr: { title: 'La grande forêt', lead: 'Un terrain partagé en pixel art : choisis une essence, plante-la sur une case libre, puis reviens la voir grandir jour après jour.', trees: 'arbres plantés', mine: 'Tes arbres', species: 'Essence', plant: 'Planter ici', random: 'Case au hasard', free: 'Case libre', pick: 'Choisis une case libre', ok: 'Graine plantée ! Reviens demain la voir pousser.', fail: 'Plantation impossible pour le moment.', help: 'Glisse pour te déplacer, molette ou pincement pour zoomer, flèches pour choisir une case, Entrée pour planter.', loading: 'Chargement de la forêt…', zoomIn: 'Zoomer', zoomOut: 'Dézoomer', recenter: 'Recentrer', growth: 'Croissance de l’essence choisie', day: (d) => (d === 0 ? 'Jour 0' : `Jour ${d}`), planted: 'Planté', today: 'aujourd’hui', daysAgo: (n) => `il y a ${n} jour${n > 1 ? 's' : ''}`, next: (n) => `Prochaine étape dans ${n} jour${n > 1 ? 's' : ''}`, final: 'Taille maximale atteinte', yours: 'C’est ton arbre', age: 'Âge', here: 'Un arbre pousse ici' },
  en: { title: 'The great forest', lead: 'A shared pixel-art field: choose a species, plant it on a free cell, then come back to watch it grow day after day.', trees: 'trees planted', mine: 'Your trees', species: 'Species', plant: 'Plant here', random: 'Random cell', free: 'Free cell', pick: 'Pick a free cell', ok: 'Seed planted! Come back tomorrow to see it grow.', fail: 'Cannot plant right now.', help: 'Drag to move, wheel or pinch to zoom, arrow keys to pick a cell, Enter to plant.', loading: 'Loading the forest…', zoomIn: 'Zoom in', zoomOut: 'Zoom out', recenter: 'Recenter', growth: 'Growth of the chosen species', day: (d) => `Day ${d}`, planted: 'Planted', today: 'today', daysAgo: (n) => `${n} day${n > 1 ? 's' : ''} ago`, next: (n) => `Next stage in ${n} day${n > 1 ? 's' : ''}`, final: 'Full size reached', yours: 'This is your tree', age: 'Age', here: 'A tree grows here' },
}
const tx = computed(() => TXT[lang.value] ?? TXT.fr)
const spName = (s) => s[lang.value] ?? s.fr

const canvas = ref(null)
const trees = ref(new Map()) // "x,y" -> { k, at }
const size = ref({ w: 120, h: 80 })
const loaded = ref(false)
const sel = ref(null) // [x, y]
const msg = ref('')
const busy = ref(false)
const species = ref(0)
const total = computed(() => trees.value.size)
let skew = 0 // décalage entre l'horloge du serveur et celle de l'appareil
const nowMs = () => Date.now() + skew

const MINE_KEY = 'foret-mes-arbres-v2'
const readMine = () => { try { const o = JSON.parse(localStorage.getItem(MINE_KEY) || '{}'); return o && typeof o === 'object' ? o : {} } catch { return {} } }
const mine = ref(readMine())
const mineCount = computed(() => Object.keys(mine.value).length)

const info = computed(() => {
  if (!sel.value) return null
  const key = sel.value.join(','), t = trees.value.get(key)
  if (!t) return null
  const days = Math.max(0, Math.floor((nowMs() - t.at) / 86400000)), st = stageOf(days)
  return { sp: SPECIES[t.k] ?? SPECIES[0], days, st, mine: key in mine.value, next: st < 5 ? STAGE_DAYS[st + 1] - days : 0 }
})
const selFree = computed(() => sel.value && !trees.value.has(sel.value.join(',')))
const growthStrip = computed(() => STAGE_DAYS.map((d, i) => ({ d, i, src: iconUrl(species.value, i) })))

// Caméra : cam = coin haut-gauche visible (en cases), z = pixels par case
const cam = { x: 0, y: 0, z: 32 }
let ctx, cssW = 0, cssH = 0, dpr = 1, raf = 0, dirty = false, ro

function draw() {
  dirty = false
  if (!ctx) return
  const dark = document.documentElement.dataset.theme === 'dark'
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = dark ? '#0a1a10' : '#7fb86c'
  ctx.fillRect(0, 0, cssW, cssH)
  const { w, h } = size.value, z = cam.z, s = z / 16
  const x0 = Math.max(0, Math.floor(cam.x)), y0 = Math.max(0, Math.floor(cam.y))
  const x1 = Math.min(w, Math.ceil(cam.x + cssW / z)), y1 = Math.min(h, Math.ceil(cam.y + cssH / z))
  const sx = (x) => Math.floor((x - cam.x) * z), sy = (y) => Math.floor((y - cam.y) * z)
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) ctx.drawImage(ground(dark, variantAt(x, y)), sx(x), sy(y), sx(x + 1) - sx(x), sy(y + 1) - sy(y))
  const t = nowMs()
  for (let y = y0; y < Math.min(h, y1 + 2); y++) for (let x = x0; x < x1; x++) { // de haut en bas : les grands arbres passent devant ceux du fond
    const tr = trees.value.get(x + ',' + y)
    if (!tr) continue
    const st = stageOf(Math.max(0, Math.floor((t - tr.at) / 86400000)))
    const px = (x - cam.x) * z, py = (y - cam.y) * z
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(px + z / 2, py + z - s * 1.5, z * (0.18 + st * 0.05), s * 1.8, 0, 0, 7); ctx.fill()
    const dw = SPR_W * s, dh = SPR_H * s
    ctx.drawImage(sprite(tr.k, st), Math.round(px + z / 2 - dw / 2), Math.round(py + z - dh + s), Math.round(dw), Math.round(dh))
    if ((x + ',' + y) in mine.value) { // petit losange doré sous l'arbre : c'est le tien
      const mx = px + z / 2, my = py + z + s * 1.5
      ctx.fillStyle = dark ? '#ffe28a' : '#e09b00'; ctx.beginPath(); ctx.moveTo(mx, my - s * 1.6); ctx.lineTo(mx + s * 1.6, my); ctx.lineTo(mx, my + s * 1.6); ctx.lineTo(mx - s * 1.6, my); ctx.fill()
    }
  }
  ctx.strokeStyle = dark ? '#6cc08a' : '#14532d'; ctx.lineWidth = 3
  ctx.strokeRect(-cam.x * z, -cam.y * z, w * z, h * z)
  if (sel.value) { // cadre à coins, façon jeu
    const x = sx(sel.value[0]), y = sy(sel.value[1]), c = Math.max(4, z * 0.3), lw = Math.max(2, Math.round(s * 1.2))
    ctx.strokeStyle = dark ? '#ffffff' : '#101010'; ctx.lineWidth = lw
    for (const [ax, ay, dx, dy] of [[x, y, 1, 1], [x + z, y, -1, 1], [x, y + z, 1, -1], [x + z, y + z, -1, -1]]) { ctx.beginPath(); ctx.moveTo(ax + dx * c, ay); ctx.lineTo(ax, ay); ctx.lineTo(ax, ay + dy * c); ctx.stroke() }
  }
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
  let cx = w / 2, cy = h / 2
  if (trees.value.size) { // centre sur l'endroit le plus planté
    const xs = [], ys = []
    for (const k of trees.value.keys()) { const [x, y] = k.split(',').map(Number); xs.push(x); ys.push(y) }
    xs.sort((a, b) => a - b); ys.sort((a, b) => a - b)
    cx = xs[xs.length >> 1]; cy = ys[ys.length >> 1]
  }
  cam.z = Math.min(48, Math.max(24, cssW / 22))
  cam.x = cx - cssW / cam.z / 2; cam.y = cy - cssH / cam.z / 2; clampCam(); redraw()
}
function zoom(f, cx = cssW / 2, cy = cssH / 2) {
  const wx = cam.x + cx / cam.z, wy = cam.y + cy / cam.z
  cam.z = Math.min(64, Math.max(10, cam.z * f))
  cam.x = wx - cx / cam.z; cam.y = wy - cy / cam.z; clampCam(); redraw()
}
const cellAt = (e) => {
  const r = canvas.value.getBoundingClientRect()
  const x = Math.floor(cam.x + (e.clientX - r.left) / cam.z), y = Math.floor(cam.y + (e.clientY - r.top) / cam.z)
  return x >= 0 && y >= 0 && x < size.value.w && y < size.value.h ? [x, y] : null
}

const pts = new Map()
let moved = 0, pinch = 0
function down(e) { canvas.value.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; pinch = pts.size === 2 ? dist() : 0 }
function dist() { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) }
function move(e) {
  const p = pts.get(e.pointerId); if (!p) return
  if (pts.size === 2) { pts.set(e.pointerId, [e.clientX, e.clientY]); const d = dist(); if (pinch) zoom(d / pinch); pinch = d; moved = 99; return }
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
    const s = sel.value ?? [Math.floor(cam.x + cssW / cam.z / 2), Math.floor(cam.y + cssH / cam.z / 2)]
    sel.value = [Math.min(size.value.w - 1, Math.max(0, s[0] + d[0])), Math.min(size.value.h - 1, Math.max(0, s[1] + d[1]))]
    cam.x = Math.min(Math.max(cam.x, sel.value[0] - cssW / cam.z + 2), sel.value[0] - 1); cam.y = Math.min(Math.max(cam.y, sel.value[1] - cssH / cam.z + 2), sel.value[1] - 1)
    clampCam(); redraw()
  } else if (e.key === 'Enter' && selFree.value) { e.preventDefault(); plant() }
}

function checkAch() {
  const m = Object.entries(mine.value), t = nowMs()
  if (m.length) unlock('forestier')
  if (new Set(m.map(([, k]) => k)).size >= 5) unlock('biodiversite')
  for (const [key, k] of m) { const tr = trees.value.get(key); if (tr && tr.k === k && (t - tr.at) / 86400000 >= 30) unlock('patience') }
}
async function load() {
  try {
    const r = await fetch('/api/forest', { headers: { Accept: 'application/json' } })
    if (!r.ok) throw new Error()
    const d = await r.json()
    size.value = { w: d.w, h: d.h }
    if (d.now) skew = d.now - Date.now()
    trees.value = new Map(d.trees.map(([x, y, k, at]) => [x + ',' + y, { k, at: at ?? d.now ?? Date.now() }]))
  } catch { /* on garde ce qu'on a */ }
  loaded.value = true; checkAch(); redraw()
}
async function plant(cell = sel.value) {
  if (!cell || busy.value) return
  busy.value = true; msg.value = ''
  try {
    const r = await fetch('/api/forest', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ x: cell[0], y: cell[1], k: species.value }) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { msg.value = d.error || tx.value.fail; if (r.status === 409) load(); return }
    const [x, y, k, at] = d.tree
    if (d.now) skew = d.now - Date.now()
    trees.value = new Map(trees.value).set(x + ',' + y, { k, at })
    mine.value = { ...mine.value, [x + ',' + y]: k }
    try { localStorage.setItem(MINE_KEY, JSON.stringify(mine.value)) } catch { /* stockage indisponible */ }
    sel.value = [x, y]; msg.value = tx.value.ok; checkAch(); redraw()
  } catch { msg.value = tx.value.fail } finally { busy.value = false }
}
function randomCell() {
  const { w, h } = size.value
  for (let i = 0; i < 300; i++) {
    const c = [Math.floor(cam.x + Math.random() * (cssW / cam.z)), Math.floor(cam.y + Math.random() * (cssH / cam.z))]
    if (c[0] >= 0 && c[1] >= 0 && c[0] < w && c[1] < h && !trees.value.has(c.join(','))) { sel.value = c; msg.value = ''; redraw(); return }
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
const status = computed(() => (!sel.value ? tx.value.pick : selFree.value ? tx.value.free : tx.value.here) + (sel.value ? ` (${sel.value[0] + 1}, ${sel.value[1] + 1})` : ''))
const planted = (days) => (days === 0 ? tx.value.today : tx.value.daysAgo(days))
</script>

<template>
  <section class="container fr">
    <h1>{{ tx.title }}</h1>
    <p class="lead">{{ tx.lead }}</p>

    <div class="game">
      <div class="stage">
        <div class="bar">
          <span class="count"><b>{{ total }}</b> {{ tx.trees }}<template v-if="mineCount"> · {{ tx.mine }}: <b>{{ mineCount }}</b></template></span>
          <span class="sp" />
          <button type="button" class="btn btn-ghost sm" :aria-label="tx.zoomOut" @click="zoom(1 / 1.3)">−</button>
          <button type="button" class="btn btn-ghost sm" :aria-label="tx.zoomIn" @click="zoom(1.3)">+</button>
          <button type="button" class="btn btn-ghost sm" @click="recenter">{{ tx.recenter }}</button>
        </div>
        <canvas ref="canvas" tabindex="0" role="application" :aria-label="`${tx.title} : ${total} ${tx.trees}. ${tx.help}`" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @keydown="key" />
        <p v-if="!loaded" class="hint">{{ tx.loading }}</p>
      </div>

      <aside class="panel" :aria-label="tx.species">
        <h2>{{ tx.species }}</h2>
        <div class="sp-grid" role="radiogroup" :aria-label="tx.species">
          <button v-for="s in SPECIES" :key="s.id" type="button" role="radio" class="spc" :class="{ on: species === s.id }" :aria-checked="species === s.id" @click="species = s.id">
            <img :src="iconUrl(s.id)" alt="" width="48" height="60" />
            <span>{{ spName(s) }}</span>
          </button>
        </div>
        <p class="gl">{{ tx.growth }}</p>
        <ol class="strip">
          <li v-for="g in growthStrip" :key="g.i"><img :src="g.src" alt="" width="36" height="45" /><span>{{ tx.day(g.d) }}</span><small>{{ STAGE_NAMES[lang === 'en' ? 'en' : 'fr'][g.i] }}</small></li>
        </ol>

        <div class="sel" role="status" aria-live="polite">
          <p v-if="msg" class="m">{{ msg }}</p>
          <template v-else-if="info">
            <p class="m"><b>{{ spName(info.sp) }}</b> · {{ STAGE_NAMES[lang === 'en' ? 'en' : 'fr'][info.st] }}</p>
            <p>{{ tx.planted }} {{ planted(info.days) }} · {{ info.st < 5 ? tx.next(info.next) : tx.final }}</p>
            <p v-if="info.mine" class="you">◆ {{ tx.yours }}</p>
          </template>
          <p v-else class="m">{{ status }}</p>
        </div>
        <div class="act">
          <button type="button" class="btn btn-primary" :disabled="!selFree || busy" @click="plant()">{{ tx.plant }}</button>
          <button type="button" class="btn btn-ghost" @click="randomCell">{{ tx.random }}</button>
        </div>
      </aside>
    </div>
    <p class="hint">{{ tx.help }}</p>
  </section>
</template>

<style scoped>
.fr{display:grid;gap:12px;padding:32px 0 64px}
h1{margin:0}
.lead{margin:0;max-width:66ch;color:var(--muted);font-size:17px}
.game{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:18px;align-items:start}
.stage{display:grid;gap:10px;min-width:0}
.bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.sp{flex:1}
.count{font-size:15px}
.sm{min-height:40px;min-width:40px;padding:0 12px}
canvas{display:block;width:100%;height:min(66vh,620px);border:3px solid var(--fg);border-radius:14px;touch-action:none;cursor:grab;background:#7fb86c;image-rendering:pixelated;box-shadow:6px 6px 0 var(--green)}
canvas:active{cursor:grabbing}
canvas:focus-visible{outline:3px solid var(--neon);outline-offset:3px}
.panel{display:grid;gap:10px;padding:16px;border:3px solid var(--fg);border-radius:14px;background:var(--card);box-shadow:6px 6px 0 var(--green)}
h2{margin:0;font-size:18px}
.sp-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.spc{display:grid;justify-items:center;gap:2px;padding:6px 2px;border:2px solid var(--line);border-radius:10px;background:var(--bg);color:var(--fg);font:600 11px var(--font);cursor:pointer}
.spc img,.strip img{image-rendering:pixelated}
.spc:hover{border-color:var(--fg)}
.spc.on{border-color:var(--green);background:color-mix(in srgb,var(--green) 16%,var(--bg));box-shadow:0 0 0 2px var(--green)}
.spc:focus-visible{outline:3px solid var(--neon);outline-offset:2px}
.gl{margin:4px 0 0;color:var(--muted);font-size:13px;font-weight:600}
.strip{display:grid;grid-template-columns:repeat(6,1fr);gap:2px;margin:0;padding:0;list-style:none;text-align:center}
.strip li{display:grid;justify-items:center;align-content:end;gap:1px}
.strip span{font-size:10.5px;font-weight:700}.strip small{font-size:9px;color:var(--muted);line-height:1.1}
.sel{min-height:76px;padding:10px;border:2px dashed var(--line);border-radius:10px;font-size:14px}
.sel p{margin:0 0 4px}.m{font-weight:600}
.you{color:var(--green);font-weight:700}
.act{display:flex;flex-wrap:wrap;gap:8px}
.hint{margin:0;color:var(--muted);font-size:14px}
@media(max-width:900px){.game{grid-template-columns:1fr}canvas{height:min(56vh,480px)}}
</style>
