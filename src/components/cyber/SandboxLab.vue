<script setup>
// Démo 9 : bac à sable réseau isométrique. On glisse des équipements sur une grille, on les relie par des câbles
// et on les équipe de modules. Étape 1 : construction. Calcul 100 % local (voir lib/cyber/sandbox/model.js).
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { MODULES, N, TH, TW, TYPES, VIEWBOX, addDevice, addLink, byId, cellAt, clone, compatible, deviceAt, emptyState, equip, firstFree,
  linkKey, linksOf, moveDevice, parseState, project, removeDevice, removeLink, rot, unequip } from '../../lib/cyber/sandbox/model.js'
import { ICONS } from '../../lib/cyber/sandbox/icons.js'

const KEY = 'sandbox:v1'
const state = reactive(emptyState())
const view = ref(0) // rotation de la vue
const tool = ref('select') // select | cable | erase
const selected = ref(null)
const cableFrom = ref(null)
const armed = ref(null) // module « en main » (clic sur un module, puis clic sur un équipement)
const open = ref(true)
const msg = ref('')
const svg = ref(null)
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
const cells = computed(() => { const a = []; for (let u = 0; u < N; u++) for (let v = 0; v < N; v++) a.push({ u, v, k: u + '-' + v, pts: poly([[u, v], [u + 1, v], [u + 1, v + 1], [u, v + 1]], 0) }); return a })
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
  const f = firstFree(state)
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
    const [du, dv] = dx, [u, v] = rot(d.x, d.y, view.value), [x, y] = (() => { const t = [[u + du, v + dv]][0]; return rotBack(t[0], t[1]) })()
    if (!act((s) => (moveDevice(s, d.id, x, y) ? { ok: true } : { ok: false, msg: 'Déplacement impossible.' })).ok) return
  }
}
const rotBack = (u, v) => { const [x, y] = cellAt(...project(u + 0.5, v + 0.5), view.value) ?? [-1, -1]; return [x, y] }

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
onBeforeUnmount(stop)
const labelY = (d) => center(d, 0)[1] + TH / 2 - 2
</script>

<template>
  <div class="sb">
    <div class="bar" role="toolbar" aria-label="Outils du bac à sable">
      <button v-for="[id, label, icon] in [['select', 'Sélection', 'cursor'], ['cable', 'Câble', 'cable'], ['erase', 'Gomme', 'eraser']]" :key="id" class="tb" :class="{ on: tool === id }" :aria-pressed="tool === id" @click="setTool(id)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[icon]" /></svg>{{ label }}
      </button>
      <span class="sep" aria-hidden="true"></span>
      <button class="tb" @click="view = (view + 3) % 4" aria-label="Tourner la vue à gauche">⟲ Tourner</button>
      <button class="tb" @click="view = (view + 1) % 4" aria-label="Tourner la vue à droite">⟳ Tourner</button>
      <button class="tb" :disabled="!history.length" @click="undo">↶ Annuler</button>
      <span class="sep" aria-hidden="true"></span>
      <button class="tb" @click="exportJson">⭳ Exporter</button>
      <button class="tb" @click="fileIn.click()">⭱ Importer</button>
      <input ref="fileIn" type="file" accept="application/json,.json" hidden aria-label="Importer un plan JSON" @change="importJson" />
      <button class="tb danger" :disabled="!state.devices.length" @click="clear">Tout effacer</button>
      <button class="tb menu" :aria-expanded="open" aria-controls="sb-drawer" @click="open = !open">{{ open ? 'Fermer le menu ▸' : '◂ Équipements' }}</button>
    </div>

    <div class="stage">
      <svg ref="svg" class="iso" :viewBox="VIEWBOX.join(' ')" role="group" aria-label="Grille isométrique du réseau" :class="{ dragging: drag.on, cabling: tool === 'cable' }">
        <polygon v-for="c in cells" :key="c.k" :points="c.pts" class="tile" />
        <polygon v-if="hoverPts" :points="hoverPts" class="hov" :class="hoverOk ? 'ok' : 'ko'" />
        <g class="wires">
          <g v-for="w in wires" :key="w.k" :class="{ hot: w.hot }" @click="tapWire(w.l)">
            <line :x1="w.x1" :y1="w.y1" :x2="w.x2" :y2="w.y2" class="hit" />
            <line :x1="w.x1" :y1="w.y1" :x2="w.x2" :y2="w.y2" class="wire" />
          </g>
        </g>
        <g v-for="{ d, u, v } in sorted" :key="d.id" class="dev" :class="{ sel: selected === d.id, from: cableFrom === d.id }" tabindex="0" role="button"
          :aria-label="cap(d)" :aria-pressed="selected === d.id" @pointerdown.prevent="startDrag('move', d.id, $event)" @keydown="key($event, d)">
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
      <p v-if="!state.devices.length" class="empty">Glisse un équipement du menu de droite sur la grille<br />(ou clique dessus pour le poser au centre).</p>

      <aside id="sb-drawer" class="drawer" :class="{ open }" aria-label="Équipements et modules">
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
          <h3>Modules <small>glisse sur un équipement</small></h3>
          <div class="items">
            <button v-for="(m, id) in MODULES" :key="id" class="item mod" :class="{ armed: armed === id }" :aria-pressed="armed === id" :title="m.desc" @pointerdown.prevent="startDrag('module', id, $event)" @keydown.enter.prevent="armed = armed === id ? null : id" @keydown.space.prevent="armed = armed === id ? null : id">
              <span class="chip m"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[m.icon]" /></svg></span>
              <span>{{ m.short }}</span>
            </button>
          </div>
        </section>
      </aside>
    </div>

    <p class="status" role="status" aria-live="polite">{{ msg || stats }}</p>

    <section v-if="cur" class="insp" aria-label="Détails de l'équipement sélectionné">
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

    <div v-if="drag.on && drag.moved" class="ghost" :style="{ left: drag.x + 'px', top: drag.y + 'px' }" aria-hidden="true">
      <span class="chip" :class="{ m: drag.kind === 'module' }" :style="drag.kind !== 'module' ? { background: TYPES[drag.kind === 'move' ? byId(state, drag.id).type : drag.id].color } : {}">
        <svg viewBox="0 0 24 24"><path :d="ICONS[drag.kind === 'module' ? MODULES[drag.id].icon : TYPES[drag.kind === 'move' ? byId(state, drag.id).type : drag.id].icon]" /></svg>
      </span>
    </div>
  </div>
</template>

<style scoped>
.sb{display:grid;gap:12px}
.bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.tb{display:inline-flex;gap:6px;align-items:center;min-height:44px;padding:0 12px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--fg);font:600 13px var(--font);cursor:pointer}
.tb svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.tb:hover:not(:disabled){border-color:var(--green)}.tb:disabled{opacity:.5;cursor:not-allowed}
.tb.on{background:var(--green);color:var(--on-green);border-color:var(--green)}
.tb.danger{color:#b3261e}.tb.menu{margin-left:auto}
.sep{width:1px;align-self:stretch;background:var(--line)}
.stage{position:relative;overflow:hidden;border:1px solid var(--line);border-radius:14px;background:color-mix(in srgb,var(--fg) 4%,var(--bg))}
.iso{display:block;width:100%;height:auto;max-height:70vh;min-height:320px;user-select:none}
.iso.cabling .dev{cursor:crosshair}
.tile{fill:color-mix(in srgb,var(--fg) 7%,var(--bg));stroke:color-mix(in srgb,var(--fg) 22%,transparent);stroke-width:1}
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
.bub{pointer-events:all}
.empty{position:absolute;inset:0;display:grid;place-content:center;text-align:center;color:var(--muted,inherit);pointer-events:none;padding:0 16px}
.drawer{position:absolute;top:0;right:0;bottom:0;width:min(280px,82%);overflow:auto;padding:12px;background:var(--card);border-left:1px solid var(--line);transform:translateX(102%);transition:transform .25s ease;display:grid;gap:14px;align-content:start;z-index:2}
.drawer.open{transform:none}
.drawer h3{margin:0 0 6px;font:700 13px var(--font)}.drawer h3 small{font-weight:500;opacity:.75;margin-left:4px}
.items{display:grid;grid-template-columns:repeat(auto-fill,minmax(76px,1fr));gap:6px}
.item{display:grid;justify-items:center;gap:4px;padding:8px 4px;min-height:44px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--fg);font:600 12px/1.15 var(--font);text-align:center;cursor:grab;touch-action:none}
.item:hover,.item.armed{border-color:var(--green)}.item.armed{box-shadow:0 0 0 3px color-mix(in srgb,var(--green) 28%,transparent)}
.chip{display:inline-grid;place-items:center;width:34px;height:34px;border-radius:9px;background:#555}
.chip.m{background:#2f7d6d}.chip svg{width:20px;height:20px;fill:none;stroke:#fff;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.status{margin:0;padding:8px 12px;border-radius:10px;background:color-mix(in srgb,var(--fg) 5%,var(--bg));font:600 13px var(--font);min-height:20px}
.insp{display:grid;gap:10px;padding:14px;border:1px solid var(--line);border-radius:14px}
.insp p{margin:0}.ihead{display:flex;gap:10px;align-items:center}.ihead div{display:grid;flex:1}.ihead small{opacity:.8}
.fld{display:grid;gap:4px;font:600 13px var(--font)}.fld input{min-height:44px;padding:0 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--fg);font:inherit}
.chk{display:flex;gap:8px;align-items:center;font:600 13px var(--font)}.chk input{width:20px;height:20px;accent-color:var(--green)}
.mods{display:flex;flex-wrap:wrap;gap:6px}
.mchip{display:inline-flex;gap:6px;align-items:center;padding:4px 4px 4px 8px;border:1px solid var(--line);border-radius:999px;font:600 12px var(--font)}
.mchip svg{width:16px;height:16px;fill:none;stroke:#2f7d6d;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.mchip button{min-width:32px;min-height:32px;border:0;border-radius:50%;background:transparent;color:inherit;font-size:18px;cursor:pointer}
.hint{opacity:.8;font-size:13px}
.drawer:not(.open){visibility:hidden}
@media (min-width:900px){
  .stage{display:grid;grid-template-columns:minmax(0,1fr) auto}
  .drawer{position:relative;width:280px;transform:none;transition:none;border-top:0}
  .drawer:not(.open){display:none}
}
.ghost{position:fixed;z-index:50;pointer-events:none;transform:translate(-50%,-50%);opacity:.9}
</style>
