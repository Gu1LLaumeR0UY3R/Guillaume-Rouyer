<script setup>
// Bac à sable réseau isométrique : monde infini, glisser-déposer, câbles à angle droit, modules, fiche d'équipement.
// Calcul 100 % local (voir lib/cyber/sandbox/model.js).
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { MODULES, POLICIES, TH, TW, TYPES, VLANS, addDevice, addLink, byId, cellAt, checklist, compatible, deviceAt, emptyState, equip, firstFree,
  linkKey, linksOf, moveDevice, parseState, project, removeDevice, removeLink, rot, setVlan, unequip, unrot, vlanCapable } from '../../lib/cyber/sandbox/model.js'
import { ICONS } from '../../lib/cyber/sandbox/icons.js'
import { runTests } from '../../lib/cyber/sandbox/sim.js'
import { PRESETS, buildPreset } from '../../lib/cyber/sandbox/presets.js'
import { unlock } from '../../lib/achievements.js'

const emit = defineEmits(['exit'])
const KEY = 'sandbox:v1'
const state = reactive(emptyState())
const view = ref(0) // rotation de la vue
const tool = ref('select') // select | cable | erase
const selected = ref(null)
const cableFrom = ref(null)
const ptr = ref(null) // case sous le pointeur (aperçu du câble)
const armed = ref(null) // module « en main »
const open = ref(typeof window === 'undefined' || window.innerWidth >= 900)
const msg = ref('')
const svg = ref(null)
const world = ref(null)
const ghost = ref(null)
const size = reactive({ w: 1000, h: 600 })
const cam = reactive({ x: 0, y: 150, z: 1 })
const drag = reactive({ on: false, kind: '', id: '', moved: false, cell: null })
const history = ref([])
const fileIn = ref(null)
const dlg = ref(null)
const modalId = ref(null)
const mtab = ref('apercu')

const viewBox = computed(() => { const w = size.w / cam.z, h = size.h / cam.z; return [cam.x - w / 2, cam.y - h / 2, w, h] })
const vbStr = computed(() => viewBox.value.map((n) => Math.round(n * 10) / 10).join(' '))
const say = (t) => { msg.value = t }

function replace(s) { state.devices = s.devices; state.links = s.links; state.seq = s.seq }
function undo() {
  const last = history.value.pop()
  if (!last) return say('Rien à annuler.')
  replace(JSON.parse(last)); if (!byId(state, selected.value)) selected.value = null
  cableFrom.value = null; say('Dernière action annulée.')
}
let fromPreset = null // identifiant de l'exemple chargé, tant que l'utilisateur n'a rien modifié
function checkAch() {
  if (state.devices.length) unlock('architecte')
  if (state.links.length) unlock('cabliste')
  if (state.devices.some((d) => d.vlan > 1)) unlock('segmenteur')
  if (state.devices.reduce((n, d) => n + d.modules.length, 0) >= 10) unlock('durcisseur')
}
function act(fn) {
  const before = JSON.stringify(state)
  const r = fn(state)
  if (r && r.ok === false) { say(r.msg); return r }
  history.value.push(before); if (history.value.length > 60) history.value.shift()
  fromPreset = null; checkAch()
  return r ?? { ok: true }
}
onMounted(() => { try { const s = parseState(localStorage.getItem(KEY)); if (s) replace(s) } catch { /* stockage indisponible */ } })
watch(() => [state.devices, state.links], () => { try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* ignoré */ } }, { deep: true })

// ---------- géométrie d'affichage ----------
const sorted = computed(() => state.devices.map((d) => { const [u, v] = rot(d.x, d.y, view.value); return { d, u, v } }).sort((a, b) => a.u + a.v - (b.u + b.v)))
const occupied = computed(() => new Set(sorted.value.map((e) => e.u + ',' + e.v)))
const P = (pts, z = 3) => pts.map(([u, v]) => project(u + 0.5, v + 0.5, z).map((n) => Math.round(n * 10) / 10).join(',')).join(' ')
function poly(c, z) { return c.map(([u, v]) => project(u, v, z).map((n) => Math.round(n * 10) / 10).join(',')).join(' ') }
function block(u, v, h) {
  const i = 0.14, a = u + i, b = u + 1 - i, c = v + i, e = v + 1 - i
  return { top: poly([[a, c], [b, c], [b, e], [a, e]], h), left: poly([[a, e], [b, e]], h) + ' ' + poly([[b, e], [a, e]], 0), right: poly([[b, e], [b, c]], h) + ' ' + poly([[b, c], [b, e]], 0) }
}
const center = (d, z = 0) => { const [u, v] = rot(d.x, d.y, view.value); return project(u + 0.5, v + 0.5, z) }
const labelY = (d) => center(d, 0)[1] + TH / 2 + 8

// Câble à angle droit : on suit les axes de la grille (un seul coude), en évitant si possible de traverser un autre équipement.
function route(ua, va, ub, vb) {
  const a = [[ua, va], [ub, va], [ub, vb]], b = [[ua, va], [ua, vb], [ub, vb]]
  const hits = (p) => {
    let n = 0
    for (let k = 0; k < 2; k++) {
      const [u0, v0] = p[k], [u1, v1] = p[k + 1], du = Math.sign(u1 - u0), dv = Math.sign(v1 - v0)
      for (let u = u0, v = v0; u !== u1 || v !== v1;) { u += du; v += dv; if (occupied.value.has(u + ',' + v) && !(u === ub && v === vb)) n++ }
    }
    return n
  }
  return hits(b) < hits(a) ? b : a
}
function plugs(pts) {
  const out = []
  for (const [i, j] of [[0, 1], [pts.length - 1, pts.length - 2]]) {
    let k = j; while (k >= 0 && k < pts.length && pts[k][0] === pts[i][0] && pts[k][1] === pts[i][1]) k += j > i ? 1 : -1
    const q = pts[k] ?? pts[i], du = Math.sign(q[0] - pts[i][0]), dv = Math.sign(q[1] - pts[i][1])
    out.push(project(pts[i][0] + 0.5 + du * 0.5, pts[i][1] + 0.5 + dv * 0.5, 3).map((n) => Math.round(n * 10) / 10))
  }
  return out
}
const wires = computed(() => state.links.map((l) => {
  const A = byId(state, l.a), B = byId(state, l.b), [ua, va] = rot(A.x, A.y, view.value), [ub, vb] = rot(B.x, B.y, view.value)
  const pts = route(ua, va, ub, vb)
  return { k: linkKey(l.a, l.b), l, pts: P(pts), dots: plugs(pts), hot: selected.value === l.a || selected.value === l.b }
}))
const preview = computed(() => {
  if (tool.value !== 'cable' || !cableFrom.value || !ptr.value) return null
  const A = byId(state, cableFrom.value); if (!A) return null
  const [ua, va] = rot(A.x, A.y, view.value), [ub, vb] = rot(ptr.value[0], ptr.value[1], view.value)
  if (ua === ub && va === vb) return null
  return P(route(ua, va, ub, vb))
})
const canLink = (a, b) => a !== b && !state.links.some((l) => linkKey(l.a, l.b) === linkKey(a, b)) && linksOf(state, a).length < TYPES[byId(state, a).type].ports && linksOf(state, b).length < TYPES[byId(state, b).type].ports
const tgt = (d) => (!cableFrom.value || tool.value !== 'cable' ? '' : d.id === cableFrom.value ? 'from' : canLink(cableFrom.value, d.id) ? 'tgt-ok' : 'tgt-ko')
const portDots = (d) => Array.from({ length: TYPES[d.type].ports }, (_, i) => i < linksOf(state, d.id).length)

// Petites bulles au-dessus des machines : une par module, plus une bulle rouge si le système n'est pas à jour
const bubbles = (d) => {
  const list = []
  if (TYPES[d.type].host && !d.updated) list.push({ id: '!', icon: 'warn', bad: true, label: 'Pas à jour' })
  d.modules.forEach((m) => list.push({ id: m, icon: MODULES[m].icon, label: MODULES[m].short }))
  return list
}
const cap = (d) => `${d.name}, ${TYPES[d.type].label}` + (d.vlan ? `, VLAN ${d.vlan}` : '') + (d.modules.length ? `, ${d.modules.length} module(s)` : '') + (TYPES[d.type].host && !d.updated ? ', pas à jour' : '')
const tile = (u, v) => poly([[u + 0.04, v + 0.04], [u + 0.96, v + 0.04], [u + 0.96, v + 0.96], [u + 0.04, v + 0.96]], 0)
const vlabel = (d) => `VLAN ${d.vlan}`

const hoverPts = computed(() => {
  if (!drag.on || !drag.moved || !drag.cell) return ''
  const [u, v] = rot(drag.cell[0], drag.cell[1], view.value)
  return poly([[u, v], [u + 1, v], [u + 1, v + 1], [u, v + 1]], 0)
})
const hoverOk = computed(() => {
  if (!drag.cell) return false
  const t = deviceAt(state, drag.cell[0], drag.cell[1])
  if (drag.kind === 'module') return !!t && compatible(drag.id, t.type) && !t.modules.includes(drag.id)
  if (drag.kind === 'vlan') return !!t && vlanCapable(t.type) && t.vlan !== Number(drag.id)
  if (drag.kind === 'move') return !t || t.id === drag.id
  return !t
})
const banner = computed(() => {
  if (armed.value?.startsWith('vlan:')) return { cls: 'mod', txt: `VLAN ${armed.value.slice(5)} en main : clique sur une machine ou une borne Wi-Fi` }
  if (armed.value) return { cls: 'mod', txt: `« ${MODULES[armed.value].label} » en main : clique sur un équipement compatible` }
  if (tool.value === 'cable') return { cls: 'cab', txt: cableFrom.value ? '2. Clique sur l’équipement à relier (vert = possible, rouge = impossible)' : '1. Clique sur le premier équipement à relier' }
  if (tool.value === 'erase') return { cls: 'era', txt: 'Gomme : clique sur un équipement ou un câble pour le supprimer' }
  return null
})

// ---------- glisser-déposer (rafraîchi une fois par image pour rester fluide) ----------
const pos = { x: 0, y: 0, sx: 0, sy: 0 }
let raf = 0
function toCell(x, y) {
  const el = svg.value
  if (!el) return null
  const r = el.getBoundingClientRect()
  if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null
  if (document.elementFromPoint(x, y)?.closest('.ui')) return null
  const q = new DOMPoint(x, y).matrixTransform(el.getScreenCTM().inverse())
  return cellAt(q.x, q.y, view.value)
}
const same = (a, b) => (a === b) || (a && b && a[0] === b[0] && a[1] === b[1])
function startDrag(kind, id, e) {
  if (e.button > 0) return
  Object.assign(drag, { on: true, kind, id, moved: false, cell: null })
  pos.x = pos.sx = e.clientX; pos.y = pos.sy = e.clientY
  window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', stop)
}
function frame() {
  raf = 0
  if (!drag.on) return
  if (ghost.value) ghost.value.style.transform = `translate(${pos.x}px,${pos.y}px) translate(-50%,-50%)`
  const c = drag.moved ? toCell(pos.x, pos.y) : null
  if (!same(c, drag.cell)) drag.cell = c
}
function onMove(e) {
  pos.x = e.clientX; pos.y = e.clientY
  if (!drag.moved && Math.hypot(pos.x - pos.sx, pos.y - pos.sy) > 6) drag.moved = true
  if (!raf) raf = requestAnimationFrame(frame)
}
function stop() { drag.on = false; drag.moved = false; drag.cell = null; window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', stop) }
function onUp(e) {
  const { kind, id, moved } = drag
  const c = moved ? toCell(e.clientX, e.clientY) : null
  stop()
  if (!moved) {
    if (kind === 'device') place(id)
    else if (kind === 'module' || kind === 'vlan') { const a = kind === 'vlan' ? 'vlan:' + id : id; armed.value = armed.value === a ? null : a; tool.value = 'select'; cableFrom.value = null; say('') }
    else if (kind === 'move') tapDevice(id)
    return
  }
  if (!c) { if (kind === 'move') say('Déposé hors de la grille : rien n’a bougé.'); return }
  if (kind === 'device') { const r = act((s) => addDevice(s, id, c[0], c[1])); if (r.ok) { selected.value = r.device.id; say(`${TYPES[id].label} posé.`) } }
  else if (kind === 'move') { const d = byId(state, id); if (d && (d.x !== c[0] || d.y !== c[1])) act((s) => (moveDevice(s, id, c[0], c[1]) ? { ok: true } : { ok: false, msg: 'Case occupée.' })); selected.value = id }
  else if (kind === 'vlan') { const t = deviceAt(state, c[0], c[1]); const r = act((s) => setVlan(s, t?.id, Number(id))); if (r.ok) { selected.value = t.id; say(`« ${t.name} » passe dans le VLAN ${id} (${VLANS[id].name}).`) } else if (!t) say('Dépose le VLAN sur une machine ou une borne Wi-Fi.') }
  else if (kind === 'module') { const t = deviceAt(state, c[0], c[1]); const r = act((s) => equip(s, t?.id, id)); if (r.ok) { selected.value = t.id; say(`« ${MODULES[id].label} » installé sur ${t.name}.`) } }
}
function place(type) {
  const [cx, cy] = cellAt(cam.x, cam.y, view.value) ?? [0, 0]
  const f = firstFree(state, cx, cy)
  if (!f) return say('Plus de place.')
  const r = act((s) => addDevice(s, type, f[0], f[1]))
  if (r.ok) { selected.value = r.device.id; say(`${TYPES[type].label} posé au centre de la vue.`) }
}

// ---------- clics sur les équipements ----------
let lastTap = { id: '', t: 0 }
function tapDevice(id) {
  if (armed.value?.startsWith('vlan:')) {
    const v = Number(armed.value.slice(5)); const r = act((s) => setVlan(s, id, v)); if (r.ok) say(`VLAN ${v} appliqué.`)
    selected.value = id; return
  }
  if (armed.value) {
    const r = act((s) => equip(s, id, armed.value)); if (r.ok) say(`« ${MODULES[armed.value].label} » installé.`)
    selected.value = id; return
  }
  if (tool.value === 'erase') { act((s) => removeDevice(s, id)); if (selected.value === id) selected.value = null; return say('Équipement supprimé.') }
  if (tool.value === 'cable') {
    if (!cableFrom.value) { cableFrom.value = id; selected.value = id; return }
    if (cableFrom.value === id) { cableFrom.value = null; return say('Câble annulé.') }
    const a = cableFrom.value
    const r = act((s) => addLink(s, a, id)); if (r.ok) { say('Câble branché. Tu peux en relier un autre.'); cableFrom.value = null }
    return
  }
  const now = performance.now()
  selected.value = id
  if (lastTap.id === id && now - lastTap.t < 380) { lastTap = { id: '', t: 0 }; openModal(id) } else lastTap = { id, t: now }
}
// Gomme continue : on maintient le clic et on passe sur les équipements ou les câbles
let sweep = null
function startSweep(e) {
  sweep = { before: JSON.stringify(state), n: 0 }
  eraseAt(e.clientX, e.clientY)
  window.addEventListener('pointermove', sweepMove); window.addEventListener('pointerup', endSweep); window.addEventListener('pointercancel', endSweep)
}
function eraseAt(x, y) {
  const el = document.elementFromPoint(x, y)?.closest('[data-dev],[data-wire]')
  if (!el) return
  if (el.dataset.dev) { if (byId(state, el.dataset.dev)) { removeDevice(state, el.dataset.dev); sweep.n++; if (selected.value === el.dataset.dev) selected.value = null } }
  else { const [a, b] = el.dataset.wire.split('|'); if (state.links.some((l) => linkKey(l.a, l.b) === el.dataset.wire)) { removeLink(state, a, b); sweep.n++ } }
}
const sweepMove = (e) => eraseAt(e.clientX, e.clientY)
function endSweep() {
  window.removeEventListener('pointermove', sweepMove); window.removeEventListener('pointerup', endSweep); window.removeEventListener('pointercancel', endSweep)
  if (sweep?.n) { history.value.push(sweep.before); if (history.value.length > 60) history.value.shift(); say(`${sweep.n} élément(s) effacé(s).`) }
  sweep = null
}
function devDown(d, e) { if (tool.value === 'erase' && e.button === 0) startSweep(e); else startDrag('move', d.id, e) }
function wireDown(e) { if (tool.value === 'erase' && e.button === 0) { e.stopPropagation(); startSweep(e) } }
function setTool(t) { tool.value = t; cableFrom.value = null; armed.value = null; ptr.value = null; say('') }
function key(e, d) {
  const dx = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
  if (e.key === 'Enter') { e.preventDefault(); if (tool.value === 'select' && !armed.value) { selected.value = d.id; openModal(d.id) } else tapDevice(d.id) }
  else if (e.key === ' ') { e.preventDefault(); tapDevice(d.id) }
  else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); act((s) => removeDevice(s, d.id)); selected.value = null; say('Équipement supprimé.') }
  else if (dx) {
    e.preventDefault()
    const [u, v] = rot(d.x, d.y, view.value), [x, y] = unrot(u + dx[0], v + dx[1], view.value)
    act((s) => (moveDevice(s, d.id, x, y) ? { ok: true } : { ok: false, msg: 'Déplacement impossible.' }))
  }
}

// ---------- fiche de l'équipement (fenêtre modale) ----------
const md = computed(() => byId(state, modalId.value))
const list = computed(() => (md.value ? checklist(md.value) : null))
const hasNet = computed(() => !!md.value && (vlanCapable(md.value.type) || md.value.type === 'firewall'))
const setV = (v) => act((s) => setVlan(s, modalId.value, v))
const setPolicy = (p) => act(() => { md.value.policy = p })
const mAvail = computed(() => (md.value ? Object.keys(MODULES).filter((m) => compatible(m, md.value.type)) : []))
const mLinks = computed(() => (md.value ? linksOf(state, md.value.id).map((l) => byId(state, l.a === md.value.id ? l.b : l.a)) : []))
const scoreCls = (p) => (p >= 80 ? 'good' : p >= 50 ? 'mid' : 'low')
function openModal(id) { modalId.value = id; mtab.value = 'apercu'; nextTick(() => { if (dlg.value && !dlg.value.open) dlg.value.showModal() }) }
function closeModal() { dlg.value?.close() }
const onDlgClose = () => { modalId.value = null }
const dlgClick = (e) => { if (e.target === dlg.value) closeModal() }
const rename = (e) => { if (md.value) md.value.name = e.target.value.slice(0, 24) }
const toggleUpdated = () => { const d = md.value; if (d) act(() => { d.updated = !d.updated }) }
const install = (m) => act((s) => equip(s, modalId.value, m))
const uninstall = (m) => act((s) => { unequip(s, modalId.value, m) })
const unlink = (o) => act((s) => { removeLink(s, modalId.value, o.id) })
function deleteFromModal() { const id = modalId.value; closeModal(); act((s) => removeDevice(s, id)); if (selected.value === id) selected.value = null; say('Équipement supprimé.') }

// ---------- caméra ----------
const ZMIN = 0.3, ZMAX = 2.5
function zoomAt(f, px, py) {
  const r = svg.value.getBoundingClientRect(), nz = Math.min(ZMAX, Math.max(ZMIN, cam.z * f))
  const wx = cam.x - size.w / (2 * cam.z) + (px - r.left) / cam.z, wy = cam.y - size.h / (2 * cam.z) + (py - r.top) / cam.z
  cam.z = nz; cam.x = wx - (px - r.left) / nz + size.w / (2 * nz); cam.y = wy - (py - r.top) / nz + size.h / (2 * nz)
}
const zoomBtn = (f) => { const r = svg.value.getBoundingClientRect(); zoomAt(f, r.left + r.width / 2, r.top + r.height / 2) }
const onWheel = (e) => zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY)
function recenter() {
  if (!state.devices.length) { Object.assign(cam, { x: 0, y: 150, z: 1 }); return }
  const pts = state.devices.map((d) => { const [u, v] = rot(d.x, d.y, view.value); return project(u + 0.5, v + 0.5, 20) })
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  cam.x = (x0 + x1) / 2 + (open.value ? 110 : 0); cam.y = (y0 + y1) / 2 - 20
  cam.z = Math.min(1.4, Math.max(ZMIN, Math.min(size.w / (x1 - x0 + 520), size.h / (y1 - y0 + 340))))
}
const pans = new Map(); let pan = null, panRaf = 0
function bgDown(e) {
  if (e.target.closest('.dev') || (tool.value === 'erase' && e.target.closest('.wires'))) return
  e.currentTarget.setPointerCapture?.(e.pointerId)
  pans.set(e.pointerId, [e.clientX, e.clientY])
  pan = { x: cam.x, y: cam.y, sx: e.clientX, sy: e.clientY, d: 0, z: cam.z, moved: false, px: e.clientX, py: e.clientY }
  if (pans.size === 2) { const [a, b] = [...pans.values()]; pan.d = Math.hypot(a[0] - b[0], a[1] - b[1]) }
}
function panFrame() {
  panRaf = 0
  if (!pan) return
  cam.x = pan.x - (pan.px - pan.sx) / cam.z; cam.y = pan.y - (pan.py - pan.sy) / cam.z
}
function bgMove(e) {
  if (tool.value === 'cable' && cableFrom.value) { const c = toCell(e.clientX, e.clientY); if (!same(c, ptr.value)) ptr.value = c }
  if (!pans.has(e.pointerId)) return
  pans.set(e.pointerId, [e.clientX, e.clientY])
  if (pans.size === 2 && pan.d) {
    const [a, b] = [...pans.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1])
    zoomAt((pan.z * d / pan.d) / cam.z, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); return
  }
  if (pans.size > 1) return
  if (Math.hypot(e.clientX - pan.sx, e.clientY - pan.sy) > 4) pan.moved = true
  if (pan.moved) { pan.px = e.clientX; pan.py = e.clientY; if (!panRaf) panRaf = requestAnimationFrame(panFrame) }
}
function bgUp(e) {
  const was = pans.has(e.pointerId); pans.delete(e.pointerId)
  if (was && pan && !pan.moved && pans.size === 0) { selected.value = null; cableFrom.value = null; armed.value = null }
  if (pans.size === 0) pan = null
}
let ro
onMounted(() => {
  ro = new ResizeObserver(([en]) => { size.w = Math.max(200, en.contentRect.width); size.h = Math.max(200, en.contentRect.height) })
  ro.observe(world.value)
  const r = world.value.getBoundingClientRect(); size.w = r.width || 1000; size.h = r.height || 600
  recenter()
})
onBeforeUnmount(() => { token++; stop(); endSweep(); ro?.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(panRaf) })

// ---------- test de la simulation (bouton rouge) ----------
const rep_ = ref(null)
const panel = ref(false)
const running = ref(false)
const stale = ref(false)
const shown = ref(0)
const flagsOn = ref(false)
const fx = ref([])
const pkEl = ref(null)
let token = 0, fxId = 0
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const flagOf = (d) => (rep_.value && flagsOn.value && !stale.value ? rep_.value.flags[d.id] : undefined)
const verdict = computed(() => { const sc = rep_.value?.score ?? 0; return sc >= 90 ? 'Très solide' : sc >= 70 ? 'Correct, des progrès possibles' : sc >= 40 ? 'Fragile' : 'Critique' })
const counts = computed(() => { const r = rep_.value?.results ?? []; return { bad: r.filter((x) => x.status === 'bad').length, warn: r.filter((x) => x.status === 'warn').length, ok: r.filter((x) => x.status === 'ok').length } })
watch(() => [state.devices, state.links], () => { if (!rep_.value) return; if (running.value) stopRun(); stale.value = true }, { deep: true })

function nodePoly(path, kind) {
  const pts = []
  for (let i = 0; i < path.length - 1; i++) {
    const A = byId(state, path[i]), B = byId(state, path[i + 1])
    if (!A || !B) continue
    let seg
    if (kind === 'radio' || !state.links.some((l) => linkKey(l.a, l.b) === linkKey(A.id, B.id))) seg = [center(A, 6), center(B, 6)]
    else { const [ua, va] = rot(A.x, A.y, view.value), [ub, vb] = rot(B.x, B.y, view.value); seg = route(ua, va, ub, vb).map(([u, v]) => project(u + 0.5, v + 0.5, 6)) }
    pts.push(...(pts.length ? seg.slice(1) : seg))
  }
  return pts
}
const COLORS = { legit: '#2ea05a', attack: '#d33', mail: '#d33', radio: '#d33', lateral: '#e08a1e' }
function fly(poly, color, tk) {
  return new Promise((res) => {
    const segs = []; let L = 0
    for (let i = 1; i < poly.length; i++) { const d = Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]); segs.push(d); L += d }
    const dur = Math.min(1500, Math.max(450, L / 0.6)), t0 = performance.now(), el = pkEl.value
    el.setAttribute('fill', color); el.setAttribute('visibility', 'visible')
    const tick = (t) => {
      if (tk !== token) { el.setAttribute('visibility', 'hidden'); return res(false) }
      const f = Math.min(1, (t - t0) / dur); let d = f * L, i = 0
      while (i < segs.length - 1 && d > segs[i]) { d -= segs[i]; i++ }
      const a = poly[i], b = poly[i + 1] ?? poly[i], k = segs[i] ? d / segs[i] : 0
      el.setAttribute('cx', a[0] + (b[0] - a[0]) * k); el.setAttribute('cy', a[1] + (b[1] - a[1]) * k)
      if (f < 1) requestAnimationFrame(tick); else { el.setAttribute('visibility', 'hidden'); res(true) }
    }
    requestAnimationFrame(tick)
  })
}
function burst(pt, kind) { const id = ++fxId; fx.value.push({ id, x: pt[0], y: pt[1], kind }); setTimeout(() => { fx.value = fx.value.filter((f) => f.id !== id) }, 1100) }
async function playStep(st, tk) {
  const poly = nodePoly(st.path, st.kind)
  if (poly.length < 2) return
  if (!(await fly(poly, COLORS[st.kind] ?? '#d33', tk))) return
  burst(poly[poly.length - 1], st.outcome === 'pass' ? 'ok' : st.outcome === 'hit' ? 'hit' : 'block')
  await wait(380)
}
async function runSim() {
  if (running.value) return stopRun()
  const out = runTests(state)
  rep_.value = out; stale.value = false; shown.value = 0; flagsOn.value = false; panel.value = true
  if (!out.ready || !out.results.length) return
  unlock('testeur')
  running.value = true; const tk = ++token
  for (let i = 0; i < out.results.length; i++) {
    for (const st of out.results[i].steps.slice(0, 4)) { await playStep(st, tk); if (tk !== token) return }
    shown.value = i + 1; await wait(200)
  }
  running.value = false; flagsOn.value = true
  const n = state.devices.length
  if (out.results.filter((r) => r.status === 'bad').length >= 3) unlock('chasseur')
  if (!fromPreset) { if (out.score >= 90 && n >= 8) unlock('forteresse'); if (out.score >= 100 && n >= 10) unlock('sansfaille') }
}
function stopRun() { token++; running.value = false; shown.value = rep_.value?.results.length ?? 0; flagsOn.value = true; pkEl.value?.setAttribute('visibility', 'hidden') }
async function replay(r) {
  if (running.value || stale.value) return
  const tk = ++token; running.value = true
  for (const st of r.steps.slice(0, 5)) { await playStep(st, tk); if (tk !== token) return }
  running.value = false
}
const ST = { ok: ['✓', 'Sûr'], warn: ['!', 'À surveiller'], bad: ['✕', 'Faille'] }

// ---------- exemples de réseaux ----------
const pdlg = ref(null)
const openPresets = () => pdlg.value?.showModal()
function loadPreset(p) {
  history.value.push(JSON.stringify(state)); if (history.value.length > 60) history.value.shift()
  replace(buildPreset(p)); selected.value = null; cableFrom.value = null; armed.value = null; setTool('select')
  rep_.value = null; panel.value = false; stale.value = false; fromPreset = p.id
  pdlg.value?.close(); say(`Exemple chargé : ${p.title}. ${p.hint}`)
  nextTick(recenter)
  try {
    const seen = new Set(JSON.parse(localStorage.getItem('sandbox:cases') ?? '[]')); seen.add(p.id)
    localStorage.setItem('sandbox:cases', JSON.stringify([...seen]))
    if (seen.size >= 4) unlock('exemples')
  } catch { /* stockage indisponible */ }
}

// ---------- divers ----------
function clear() { if (state.devices.length && confirm('Tout effacer ?')) { act((s) => { s.devices = []; s.links = [] }); selected.value = null; say('Plan vidé.') } }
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
  history.value.push(JSON.stringify(state)); replace(s); selected.value = null; say('Plan importé.'); recenter()
}
const groups = [
  ['Accès et filtrage', ['internet', 'attacker', 'router', 'firewall', 'vpn', 'wifi', 'switch']],
  ['Machines', ['pc', 'laptop', 'server', 'db', 'backup', 'iot']],
]
const stats = computed(() => `${state.devices.length} équipement(s) · ${state.links.length} câble(s) · double-clic sur un équipement pour ouvrir sa fiche`)
const ghostIcon = computed(() => (drag.kind === 'vlan' ? 'switch' : drag.kind === 'module' ? MODULES[drag.id]?.icon : TYPES[drag.kind === 'move' ? byId(state, drag.id)?.type : drag.id]?.icon))
const ghostColor = computed(() => (drag.kind === 'vlan' ? VLANS[drag.id]?.color : drag.kind === 'module' ? '#2f7d6d' : TYPES[drag.kind === 'move' ? byId(state, drag.id)?.type : drag.id]?.color))
</script>

<template>
  <div class="sb">
    <h1 class="sr">Bac à sable réseau isométrique</h1>
    <div class="bar" role="toolbar" aria-label="Outils du bac à sable">
      <button class="tb" @click="emit('exit')">← Outils</button>
      <span class="sep" aria-hidden="true"></span>
      <button v-for="[id, label, icon] in [['select', 'Sélection', 'cursor'], ['cable', 'Câble', 'cable'], ['erase', 'Gomme', 'eraser']]" :key="id" class="tb" :class="[{ on: tool === id }, id]" :aria-pressed="tool === id" @click="setTool(id)">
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
      <button class="tb" @click="openPresets">Exemples</button>
      <button class="tb danger" :disabled="!state.devices.length" @click="clear">Vider</button>
      <span class="grow"></span>
      <button v-if="rep_ && !panel" class="tb" @click="panel = true">Rapport</button>
      <button class="tb test" :class="{ run: running }" @click="runSim"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="running ? ICONS.stop : ICONS.play" /></svg>{{ running ? 'Arrêter' : 'Tester la simulation' }}</button>
    </div>

    <div ref="world" class="world">
      <svg ref="svg" class="iso" :viewBox="vbStr" role="group" aria-label="Monde isométrique du réseau (déplacement : glisser le fond, zoom : molette)"
        :class="{ cabling: tool === 'cable', erasing: tool === 'erase' }" @pointerdown="bgDown" @pointermove="bgMove" @pointerup="bgUp" @pointercancel="bgUp" @wheel.prevent="onWheel">
        <defs>
          <pattern id="sb-grid" :width="TW" :height="TH" patternUnits="userSpaceOnUse">
            <path :d="`M0,0L${TW / 2},${TH / 2}L${TW},${TH}M${TW},0L${TW / 2},${TH / 2}L0,${TH}`" class="gl" />
          </pattern>
          <filter id="sb-shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-opacity=".28" /></filter>
        </defs>
        <rect :x="viewBox[0]" :y="viewBox[1]" :width="viewBox[2]" :height="viewBox[3]" class="ground" />
        <rect :x="viewBox[0]" :y="viewBox[1]" :width="viewBox[2]" :height="viewBox[3]" fill="url(#sb-grid)" />
        <polygon v-if="hoverPts" :points="hoverPts" class="hov" :class="hoverOk ? 'ok' : 'ko'" />
        <g class="wires">
          <g v-for="w in wires" :key="w.k" :class="{ hot: w.hot }" :data-wire="w.k" @pointerdown="wireDown">
            <polyline :points="w.pts" class="hit" />
            <polyline :points="w.pts" class="wire" />
            <circle v-for="(c, i) in w.dots" :key="i" :cx="c[0]" :cy="c[1]" r="5" class="plug" />
          </g>
          <polyline v-if="preview" :points="preview" class="wire pre" />
        </g>
        <g v-for="{ d, u, v } in sorted" :key="d.id" class="dev" :class="[{ sel: selected === d.id }, tgt(d)]" tabindex="0" role="button"
          :aria-label="cap(d)" :aria-pressed="selected === d.id" @pointerdown.prevent.stop="devDown(d, $event)" @keydown="key($event, d)" :data-dev="d.id">
          <polygon v-if="d.vlan" :points="tile(u, v)" :fill="VLANS[d.vlan].color" class="vtile" />
          <template v-for="b in [block(u, v, TYPES[d.type].h)]" :key="d.id">
            <polygon :points="b.left" :fill="TYPES[d.type].color" /><polygon :points="b.left" fill="#000" opacity=".28" />
            <polygon :points="b.right" :fill="TYPES[d.type].color" /><polygon :points="b.right" fill="#000" opacity=".5" />
            <polygon :points="b.top" :fill="TYPES[d.type].color" class="topf" />
          </template>
          <path :d="ICONS[TYPES[d.type].icon]" :transform="`translate(${center(d, TYPES[d.type].h)[0] - 10},${center(d, TYPES[d.type].h)[1] - 10}) scale(.85)`" class="ic" />
          <text :x="center(d)[0]" :y="labelY(d)" class="lbl" text-anchor="middle">{{ d.name }}</text>
          <g v-if="d.vlan" class="vtag"><circle :cx="center(d)[0] - vlabel(d).length * 3.3 - 6" :cy="labelY(d) + 9" r="4.5" :fill="VLANS[d.vlan].color" /><text :x="center(d)[0] + 2" :y="labelY(d) + 13" text-anchor="middle" class="lbl s">{{ vlabel(d) }}</text></g>
          <g v-if="tool === 'cable'" class="ports">
            <circle v-for="(used, i) in portDots(d)" :key="i" :cx="center(d)[0] + (i - (portDots(d).length - 1) / 2) * 11" :cy="labelY(d) + (d.vlan ? 24 : 11)" r="4" :class="{ used }" />
          </g>
        </g>
        <g class="bubs">
          <template v-for="{ d } in sorted" :key="d.id">
            <g v-for="(b, i) in bubbles(d)" :key="b.id" :transform="`translate(${center(d, TYPES[d.type].h + 24)[0] + (i - (bubbles(d).length - 1) / 2) * 24},${center(d, TYPES[d.type].h + 24)[1]})`" class="bub" :class="{ bad: b.bad }">
              <title>{{ b.label }}</title>
              <circle r="11" /><path :d="ICONS[b.icon]" transform="translate(-7,-7) scale(.58)" />
            </g>
            <g v-if="flagOf(d)" :transform="`translate(${center(d, TYPES[d.type].h + 10)[0] + 22},${center(d, TYPES[d.type].h + 10)[1] - 6})`" class="flag" :class="flagOf(d)">
              <title>{{ flagOf(d) === 'bad' ? 'Compromis' : 'À surveiller' }}</title>
              <circle r="12" /><path :d="ICONS[flagOf(d) === 'bad' ? 'skull' : 'warn']" transform="translate(-8,-8) scale(.66)" />
            </g>
          </template>
        </g>
        <g class="fx">
          <circle v-for="f in fx" :key="f.id" :cx="f.x" :cy="f.y" r="8" class="burst" :class="f.kind" />
        </g>
        <circle ref="pkEl" r="7" class="pkt" visibility="hidden" cx="0" cy="0" />
      </svg>

      <p v-if="banner" class="mode ui" :class="banner.cls" role="status">{{ banner.txt }}</p>
      <p v-if="!state.devices.length" class="empty">Glisse un équipement du menu de droite sur le monde<br />(ou clique dessus pour le poser). Glisse le fond pour te déplacer.</p>

      <div class="dwrap ui" :class="{ open }">
        <button class="handle" :aria-expanded="open" aria-controls="sb-drawer" :aria-label="open ? 'Fermer le menu des équipements' : 'Ouvrir le menu des équipements'" @click="open = !open">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="open ? 'M9 5l7 7-7 7' : 'M15 5l-7 7 7 7'" /></svg>
        </button>
        <aside id="sb-drawer" class="drawer" aria-label="Équipements et modules">
          <section v-for="[title, items] in groups" :key="title">
            <h2>{{ title }}</h2>
            <div class="items">
              <button v-for="t in items" :key="t" class="item" :title="TYPES[t].desc" @pointerdown.prevent="startDrag('device', t, $event)" @keydown.enter.prevent="place(t)" @keydown.space.prevent="place(t)">
                <span class="chip" :style="{ background: TYPES[t].color }"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[TYPES[t].icon]" /></svg></span>
                <span>{{ TYPES[t].short }}</span>
              </button>
            </div>
          </section>
          <section>
            <h2>Modules <small>à glisser sur un équipement</small></h2>
            <div class="items">
              <button v-for="(m, id) in MODULES" :key="id" class="item mod" :class="{ armed: armed === id }" :aria-pressed="armed === id" :title="m.desc" @pointerdown.prevent="startDrag('module', id, $event)" @keydown.enter.prevent="armed = armed === id ? null : id" @keydown.space.prevent="armed = armed === id ? null : id">
                <span class="chip m"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[m.icon]" /></svg></span>
                <span>{{ m.short }}</span>
              </button>
            </div>
          </section>
          <section>
            <h2>VLAN <small>à glisser sur une machine</small></h2>
            <div class="items">
              <button v-for="(v, id) in VLANS" :key="id" class="item vl" :class="{ armed: armed === 'vlan:' + id }" :aria-pressed="armed === 'vlan:' + id" :title="`${v.name} : ${v.desc}`" @pointerdown.prevent="startDrag('vlan', id, $event)" @keydown.enter.prevent="armed = armed === 'vlan:' + id ? null : 'vlan:' + id" @keydown.space.prevent="armed = armed === 'vlan:' + id ? null : 'vlan:' + id">
                <span class="chip" :style="{ background: v.color }"><b>{{ id }}</b></span>
                <span>{{ v.short }}</span>
              </button>
            </div>
          </section>
        </aside>
      </div>

      <section v-if="rep_ && panel" class="report ui" aria-label="Résultat du test">
        <header class="rhead">
          <div v-if="rep_.ready && rep_.results.length && shown >= rep_.results.length" class="rscore" :class="rep_.score >= 70 ? 'good' : rep_.score >= 40 ? 'mid' : 'low'"><strong>{{ rep_.score }}</strong><small>/100</small></div>
          <div class="rt"><h2>Résultat du test</h2>
            <p v-if="rep_.msg">{{ rep_.msg }}</p>
            <p v-else-if="shown < rep_.results.length">Attaques en cours… {{ shown }} / {{ rep_.results.length }}</p>
            <p v-else><strong>{{ verdict }}</strong> · {{ counts.bad }} faille(s), {{ counts.warn }} alerte(s), {{ counts.ok }} sûr(s)</p></div>
          <button class="tb" aria-label="Fermer le rapport" @click="panel = false">✕</button>
        </header>
        <p v-if="stale" class="stale">Le plan a changé depuis le test : relance-le pour mettre le rapport à jour.</p>
        <ul class="rlist">
          <li v-for="(r, i) in rep_.results" :key="r.id" :class="i < shown ? r.status : 'wait'">
            <button class="ritem" :disabled="i >= shown || running || stale" @click="replay(r)">
              <span class="rbadge" aria-hidden="true">{{ i < shown ? ST[r.status][0] : '…' }}</span>
              <span class="rbody"><strong>{{ r.title }} <em v-if="i < shown">{{ ST[r.status][1] }}</em></strong>
                <small v-if="i < shown">{{ r.text }}</small><small v-else>{{ r.goal }}</small>
                <small v-if="i < shown && r.fix" class="fix">Correctif : {{ r.fix }}</small></span>
            </button>
          </li>
        </ul>
        <p v-if="shown >= rep_.results.length && rep_.results.length" class="hint">Clique sur un scénario pour revoir l'attaque.</p>
      </section>

      <p class="status ui" role="status" aria-live="polite">{{ msg || stats }}</p>
    </div>

    <div ref="ghost" class="ghost" :style="{ display: drag.on && drag.moved ? 'block' : 'none' }" aria-hidden="true">
      <span class="chip" :style="{ background: ghostColor }"><svg viewBox="0 0 24 24"><path :d="ICONS[ghostIcon] ?? ''" /></svg></span>
    </div>

    <dialog ref="pdlg" class="dlg wide" aria-labelledby="pd-title" @click="(e) => e.target === pdlg && pdlg.close()">
      <div class="dbox">
        <header class="dhead"><div class="dtitle"><h2 id="pd-title">Exemples de réseaux</h2><p>Chaque exemple est volontairement imparfait : charge-le, lance le test, puis corrige.</p></div><button class="tb" @click="pdlg.close()">Fermer ✕</button></header>
        <ul class="plist">
          <li v-for="p in PRESETS" :key="p.id">
            <div class="ptop"><strong>{{ p.title }}</strong><span class="lvl">{{ p.level }}</span></div>
            <div class="tags"><span v-for="t in p.tags" :key="t">{{ t }}</span></div>
            <p>{{ p.desc }}</p>
            <p class="try"><strong>À essayer :</strong> {{ p.hint }}</p>
            <button class="tb on" @click="loadPreset(p)">Charger cet exemple</button>
          </li>
        </ul>
      </div>
    </dialog>

    <dialog ref="dlg" class="dlg" aria-labelledby="dlg-title" @close="onDlgClose" @click="dlgClick">
      <div v-if="md" class="dbox">
        <header class="dhead">
          <span class="chip big" :style="{ background: TYPES[md.type].color }"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[TYPES[md.type].icon]" /></svg></span>
          <div class="dtitle"><h2 id="dlg-title">{{ md.name }}</h2><p>{{ TYPES[md.type].label }} · {{ mLinks.length }} / {{ TYPES[md.type].ports }} port(s) utilisé(s)</p></div>
          <button class="tb" @click="closeModal">Fermer ✕</button>
        </header>
        <div class="dtabs" role="tablist" aria-label="Sections de la fiche">
          <button v-for="[id, l] in [['apercu', 'Aperçu'], ['modules', 'Modules'], ['liens', 'Connexions'], ...(hasNet ? [['reseau', 'Réseau']] : [])]" :key="id" role="tab" :aria-selected="mtab === id" :class="{ on: mtab === id }" @click="mtab = id">{{ l }}</button>
        </div>

        <div v-if="mtab === 'apercu'" class="dpane" role="tabpanel">
          <p class="dd">{{ TYPES[md.type].desc }}</p>
          <label class="fld">Nom de l'équipement <input :value="md.name" maxlength="24" @input="rename" /></label>
          <div class="score" :class="scoreCls(list.pct)">
            <div class="ring" :style="{ '--p': list.pct }"><strong>{{ list.pct }}%</strong></div>
            <div><strong>Niveau de protection</strong><p>{{ list.done }} mesure(s) sur {{ list.total }} recommandée(s) pour ce type d'équipement.</p></div>
          </div>
          <label v-if="TYPES[md.type].host" class="sw">
            <input type="checkbox" :checked="md.updated" @change="toggleUpdated" />
            <span><strong>{{ md.updated ? 'Système à jour' : 'Système en retard de correctifs' }}</strong>
              <small>{{ md.updated ? 'Les failles connues sont corrigées.' : 'Des failles connues peuvent être exploitées par un attaquant.' }}</small></span>
          </label>
          <ul class="check">
            <li v-for="i in list.items" :key="i.id" :class="{ done: i.done }">
              <span class="tick" aria-hidden="true">{{ i.done ? '✓' : '✗' }}</span>
              {{ i.kind === 'update' ? 'Correctifs de sécurité installés' : MODULES[i.id].label }}
              <button v-if="!i.done && i.kind === 'module'" class="mini" @click="install(i.id)">Installer</button>
            </li>
          </ul>
        </div>

        <div v-else-if="mtab === 'modules'" class="dpane" role="tabpanel">
          <p class="dd">Modules compatibles avec un(e) {{ TYPES[md.type].label.toLowerCase() }}. Les modules installés apparaissent dans une bulle au-dessus de l'équipement.</p>
          <ul class="mlist">
            <li v-for="m in mAvail" :key="m" :class="{ on: md.modules.includes(m) }">
              <span class="chip m"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[MODULES[m].icon]" /></svg></span>
              <span class="mt"><strong>{{ MODULES[m].label }}</strong><small>{{ MODULES[m].desc }}</small></span>
              <button v-if="md.modules.includes(m)" class="tb danger" @click="uninstall(m)">Retirer</button>
              <button v-else class="tb" @click="install(m)">Installer</button>
            </li>
          </ul>
          <p v-if="!mAvail.length" class="dd">Aucun module ne s'applique à ce type d'équipement.</p>
        </div>

        <div v-else-if="mtab === 'reseau'" class="dpane" role="tabpanel">
          <template v-if="md.vlan !== undefined">
            <p class="dd">Un VLAN sépare le trafic d'un même réseau physique : deux machines de VLAN différents ne se parlent que si un routeur ou un pare-feu l'autorise.</p>
            <ul class="mlist">
              <li v-for="(v, id) in VLANS" :key="id" :class="{ on: md.vlan === Number(id) }">
                <span class="chip" :style="{ background: v.color }"><b>{{ id }}</b></span>
                <span class="mt"><strong>{{ v.name }}</strong><small>{{ v.desc }}</small></span>
                <span v-if="md.vlan === Number(id)" class="cur">Actuel</span>
                <button v-else class="tb" @click="setV(Number(id))">Choisir</button>
              </li>
            </ul>
          </template>
          <template v-else-if="md.type === 'firewall'">
            <p class="dd">La politique décide ce que le pare-feu laisse passer entre Internet, la DMZ et les réseaux internes.</p>
            <ul class="mlist">
              <li v-for="(l, id) in POLICIES" :key="id" :class="{ on: md.policy === id }">
                <span class="mt"><strong>{{ l }}</strong><small>{{ id === 'strict' ? "Internet n'atteint que le serveur web de la DMZ. La DMZ, les invités et les objets ne peuvent pas aller vers le réseau interne." : "Tout passe partout : le pare-feu ne protège plus rien. Utile pour voir ce que ça change." }}</small></span>
                <span v-if="md.policy === id" class="cur">Actuel</span>
                <button v-else class="tb" @click="setPolicy(id)">Choisir</button>
              </li>
            </ul>
          </template>
        </div>

        <div v-else class="dpane" role="tabpanel">
          <p class="dd">Câbles branchés sur cet équipement. Pour en ajouter, utilise l'outil « Câble » sur la grille.</p>
          <ul class="mlist">
            <li v-for="o in mLinks" :key="o.id">
              <span class="chip" :style="{ background: TYPES[o.type].color }"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[TYPES[o.type].icon]" /></svg></span>
              <span class="mt"><strong>{{ o.name }}</strong><small>{{ TYPES[o.type].label }}</small></span>
              <button class="tb danger" @click="unlink(o)">Débrancher</button>
            </li>
          </ul>
          <p v-if="!mLinks.length" class="dd">Aucun câble : cet équipement est isolé.</p>
        </div>

        <footer class="dfoot"><button class="tb danger" @click="deleteFromModal">Supprimer l'équipement</button></footer>
      </div>
    </dialog>
  </div>
</template>

<style scoped>
.sr{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.sb{display:flex;flex-direction:column;height:100%;background:var(--bg)}
.bar{display:flex;flex-wrap:wrap;gap:4px;align-items:center;padding:6px 8px;border-bottom:1px solid var(--line);background:var(--card)}
.tb{display:inline-flex;gap:5px;align-items:center;min-height:40px;padding:0 10px;border:1px solid var(--line);border-radius:9px;background:var(--bg);color:var(--fg);font:600 13px var(--font);cursor:pointer}
@media (pointer:coarse){.tb{min-height:44px;min-width:44px}}
.tb svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.tb:hover:not(:disabled){border-color:var(--green)}.tb:disabled{opacity:.5;cursor:not-allowed}
.tb.on{background:var(--green);color:var(--on-green);border-color:var(--green)}
.tb.on.erase{background:#b3261e;border-color:#b3261e;color:#fff}
.tb.danger{color:#b3261e}
.sep{width:1px;height:24px;background:var(--line);margin:0 2px}
.world{position:relative;flex:1;min-height:0;overflow:hidden}
.iso{position:absolute;inset:0;width:100%;height:100%;display:block;user-select:none;touch-action:none;cursor:grab}
.iso:active{cursor:grabbing}
.ground{fill:color-mix(in srgb,var(--fg) 5%,var(--bg))}
.gl{fill:none;stroke:color-mix(in srgb,var(--fg) 20%,transparent);stroke-width:1}
.hov{stroke-width:2;pointer-events:none}.hov.ok{fill:rgba(46,160,90,.4);stroke:#2ea05a}.hov.ko{fill:rgba(200,50,50,.35);stroke:#c83232}
.wire{fill:none;stroke:color-mix(in srgb,var(--fg) 60%,transparent);stroke-width:4;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
.wire.pre{stroke:#e0a100;stroke-dasharray:8 6;stroke-width:3}
.plug{fill:var(--bg);stroke:color-mix(in srgb,var(--fg) 60%,transparent);stroke-width:3;pointer-events:none}
.hot .wire{stroke:var(--green)}.hot .plug{stroke:var(--green)}
.hit{fill:none;stroke:transparent;stroke-width:16;cursor:pointer}
.iso.erasing{cursor:not-allowed}
.iso.erasing .wires g:hover .wire,.iso.erasing .wires g:hover .plug{stroke:#c0392b}
.iso.erasing .wires g:hover .wire{stroke-width:6}
.iso.erasing .dev:hover polygon.topf{stroke:#c0392b;stroke-width:4;filter:none}
.dev{cursor:grab;touch-action:none;outline:none}.dev:active{cursor:grabbing}
.iso.cabling .dev{cursor:crosshair}
.dev.sel polygon.topf{stroke:var(--green);stroke-width:3}
.dev.from polygon.topf{stroke:#e0a100;stroke-width:4}
.dev.tgt-ok polygon.topf{stroke:#2ea05a;stroke-width:3}.dev.tgt-ko{opacity:.45;cursor:not-allowed}
.dev:focus-visible polygon.topf{stroke:var(--neon,#0af);stroke-width:3}
.dev:hover polygon.topf{filter:brightness(1.12)}
.ic{fill:none;stroke:#fff;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
.lbl{font:700 12px var(--font);fill:var(--fg);paint-order:stroke;stroke:var(--bg);stroke-width:4px;pointer-events:none}
.ports circle{fill:var(--bg);stroke:var(--fg);stroke-width:1.5;pointer-events:none}.ports circle.used{fill:var(--fg)}
.mode{position:absolute;top:10px;left:50%;transform:translateX(-50%);max-width:calc(100% - 100px);margin:0;padding:7px 14px;border-radius:999px;font:700 13px var(--font);color:#fff;pointer-events:none;text-align:center;box-shadow:0 4px 14px rgba(0,0,0,.25)}
.mode.cab{background:#2f6f4f}.mode.era{background:#b3261e}.mode.mod{background:#2f7d6d}
.empty{position:absolute;inset:0;display:grid;place-content:center;text-align:center;pointer-events:none;padding:0 16px}
/* Panneau latéral : la flèche reste toujours visible au milieu du bord, même panneau fermé */
.dwrap{position:absolute;top:8px;right:8px;bottom:8px;width:min(236px,78%);display:flex;align-items:center;transform:translateX(calc(100% + 8px));transition:transform .28s cubic-bezier(.22,.8,.3,1);pointer-events:none}
.dwrap.open{transform:none}
.handle{position:absolute;left:-34px;top:50%;transform:translateY(-50%);z-index:1;display:grid;place-items:center;width:34px;height:72px;padding:0;border:1px solid var(--line);border-right:0;border-radius:12px 0 0 12px;background:var(--card);color:var(--fg);cursor:pointer;pointer-events:auto;box-shadow:-3px 2px 10px rgba(0,0,0,.14)}
.dwrap.open .handle{box-shadow:none}
.handle:hover{background:var(--green);color:var(--on-green)}
.handle svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round}
.drawer{pointer-events:auto;width:100%;max-height:100%;overflow:auto;padding:8px;border:1px solid var(--line);border-radius:12px;background:var(--card);box-shadow:0 6px 24px rgba(0,0,0,.18);display:flex;flex-direction:column;justify-content:flex-start;gap:8px}
.drawer>section{flex:none;margin:0;padding:0}
.drawer h2{margin:0 0 4px;font:700 12px var(--font)}.drawer h2 small{font-weight:500;opacity:.75;margin-left:4px}
.items{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
.item{display:grid;justify-items:center;align-content:start;gap:2px;padding:5px 2px;min-height:58px;border:1px solid var(--line);border-radius:9px;background:var(--bg);color:var(--fg);font:600 12px/1.1 var(--font);text-align:center;cursor:grab;touch-action:none}
.item:hover,.item.armed{border-color:var(--green)}.item.armed{box-shadow:0 0 0 3px color-mix(in srgb,var(--green) 28%,transparent)}
.chip{display:inline-grid;place-items:center;flex:none;width:30px;height:30px;border-radius:8px;background:#555}
.chip.m{background:#2f7d6d}.chip.big{width:48px;height:48px;border-radius:12px}
.chip svg{width:18px;height:18px;fill:none;stroke:#fff;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.chip.big svg{width:28px;height:28px}
.status{position:absolute;left:50%;bottom:8px;transform:translateX(-50%);max-width:calc(100% - 24px);margin:0;padding:5px 12px;border-radius:999px;background:var(--card);border:1px solid var(--line);font:600 12px var(--font);text-align:center;pointer-events:none}
.vtile{opacity:.5;stroke:#000;stroke-opacity:.15;pointer-events:none}
.lbl.s{font-size:12px;font-weight:600}
.flag circle{fill:#fff;stroke:#c0392b;stroke-width:2.5}.flag path{fill:none;stroke:#c0392b;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.flag.warn circle{stroke:#e0a100}.flag.warn path{stroke:#b47d00}
.flag.bad circle{animation:pulse 1.2s ease-in-out infinite}
@keyframes pulse{50%{stroke-width:5}}
.bub circle{fill:#fff;stroke:#2f7d6d;stroke-width:2}.bub path{fill:none;stroke:#2f7d6d;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.bub.bad circle{fill:#fdeaea;stroke:#c0392b}.bub.bad path{stroke:#c0392b}
.bubs{pointer-events:none}
.pkt{stroke:#fff;stroke-width:2.5;filter:drop-shadow(0 0 4px rgba(0,0,0,.45));pointer-events:none}
.burst{fill:none;stroke-width:4;transform-box:fill-box;transform-origin:center;animation:burst 1s ease-out forwards;pointer-events:none}
.burst.ok{stroke:#2ea05a}.burst.block{stroke:#e0a100}.burst.hit{stroke:#c0392b}
@keyframes burst{from{transform:scale(.6);opacity:1}to{transform:scale(4);opacity:0}}
.tb.test{background:#c0392b;border-color:#c0392b;color:#fff;font-weight:700;box-shadow:0 2px 10px rgba(192,57,43,.45)}
.tb.test:hover:not(:disabled){background:#a5301f;border-color:#a5301f}.tb.test.run{background:#555;border-color:#555}
.chip b{color:#fff;font:700 13px var(--font)}
.report{position:absolute;left:8px;top:8px;bottom:44px;width:min(400px,calc(100% - 16px));max-height:calc(100% - 52px);display:flex;flex-direction:column;margin:0;padding:0;overflow:hidden;border:1px solid var(--line);border-radius:12px;background:var(--card);box-shadow:0 6px 24px rgba(0,0,0,.22)}
.rhead{display:flex;gap:10px;align-items:center;padding:10px 12px;border-bottom:1px solid var(--line)}
.rt{flex:1;min-width:0}.rt h2{margin:0;font-size:16px}.rt p{margin:2px 0 0;font-size:13px}
.rscore{display:grid;place-items:center;flex:none;width:58px;height:58px;border-radius:50%;border:5px solid #2ea05a;line-height:1}.rscore.mid{border-color:#e0a100}.rscore.low{border-color:#c0392b}
.rscore strong{font-size:18px}.rscore small{font-size:12px;opacity:.75}
.stale{margin:0;padding:6px 12px;background:#fff4d6;color:#6b4a00;font:600 12px var(--font)}
.rlist{flex:1;overflow:auto;margin:0;padding:6px;list-style:none;display:grid;gap:5px;align-content:start}
.rlist li{border:1px solid var(--line);border-radius:10px}
.rlist li.bad{border-color:#c0392b}.rlist li.warn{border-color:#e0a100}.rlist li.ok{border-color:#2ea05a}.rlist li.wait{opacity:.55}
.ritem{display:flex;gap:10px;align-items:flex-start;width:100%;padding:9px 10px;border:0;background:none;color:var(--fg);text-align:left;font:inherit;cursor:pointer}
.ritem:disabled{cursor:default}
.rbadge{display:grid;place-items:center;flex:none;width:26px;height:26px;border-radius:50%;background:color-mix(in srgb,var(--fg) 14%,transparent);font:700 13px var(--font)}
.bad .rbadge{background:#c0392b;color:#fff}.warn .rbadge{background:#e0a100;color:#241a00}.ok .rbadge{background:#2ea05a;color:#fff}
.rbody{display:grid;gap:2px;min-width:0}.rbody strong{font-size:14px}.rbody em{margin-left:6px;font:600 12px var(--font);font-style:normal;opacity:.8}
.rbody small{font-size:12px;line-height:1.35}.rbody .fix{color:var(--green);font-weight:600}
.report .hint{margin:0;padding:6px 12px 10px;font-size:12px}
.cur{padding:3px 10px;border-radius:999px;background:var(--green);color:var(--on-green);font:700 12px var(--font)}
.ghost{position:fixed;left:0;top:0;z-index:300;pointer-events:none;opacity:.9}
/* Fenêtre de l'équipement */
.dlg{width:min(680px,calc(100vw - 24px));max-height:calc(100dvh - 24px);padding:0;border:1px solid var(--line);border-radius:16px;background:var(--card);color:var(--fg);box-shadow:0 20px 60px rgba(0,0,0,.4)}
.dlg::backdrop{background:rgba(0,0,0,.5)}
.dbox{display:flex;flex-direction:column;max-height:calc(100dvh - 24px)}
.dhead{display:flex;gap:12px;align-items:center;padding:16px 18px;border-bottom:1px solid var(--line)}
.dtitle{flex:1;min-width:0}.dtitle h2{margin:0;font-size:22px;overflow-wrap:anywhere}.dtitle p{margin:2px 0 0;opacity:.8;font-size:14px}
.dtabs{display:flex;gap:4px;padding:8px 18px 0;border-bottom:1px solid var(--line)}
.dtabs button{min-height:44px;padding:0 16px;border:0;border-bottom:3px solid transparent;background:none;color:var(--fg);font:600 14px var(--font);cursor:pointer}
.dtabs button.on{border-bottom-color:var(--green);color:var(--green)}
.dpane{display:grid;gap:14px;align-content:start;padding:18px;overflow:auto;min-height:280px}
.dd{margin:0;color:var(--muted)}
.fld{display:grid;gap:4px;font:600 13px var(--font)}.fld input{min-height:44px;padding:0 12px;border:1px solid var(--line);border-radius:9px;background:var(--bg);color:var(--fg);font:inherit}
.score{display:flex;gap:16px;align-items:center;padding:14px;border:1px solid var(--line);border-radius:12px}
.score p{margin:2px 0 0;font-size:14px}
.ring{--c:#2ea05a;display:grid;place-items:center;flex:none;width:64px;height:64px;border-radius:50%;background:conic-gradient(var(--c) calc(var(--p) * 1%),color-mix(in srgb,var(--fg) 14%,transparent) 0)}
.ring strong{display:grid;place-items:center;width:48px;height:48px;border-radius:50%;background:var(--card);font-size:14px}
.score.mid .ring{--c:#e0a100}.score.low .ring{--c:#c0392b}
.sw{display:flex;gap:12px;align-items:center;padding:12px 14px;border:1px solid var(--line);border-radius:12px;cursor:pointer}
.sw input{width:24px;height:24px;accent-color:var(--green)}.sw span{display:grid}.sw small{opacity:.8}
.check{display:grid;gap:6px;margin:0;padding:0;list-style:none}
.check li{display:flex;gap:10px;align-items:center;min-height:36px;color:#b3261e;font-weight:600}
.check li.done{color:var(--fg);font-weight:500}
.tick{display:grid;place-items:center;flex:none;width:24px;height:24px;border-radius:50%;background:color-mix(in srgb,#c0392b 14%,transparent);font-size:13px}
.check li.done .tick{background:color-mix(in srgb,#2ea05a 20%,transparent);color:#1f7a45}
.mini{margin-left:auto;min-height:32px;padding:0 12px;border:1px solid var(--green);border-radius:8px;background:none;color:var(--green);font:700 12px var(--font);cursor:pointer}
.mini:hover{background:var(--green);color:var(--on-green)}
.mlist{display:grid;gap:8px;margin:0;padding:0;list-style:none}
.mlist li{display:flex;gap:12px;align-items:center;padding:10px 12px;border:1px solid var(--line);border-radius:12px}
.mlist li.on{border-color:var(--green);background:color-mix(in srgb,var(--green) 8%,transparent)}
.mt{display:grid;flex:1;min-width:0}.mt small{opacity:.8;font-size:13px}
.dlg.wide{width:min(900px,calc(100vw - 24px))}
.plist{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px;margin:0;padding:16px 18px;list-style:none;overflow:auto}
.plist li{display:flex;flex-direction:column;gap:8px;padding:14px;border:1px solid var(--line);border-radius:12px}
.plist p{margin:0;font-size:14px}.plist .try{color:var(--green)}.plist li .tb{margin-top:auto;justify-content:center}
.ptop{display:flex;gap:8px;justify-content:space-between;align-items:baseline}.lvl{font:600 12px var(--font);opacity:.8}
.tags{display:flex;flex-wrap:wrap;gap:4px}.tags span{padding:2px 8px;border-radius:999px;background:color-mix(in srgb,var(--green) 12%,transparent);font:600 12px var(--font)}
.dfoot{display:flex;justify-content:flex-end;padding:12px 18px;border-top:1px solid var(--line)}
</style>
