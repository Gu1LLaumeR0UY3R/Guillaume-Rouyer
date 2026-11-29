<script setup>
// Démo 9 : bac à sable réseau isométrique. On glisse des équipements sur une grille, on les relie par des câbles
// et on les équipe de modules. Étape 1 : construction. Calcul 100 % local (voir lib/cyber/sandbox/model.js).
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { MODULES, TH, TW, TYPES, addDevice, addLink, byId, cellAt, clone, compatible, deviceAt, emptyState, equip, firstFree,
  linkKey, linksOf, moveDevice, parseState, project, removeDevice, removeLink, rot, unequip, unrot } from '../../lib/cyber/sandbox/model.js'
import { ICONS } from '../../lib/cyber/sandbox/icons.js'

const KEY = 'sandbox:v1'
const state = reactive(emptyState())
const view = ref(0) // rotation de la vue
const tool = ref('select') // select | cable | erase
const selected = ref(null)
const cableFrom = ref(null)
const armed = ref(null) // module « en main » (clic sur un module, puis clic sur un équipement)
const open = ref(typeof window === 'undefined' || window.innerWidth >= 900)
const msg = ref('')
const svg = ref(null)
const root = ref(null)
const world = ref(null)
const full = ref(false)
const size = reactive({ w: 1000, h: 600 })
const cam = reactive({ x: 0, y: 150, z: 1 }) // centre de la caméra (repère SVG) et zoom
const viewBox = computed(() => { const w = size.w / cam.z, h = size.h / cam.z; return [cam.x - w / 2, cam.y - h / 2, w, h] })
const vbStr = computed(() => viewBox.value.map((n) => Math.round(n * 10) / 10).join(' '))
const drag = reactive({ on: false, kind: '', id: '', x: 0, y: 0, cell: null, moved: false, sx: 0, sy: 0 })
const history = ref([])
const fileIn = ref(null)

const say = (t) => { msg.value = t }
const snapshot = () => { history.value.push(JSON.stringify(state)); if (history.value.length > 60) history.value.shift() }
function replace(s) { state.devices = s.devices; state.links = s.links; state.seq = s.seq }
function undo() {
  const last = history.value.pop()
  if (!last) return say('Rien à annuler.')
  replace(JSON.parse(last)); if (!byId(state, selected.value)) selected.value = null
  cableFrom.value = null; say('Dernière action annulée.')
}
// toute modification passe par ici : copie de sécurité pour « Annuler », puis application sur l'état réel
function act(fn) {
  const before = JSON.stringify(state)
  const r = fn(state)
  if (r && r.ok === false) { say(r.msg); return r }
  history.value.push(before); if (history.value.length > 60) history.value.shift()
  return r ?? { ok: true }
}

onMounted(() => {
  try { const s = parseState(localStorage.getItem(KEY)); if (s) replace(s) } catch { /* stockage indisponible */ }
})
watch(() => [state.devices, state.links], () => { try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* ignoré */ } }, { deep: true })

// ---------- affichage ----------
const sorted = computed(() => state.devices.map((d) => { const [u, v] = rot(d.x, d.y, view.value); return { d, u, v } }).sort((a, b) => a.u + a.v - (b.u + b.v)))
function poly(c, z) { return c.map(([u, v]) => project(u, v, z).map((n) => Math.round(n * 10) / 10).join(',')).join(' ') }
function block(u, v, h) {
  const i = 0.14, a = u + i, b = u + 1 - i, c = v + i, e = v + 1 - i
  return { top: poly([[a, c], [b, c], [b, e], [a, e]], h), left: poly([[a, e], [b, e]], h) + ' ' + poly([[b, e], [a, e]], 0),
    right: poly([[b, e], [b, c]], h) + ' ' + poly([[b, c], [b, e]], 0) }
}
const center = (d, z = 0) => { const [u, v] = rot(d.x, d.y, view.value); return project(u + 0.5, v + 0.5, z) }
const wires = computed(() => state.links.map((l) => {
  const A = byId(state, l.a), B = byId(state, l.b), p = center(A, 5), q = center(B, 5)
  return { k: linkKey(l.a, l.b), l, x1: p[0], y1: p[1], x2: q[0], y2: q[1], hot: selected.value === l.a || selected.value === l.b }
}))
const cur = computed(() => byId(state, selected.value))
const hover = computed(() => (drag.on && drag.cell ? drag.cell : null))
const hoverPts = computed(() => {
  if (!hover.value) return ''
  const [u, v] = rot(hover.value[0], hover.value[1], view.value)
  return poly([[u, v], [u + 1, v], [u + 1, v + 1], [u, v + 1]], 0)
})
const hoverOk = computed(() => {
  if (!hover.value) return false
  const t = deviceAt(state, hover.value[0], hover.value[1])
  if (drag.kind === 'module') return !!t && compatible(drag.id, t.type) && !t.modules.includes(drag.id)
  if (drag.kind === 'move') return !t || t.id === drag.id
  return !t
})
const bubbles = (d) => {
  const list = []
  if (TYPES[d.type].host && !d.updated) list.push({ id: '!', icon: 'warn', bad: true, label: 'Pas à jour' })
  d.modules.forEach((m) => list.push({ id: m, icon: MODULES[m].icon, label: MODULES[m].short }))
  return list
}
const cap = (d) => `${d.name}, ${TYPES[d.type].label}` + (d.modules.length ? `, ${d.modules.length} module(s)` : '') + (TYPES[d.type].host && !d.updated ? ', pas à jour' : '')
const portTxt = (d) => `${linksOf(state, d.id).length} / ${TYPES[d.type].ports} ports`

// ---------- interactions ----------
function toCell(x, y) {
  const el = svg.value
  if (!el) return null
  const r = el.getBoundingClientRect()
  if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null
  if (document.elementFromPoint(x, y)?.closest('.ui')) return null
  const p = el.createSVGPoint(); p.x = x; p.y = y
  const q = p.matrixTransform(el.getScreenCTM().inverse())
  return cellAt(q.x, q.y, view.value)
}
function startDrag(kind, id, e) {
  if (e.button > 0) return
  Object.assign(drag, { on: true, kind, id, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, cell: null })
  window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onCancel)
}
function onMove(e) {
  drag.x = e.clientX; drag.y = e.clientY
  if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) drag.moved = true
  drag.cell = drag.moved ? toCell(e.clientX, e.clientY) : null
}
function stop() { drag.on = false; window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onCancel) }
function onCancel() { stop() }
function onUp(e) {
  const { kind, id, moved } = drag
  const c = moved ? toCell(e.clientX, e.clientY) : null
  stop()
  if (!moved) { // simple clic
    if (kind === 'device') place(id)
    else if (kind === 'module') { armed.value = armed.value === id ? null : id; say(armed.value ? `« ${MODULES[id].label} » en main : clique sur un équipement compatible.` : '') }
    else if (kind === 'move') tapDevice(id)
    return
  }
  if (!c) { if (kind === 'move') say('Déposé hors de la grille : rien n’a bougé.'); return }
  if (kind === 'device') { const r = act((s) => addDevice(s, id, c[0], c[1])); if (r.ok) { selected.value = r.device.id; say(`${TYPES[id].label} posé.`) } }
  else if (kind === 'move') { const d = byId(state, id); if (d && (d.x !== c[0] || d.y !== c[1])) { act((s) => (moveDevice(s, id, c[0], c[1]) ? { ok: true } : { ok: false, msg: 'Case occupée.' })) } selected.value = id }
  else if (kind === 'module') { const t = deviceAt(state, c[0], c[1]); const r = act((s) => equip(s, t?.id, id)); if (r.ok) { selected.value = t.id; say(`« ${MODULES[id].label} » installé sur ${t.name}.`) } }
}
function place(type) {
  const [ccx, ccy] = cellAt(cam.x, cam.y, view.value) ?? [0, 0]
  const f = firstFree(state, ccx, ccy)
  if (!f) return say('La grille est pleine.')
  const r = act((s) => addDevice(s, type, f[0], f[1]))
  if (r.ok) { selected.value = r.device.id; say(`${TYPES[type].label} posé au centre.`) }
}
function tapDevice(id) {
  if (armed.value) {
    const r = act((s) => equip(s, id, armed.value))
    if (r.ok) say(`« ${MODULES[armed.value].label} » installé.`)
    selected.value = id; return
  }
  if (tool.value === 'erase') { act((s) => removeDevice(s, id)); if (selected.value === id) selected.value = null; return say('Équipement supprimé.') }
  if (tool.value === 'cable') {
    if (!cableFrom.value) { cableFrom.value = id; selected.value = id; return say('Choisis maintenant le 2ᵉ équipement à relier.') }
    if (cableFrom.value === id) { cableFrom.value = null; return say('Câble annulé.') }
    const a = cableFrom.value; cableFrom.value = null
    const r = act((s) => addLink(s, a, id)); if (r.ok) say('Câble branché.')
    return
  }
  selected.value = id
}
function tapWire(l) {
  if (tool.value === 'erase') { act((s) => removeLink(s, l.a, l.b)); say('Câble retiré.') }
}
function setTool(t) { tool.value = t; cableFrom.value = null; armed.value = null; say({ select: 'Sélection : clique ou déplace un équipement.', cable: 'Câble : clique sur un 1ᵉʳ équipement, puis sur un 2ᵉ.', erase: 'Gomme : clique sur un équipement ou un câble pour le retirer.' }[t]) }
function key(e, d) {
  const dx = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tapDevice(d.id) }
  else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); act((s) => removeDevice(s, d.id)); selected.value = null; say('Équipement supprimé.') }
  else if (dx) {
    e.preventDefault()
    const [du, dv] = dx, [u, v] = rot(d.x, d.y, view.value), [x, y] = unrot(u + du, v + dv, view.value)
    if (!act((s) => (moveDevice(s, d.id, x, y) ? { ok: true } : { ok: false, msg: 'Déplacement impossible.' })).ok) return
  }
}

function rename(e) { const d = cur.value; if (d) { snapshot(); d.name = e.target.value.slice(0, 24) } }
function toggleUpdated() { const d = cur.value; if (d) act(() => { d.updated = !d.updated }) }
function drop(m) { const d = cur.value; if (d) act((s) => { unequip(s, d.id, m) }) }
function removeSel() { const d = cur.value; if (d) { act((s) => removeDevice(s, d.id)); selected.value = null } }
function clear() { if (state.devices.length && confirm('Tout effacer ?')) { act((s) => { s.devices = []; s.links = [] }); selected.value = null; say('Grille vidée.') } }
function exportJson() {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }))
  a.download = 'bac-a-sable-reseau.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
async function importJson(e) {
  const f = e.target.files?.[0]; e.target.value = ''
  if (!f || f.size > 200000) return say('Fichier trop gros ou absent.')
  const s = parseState(await f.text())
  if (!s) return say('Fichier invalide : rien n’a été importé.')
  snapshot(); replace(s); selected.value = null; say('Plan importé.')
}
const groups = [
  ['Accès et filtrage', ['internet', 'attacker', 'router', 'firewall', 'vpn', 'wifi', 'switch']],
  ['Machines', ['pc', 'laptop', 'server', 'db', 'backup', 'iot']],
]
const stats = computed(() => `${state.devices.length} équipement(s) · ${state.links.length} câble(s)`)

// ---------- caméra : déplacement, zoom ----------
const ZMIN = 0.3, ZMAX = 2.5
const rect = () => svg.value.getBoundingClientRect()
function zoomAt(f, px, py) {
  const r = rect(), nz = Math.min(ZMAX, Math.max(ZMIN, cam.z * f))
  const wx = cam.x - size.w / (2 * cam.z) + (px - r.left) / cam.z, wy = cam.y - size.h / (2 * cam.z) + (py - r.top) / cam.z
  cam.z = nz; cam.x = wx - (px - r.left) / nz + size.w / (2 * nz); cam.y = wy - (py - r.top) / nz + size.h / (2 * nz)
}
const zoomBtn = (f) => { const r = rect(); zoomAt(f, r.left + r.width / 2, r.top + r.height / 2) }
const onWheel = (e) => zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY)
function recenter() {
  if (!state.devices.length) { Object.assign(cam, { x: 0, y: 150, z: 1 }); return }
  const pts = state.devices.map((d) => { const [u, v] = rot(d.x, d.y, view.value); return project(u + 0.5, v + 0.5, 20) })
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  cam.x = (x0 + x1) / 2 + 60; cam.y = (y0 + y1) / 2
  cam.z = Math.min(1.4, Math.max(ZMIN, Math.min(size.w / (x1 - x0 + 420), size.h / (y1 - y0 + 300))))
}
const pans = new Map(); let pan = null
function bgDown(e) {
  if (e.target.closest('.dev, .wires')) return
  e.currentTarget.setPointerCapture?.(e.pointerId)
  pans.set(e.pointerId, [e.clientX, e.clientY])
  pan = { x: cam.x, y: cam.y, sx: e.clientX, sy: e.clientY, d: 0, z: cam.z, moved: false }
  if (pans.size === 2) { const [a, b] = [...pans.values()]; pan.d = Math.hypot(a[0] - b[0], a[1] - b[1]) }
}
function bgMove(e) {
  if (!pans.has(e.pointerId)) return
  pans.set(e.pointerId, [e.clientX, e.clientY])
  if (pans.size === 2 && pan.d) {
    const [a, b] = [...pans.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1])
    zoomAt((pan.z * d / pan.d) / cam.z, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); return
  }
  if (pans.size > 1) return
  const dx = e.clientX - pan.sx, dy = e.clientY - pan.sy
  if (Math.hypot(dx, dy) > 4) pan.moved = true
  if (pan.moved) { cam.x = pan.x - dx / cam.z; cam.y = pan.y - dy / cam.z }
}
function bgUp(e) {
  const was = pans.has(e.pointerId); pans.delete(e.pointerId)
  if (was && pan && !pan.moved && pans.size === 0) { selected.value = null; cableFrom.value = null }
  if (pans.size === 0) pan = null
}
// ---------- plein écran ----------
function toggleFull() {
  const el = root.value
  if (document.fullscreenElement) document.exitFullscreen?.()
  else if (el.requestFullscreen) el.requestFullscreen().catch(() => { full.value = !full.value })
  else full.value = !full.value
}
const onFs = () => { full.value = !!document.fullscreenElement }
const onKeyEsc = (e) => { if (e.key === 'Escape' && full.value && !document.fullscreenElement) full.value = false }
let ro
onMounted(() => {
  ro = new ResizeObserver(([en]) => { size.w = Math.max(200, en.contentRect.width); size.h = Math.max(200, en.contentRect.height) })
  ro.observe(world.value)
  document.addEventListener('fullscreenchange', onFs); window.addEventListener('keydown', onKeyEsc)
  recenter()
})
onBeforeUnmount(() => { stop(); ro?.disconnect(); document.removeEventListener('fullscreenchange', onFs); window.removeEventListener('keydown', onKeyEsc) })
const labelY = (d) => center(d, 0)[1] + TH / 2 - 2
</script>

<template>
  <div ref="root" class="sb" :class="{ full }">
    <div class="bar" role="toolbar" aria-label="Outils du bac à sable">
      <button v-for="[id, label, icon] in [['select', 'Sélection', 'cursor'], ['cable', 'Câble', 'cable'], ['erase', 'Gomme', 'eraser']]" :key="id" class="tb" :class="{ on: tool === id }" :aria-pressed="tool === id" @click="setTool(id)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[icon]" /></svg>{{ label }}
      </button>
      <span class="sep" aria-hidden="true"></span>
      <button class="tb" @click="view = (view + 3) % 4" aria-label="Tourner la vue à gauche">⟲</button>
      <button class="tb" @click="view = (view + 1) % 4" aria-label="Tourner la vue à droite">⟳</button>
      <button class="tb" @click="zoomBtn(1.25)" aria-label="Zoom avant">＋</button>
      <button class="tb" @click="zoomBtn(0.8)" aria-label="Zoom arrière">－</button>
      <button class="tb" @click="recenter">Recentrer</button>
      <span class="sep" aria-hidden="true"></span>
      <button class="tb" :disabled="!history.length" @click="undo">↶ Annuler</button>
      <button class="tb" @click="exportJson">⭳ Export</button>
      <button class="tb" @click="fileIn.click()">⭱ Import</button>
      <input ref="fileIn" type="file" accept="application/json,.json" hidden aria-label="Importer un plan JSON" @change="importJson" />
      <button class="tb danger" :disabled="!state.devices.length" @click="clear">Vider</button>
      <span class="grow"></span>
      <button class="tb" :aria-pressed="full" @click="toggleFull">{{ full ? '⤡ Quitter' : '⤢ Plein écran' }}</button>
      <button class="tb" :aria-expanded="open" aria-controls="sb-drawer" @click="open = !open">{{ open ? 'Menu ▸' : '◂ Menu' }}</button>
    </div>

    <div ref="world" class="world">
      <svg ref="svg" class="iso" :viewBox="vbStr" role="group" aria-label="Monde isométrique du réseau (déplacement : glisser le fond, zoom : molette)" :class="{ dragging: drag.on, cabling: tool === 'cable' }"
        @pointerdown="bgDown" @pointermove="bgMove" @pointerup="bgUp" @pointercancel="bgUp" @wheel.prevent="onWheel">
        <defs>
          <pattern id="sb-grid" :width="TW" :height="TH" patternUnits="userSpaceOnUse">
            <path :d="`M0,0L${TW / 2},${TH / 2}L${TW},${TH}M${TW},0L${TW / 2},${TH / 2}L0,${TH}`" class="gl" />
          </pattern>
        </defs>
        <rect :x="viewBox[0]" :y="viewBox[1]" :width="viewBox[2]" :height="viewBox[3]" class="ground" />
        <rect :x="viewBox[0]" :y="viewBox[1]" :width="viewBox[2]" :height="viewBox[3]" fill="url(#sb-grid)" />
        <polygon v-if="hoverPts" :points="hoverPts" class="hov" :class="hoverOk ? 'ok' : 'ko'" />
        <g class="wires">
          <g v-for="w in wires" :key="w.k" :class="{ hot: w.hot }" @click="tapWire(w.l)">
            <line :x1="w.x1" :y1="w.y1" :x2="w.x2" :y2="w.y2" class="hit" />
            <line :x1="w.x1" :y1="w.y1" :x2="w.x2" :y2="w.y2" class="wire" />
          </g>
        </g>
        <g v-for="{ d, u, v } in sorted" :key="d.id" class="dev" :class="{ sel: selected === d.id, from: cableFrom === d.id }" tabindex="0" role="button"
          :aria-label="cap(d)" :aria-pressed="selected === d.id" @pointerdown.prevent.stop="startDrag('move', d.id, $event)" @keydown="key($event, d)">
          <template v-for="b in [block(u, v, TYPES[d.type].h)]" :key="d.id">
            <polygon :points="b.left" :fill="TYPES[d.type].color" /><polygon :points="b.left" fill="#000" opacity=".28" />
            <polygon :points="b.right" :fill="TYPES[d.type].color" /><polygon :points="b.right" fill="#000" opacity=".5" />
            <polygon :points="b.top" :fill="TYPES[d.type].color" class="topf" />
          </template>
          <path :d="ICONS[TYPES[d.type].icon]" :transform="`translate(${center(d, TYPES[d.type].h)[0] - 10},${center(d, TYPES[d.type].h)[1] - 10}) scale(.85)`" class="ic" />
          <text :x="center(d)[0]" :y="labelY(d) + 10" class="lbl" text-anchor="middle">{{ d.name }}</text>
          <g v-for="(b, i) in bubbles(d)" :key="b.id" :transform="`translate(${center(d, TYPES[d.type].h + 24)[0] + (i - (bubbles(d).length - 1) / 2) * 24},${center(d, TYPES[d.type].h + 24)[1]})`" class="bub" :class="{ bad: b.bad }">
            <title>{{ b.label }}</title>
            <circle r="11" /><path :d="ICONS[b.icon]" transform="translate(-7,-7) scale(.58)" />
          </g>
        </g>
      </svg>
      <p v-if="!state.devices.length" class="empty">Glisse un équipement du menu de droite sur le monde<br />(ou clique dessus pour le poser). Glisse le fond pour te déplacer.</p>

      <aside id="sb-drawer" class="drawer ui" :class="{ open }" aria-label="Équipements et modules">
        <section v-for="[title, list] in groups" :key="title">
          <h3>{{ title }}</h3>
          <div class="items">
            <button v-for="t in list" :key="t" class="item" :title="TYPES[t].desc" @pointerdown.prevent="startDrag('device', t, $event)" @keydown.enter.prevent="place(t)" @keydown.space.prevent="place(t)">
              <span class="chip" :style="{ background: TYPES[t].color }"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[TYPES[t].icon]" /></svg></span>
              <span>{{ TYPES[t].short }}</span>
            </button>
          </div>
        </section>
        <section>
          <h3>Modules <small>à glisser sur un équipement</small></h3>
          <div class="items">
            <button v-for="(m, id) in MODULES" :key="id" class="item mod" :class="{ armed: armed === id }" :aria-pressed="armed === id" :title="m.desc" @pointerdown.prevent="startDrag('module', id, $event)" @keydown.enter.prevent="armed = armed === id ? null : id" @keydown.space.prevent="armed = armed === id ? null : id">
              <span class="chip m"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[m.icon]" /></svg></span>
              <span>{{ m.short }}</span>
            </button>
          </div>
        </section>
      </aside>

      <section v-if="cur" class="insp ui" aria-label="Détails de l'équipement sélectionné">
        <div class="ihead">
          <span class="chip" :style="{ background: TYPES[cur.type].color }"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[TYPES[cur.type].icon]" /></svg></span>
          <div><strong>{{ TYPES[cur.type].label }}</strong><small>{{ portTxt(cur) }}</small></div>
          <button class="tb danger" @click="removeSel">Supprimer</button>
        </div>
        <p>{{ TYPES[cur.type].desc }}</p>
        <label class="fld">Nom <input :value="cur.name" maxlength="24" @input="rename" /></label>
        <label v-if="TYPES[cur.type].host" class="chk"><input type="checkbox" :checked="cur.updated" @change="toggleUpdated" /> Système à jour (correctifs installés)</label>
        <div v-if="cur.modules.length" class="mods">
          <span v-for="m in cur.modules" :key="m" class="mchip"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[MODULES[m].icon]" /></svg>{{ MODULES[m].label }}
            <button :aria-label="`Retirer ${MODULES[m].label}`" @click="drop(m)">×</button></span>
        </div>
        <p v-else class="hint">Aucun module. Glisse un module du menu sur cet équipement.</p>
      </section>

      <p class="status ui" role="status" aria-live="polite">{{ msg || stats }}</p>
    </div>

    <div v-if="drag.on && drag.moved" class="ghost" :style="{ left: drag.x + 'px', top: drag.y + 'px' }" aria-hidden="true">
      <span class="chip" :class="{ m: drag.kind === 'module' }" :style="drag.kind !== 'module' ? { background: TYPES[drag.kind === 'move' ? byId(state, drag.id).type : drag.id].color } : {}">
        <svg viewBox="0 0 24 24"><path :d="ICONS[drag.kind === 'module' ? MODULES[drag.id].icon : TYPES[drag.kind === 'move' ? byId(state, drag.id).type : drag.id].icon]" /></svg>
      </span>
    </div>
  </div>
</template>

<style scoped>
.sb{display:flex;flex-direction:column;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:var(--bg);height:max(560px,calc(100vh - 140px))}
.sb.full,.sb:fullscreen{position:fixed;inset:0;z-index:200;height:100vh;border:0;border-radius:0}
.bar{display:flex;flex-wrap:wrap;gap:4px;align-items:center;padding:6px;border-bottom:1px solid var(--line);background:var(--card)}
.grow{flex:1}
.tb{display:inline-flex;gap:5px;align-items:center;min-height:40px;padding:0 10px;border:1px solid var(--line);border-radius:9px;background:var(--bg);color:var(--fg);font:600 13px var(--font);cursor:pointer}
@media (pointer:coarse){.tb{min-height:44px;min-width:44px}}
.tb svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.tb:hover:not(:disabled){border-color:var(--green)}.tb:disabled{opacity:.5;cursor:not-allowed}
.tb.on{background:var(--green);color:var(--on-green);border-color:var(--green)}
.tb.danger{color:#b3261e}
.sep{width:1px;height:24px;background:var(--line);margin:0 2px}
.world{position:relative;flex:1;min-height:0;overflow:hidden}
.iso{position:absolute;inset:0;width:100%;height:100%;display:block;user-select:none;touch-action:none;cursor:grab}
.iso:active{cursor:grabbing}
.ground{fill:color-mix(in srgb,var(--fg) 5%,var(--bg))}
.gl{fill:none;stroke:color-mix(in srgb,var(--fg) 20%,transparent);stroke-width:1}
.iso.cabling .dev{cursor:crosshair}
.hov{stroke-width:2;pointer-events:none}.hov.ok{fill:rgba(46,160,90,.4);stroke:#2ea05a}.hov.ko{fill:rgba(200,50,50,.35);stroke:#c83232}
.wire{stroke:color-mix(in srgb,var(--fg) 55%,transparent);stroke-width:3;stroke-linecap:round;pointer-events:none}
.hot .wire{stroke:var(--green);stroke-width:4}.hit{stroke:transparent;stroke-width:14;cursor:pointer}
.dev{cursor:grab;touch-action:none;outline:none}.dev:active{cursor:grabbing}
.dev.sel polygon.topf{stroke:var(--green);stroke-width:3}.dev.from polygon.topf{stroke:#e0a100;stroke-width:3}
.dev:focus-visible polygon.topf{stroke:var(--neon,#0af);stroke-width:3}
.dev:hover polygon.topf{filter:brightness(1.12)}
.ic{fill:none;stroke:#fff;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
.lbl{font:700 12px var(--font);fill:var(--fg);paint-order:stroke;stroke:var(--bg);stroke-width:4px;pointer-events:none}
.bub circle{fill:#fff;stroke:#2f7d6d;stroke-width:2}.bub path{fill:none;stroke:#2f7d6d;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.bub.bad circle{fill:#fdeaea;stroke:#c0392b}.bub.bad path{stroke:#c0392b}
.empty{position:absolute;inset:0;display:grid;place-content:center;text-align:center;pointer-events:none;padding:0 16px}
.drawer{position:absolute;top:8px;right:8px;max-height:calc(100% - 16px);width:min(236px,80%);overflow:auto;padding:8px;border:1px solid var(--line);border-radius:12px;background:color-mix(in srgb,var(--card) 96%,transparent);box-shadow:0 6px 24px rgba(0,0,0,.18);display:flex;flex-direction:column;justify-content:flex-start;align-content:flex-start;gap:8px;transform:translateX(calc(100% + 16px));transition:transform .22s ease;visibility:hidden}
.drawer.open{transform:none;visibility:visible}
.drawer>section{flex:none;margin:0;padding:0}
.drawer h3{margin:0 0 4px;font:700 12px var(--font)}.drawer h3 small{font-weight:500;opacity:.75;margin-left:4px}
.items{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
.item{display:grid;justify-items:center;align-content:start;gap:2px;padding:5px 2px;min-height:58px;border:1px solid var(--line);border-radius:9px;background:var(--bg);color:var(--fg);font:600 12px/1.1 var(--font);text-align:center;cursor:grab;touch-action:none}
.item:hover,.item.armed{border-color:var(--green)}.item.armed{box-shadow:0 0 0 3px color-mix(in srgb,var(--green) 28%,transparent)}
.chip{display:inline-grid;place-items:center;width:30px;height:30px;border-radius:8px;background:#555}
.chip.m{background:#2f7d6d}.chip svg{width:18px;height:18px;fill:none;stroke:#fff;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.status{position:absolute;left:50%;bottom:8px;transform:translateX(-50%);max-width:calc(100% - 24px);margin:0;padding:5px 12px;border-radius:999px;background:var(--card);border:1px solid var(--line);font:600 12px var(--font);text-align:center;pointer-events:none}
.insp{padding:10px;margin:0;position:absolute;left:8px;bottom:44px;width:min(320px,calc(100% - 16px));max-height:60%;overflow:auto;display:grid;gap:8px;padding:10px;border:1px solid var(--line);border-radius:12px;background:var(--card);box-shadow:0 6px 24px rgba(0,0,0,.18)}
.insp p{margin:0;font-size:13px}.ihead{display:flex;gap:8px;align-items:center}.ihead div{display:grid;flex:1}.ihead small{opacity:.8}
.fld{display:grid;gap:3px;font:600 12px var(--font)}.fld input{min-height:40px;padding:0 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--fg);font:inherit}
.chk{display:flex;gap:8px;align-items:center;font:600 13px var(--font)}.chk input{width:20px;height:20px;accent-color:var(--green)}
.mods{display:flex;flex-wrap:wrap;gap:5px}
.mchip{display:inline-flex;gap:5px;align-items:center;padding:3px 3px 3px 8px;border:1px solid var(--line);border-radius:999px;font:600 12px var(--font)}
.mchip svg{width:15px;height:15px;fill:none;stroke:#2f7d6d;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.mchip button{min-width:30px;min-height:30px;border:0;border-radius:50%;background:transparent;color:inherit;font-size:18px;cursor:pointer}
.hint{opacity:.8}
.ghost{position:fixed;z-index:300;pointer-events:none;transform:translate(-50%,-50%);opacity:.9}
</style>
