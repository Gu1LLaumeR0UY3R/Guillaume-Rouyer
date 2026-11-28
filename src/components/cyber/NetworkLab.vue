<script setup>
// Démo 8 : carte d'infrastructure. On pose des équipements, on les relie, on active des protections,
// puis on lance des attaques simulées pour voir ce qui passe et ce qui est bloqué. Calcul 100 % local (voir lib/cyber/netsim.js).
import { computed, reactive, ref } from 'vue'
import { ATTACKS, PRESETS, TYPES, exposed, linkKey, resilience, simulate } from '../../lib/cyber/netsim.js'

const clone = (p) => ({ nodes: JSON.parse(JSON.stringify(p.nodes)), links: p.links.map((l) => [...l]) })
const state = reactive(clone(PRESETS.fragile))
const selected = ref('web')
const ran = ref(new Set())

const ICONS = {
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  filter: 'M3 5h18l-7 8v6l-4-2v-4z',
  key: 'M8 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM10.8 12.2L20 3M16 7l3 3',
  server: 'M4.5 4h15A1.5 1.5 0 0 1 21 5.5v3A1.5 1.5 0 0 1 19.5 10h-15A1.5 1.5 0 0 1 3 8.5v-3A1.5 1.5 0 0 1 4.5 4zM4.5 14h15a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5v-3A1.5 1.5 0 0 1 4.5 14zM7 7h.01M7 17h.01',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  terminal: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM7 9l3 3-3 3M13 15h4',
  database: 'M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  archive: 'M4 4h16a1 1 0 0 1 1 1v3H3V5a1 1 0 0 1 1-1zM5 8v11h14V8M10 12h4',
}
const STATUS = { blocked: ['Bloquée', 'ok'], contained: ['Limitée', 'warn'], breached: ['Réussie', 'bad'], na: ['Sans objet', 'info'] }

const ids = computed(() => ['internet', ...Object.keys(TYPES).filter((t) => t !== 'internet' && t in state.nodes)])
const free = computed(() => Object.keys(TYPES).filter((t) => t !== 'internet' && !(t in state.nodes)))
const hasLink = (a, b) => state.links.some((l) => linkKey(l[0], l[1]) === linkKey(a, b))
const lines = computed(() => state.links.filter(([a, b]) => ids.value.includes(a) && ids.value.includes(b)).map(([a, b]) => ({ a, b, k: linkKey(a, b), hot: selected.value === a || selected.value === b })))
const exp = computed(() => new Set(exposed(state)))
const current = computed(() => (selected.value ? TYPES[selected.value] : null))
const others = computed(() => ids.value.filter((i) => i !== selected.value))
const results = computed(() => ATTACKS.filter((a) => ran.value.has(a.id)).map((a) => ({ ...a, ...simulate(state, a.id) })))
const score = computed(() => resilience(results.value))
const measures = computed(() => (selected.value && selected.value !== 'internet' ? TYPES[selected.value].hardening : []))
const done = (id) => TYPES[id].hardening.filter((h) => state.nodes[id]?.[h.id]).length

const pos = (id) => ({ left: TYPES[id].pos[0] + '%', top: TYPES[id].pos[1] + '%' })
function load(key) { const c = clone(PRESETS[key]); state.nodes = c.nodes; state.links = c.links; selected.value = key === 'vide' ? 'internet' : 'web' } // les attaques lancées restent affichées : on compare avant / après
function add(t) { state.nodes[t] = {}; selected.value = t }
function remove(t) {
  delete state.nodes[t]
  state.links = state.links.filter(([a, b]) => a !== t && b !== t)
  selected.value = 'internet'
}
function toggleLink(a, b) {
  const k = linkKey(a, b)
  state.links = hasLink(a, b) ? state.links.filter((l) => linkKey(l[0], l[1]) !== k) : [...state.links, [a, b]]
}
function toggleAttack(id) { const s = new Set(ran.value); s.has(id) ? s.delete(id) : s.add(id); ran.value = s }
const all = () => { ran.value = new Set(ATTACKS.map((a) => a.id)) }
</script>

<template>
  <div class="lab net">
    <div class="lab-card">
      <h3>1. Construis ton infrastructure</h3>
      <p class="lab-note">Ajoute des équipements, relie-les à Internet et entre eux, puis active leurs protections. Un exemple est déjà chargé : lance les attaques pour voir ce qui se passe.</p>
      <div class="lab-chips" role="group" aria-label="Exemples">
        <button v-for="(p, k) in PRESETS" :key="k" type="button" class="lab-chip" @click="load(k)">{{ p.label }}</button>
      </div>
      <div class="lab-chips" role="group" aria-label="Ajouter un équipement">
        <button v-for="t in free" :key="t" type="button" class="lab-chip" @click="add(t)">+ {{ TYPES[t].label }}</button>
        <span v-if="!free.length" class="lab-note">Tous les équipements sont posés.</span>
      </div>

      <div class="lab-scroll">
        <div class="map" role="group" aria-label="Carte de l'infrastructure">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <line v-for="l in lines" :key="l.k" :x1="TYPES[l.a].pos[0]" :y1="TYPES[l.a].pos[1]" :x2="TYPES[l.b].pos[0]" :y2="TYPES[l.b].pos[1]" :class="{ hot: l.hot }" />
          </svg>
          <button v-for="id in ids" :key="id" type="button" class="node" :class="{ sel: selected === id, danger: exp.has(id), net: id === 'internet' }" :style="pos(id)"
            :aria-pressed="selected === id" @click="selected = id">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="ICONS[TYPES[id].icon]" /></svg>
            <span>{{ TYPES[id].label }}</span>
            <i v-if="exp.has(id)" class="alert">exposé</i>
            <i v-else-if="id !== 'internet'" class="count">{{ done(id) }}/{{ TYPES[id].hardening.length }}</i>
          </button>
        </div>
      </div>
      <p class="lab-note swipe">Fais défiler la carte vers la droite pour voir tous les équipements.</p>
      <p class="lab-note">Le repère rouge « exposé » signale un équipement joignable depuis Internet sans pare-feu ni VPN devant. Le compteur indique les protections actives.</p>
    </div>

    <div v-if="current" class="lab-card" aria-live="polite">
      <h3>{{ current.label }}</h3>
      <p>{{ current.role }}</p>
      <p><strong>Pourquoi c'est important :</strong> {{ current.why }}</p>
      <fieldset v-if="others.length" class="grp">
        <legend>Relié à</legend>
        <label v-for="o in others" :key="o" class="chk"><input type="checkbox" :checked="hasLink(selected, o)" @change="toggleLink(selected, o)"> {{ TYPES[o].label }}</label>
      </fieldset>
      <fieldset v-if="measures.length" class="grp">
        <legend>Comment le protéger</legend>
        <div v-for="m in measures" :key="m.id" class="meas">
          <label class="chk"><input v-model="state.nodes[selected][m.id]" type="checkbox"> {{ m.label }}</label>
          <p class="lab-note">{{ m.tip }}</p>
        </div>
      </fieldset>
      <button v-if="selected !== 'internet'" type="button" class="lab-btn danger" @click="remove(selected)">Retirer cet équipement</button>
    </div>

    <div class="lab-card">
      <h3>2. Lance des attaques simulées</h3>
      <div class="lab-chips" role="group" aria-label="Attaques">
        <button v-for="a in ATTACKS" :key="a.id" type="button" class="lab-chip" :aria-pressed="ran.has(a.id)" @click="toggleAttack(a.id)">{{ a.label }}</button>
        <button type="button" class="lab-btn primary" @click="all">Tout lancer</button>
        <button v-if="ran.size" type="button" class="lab-btn" @click="ran = new Set()">Effacer</button>
      </div>
      <p v-if="!results.length" class="lab-note">Choisis une attaque. Les résultats se mettent à jour quand tu modifies la carte.</p>
      <template v-else>
        <p class="score"><strong>{{ score }} / {{ results.length }}</strong> attaques bloquées, limitées ou sans objet.</p>
        <ul class="res">
          <li v-for="r in results" :key="r.id">
            <div class="lab-row"><strong>{{ r.label }}</strong> <span class="lab-tag" :class="STATUS[r.status][1]">{{ STATUS[r.status][0] }}</span>
              <span v-if="r.detected === true" class="lab-tag info">Détectée</span><span v-else-if="r.detected === false" class="lab-tag warn">Non détectée</span></div>
            <p class="lab-note">{{ r.summary }}</p>
            <p>{{ r.why }}</p>
            <p v-if="r.fix && r.status !== 'blocked'" class="lab-ok"><strong>À faire :</strong> {{ r.fix }}</p>
            <p v-if="r.detectNote" class="lab-note">{{ r.detectNote }}</p>
          </li>
        </ul>
      </template>
    </div>
    <p class="lab-note">Modèle volontairement simplifié : il illustre des principes (défense en profondeur, moindre privilège, sauvegardes), il ne remplace pas un audit réel.</p>
  </div>
</template>

<style scoped>
.map{position:relative;min-width:600px;height:400px;border:1px solid var(--line);border-radius:14px;background:color-mix(in srgb,var(--fg) 3%,var(--bg));
  background-image:radial-gradient(color-mix(in srgb,var(--fg) 14%,transparent) 1px,transparent 1px);background-size:22px 22px}
.map>svg{position:absolute;inset:0;width:100%;height:100%}
.map line{stroke:color-mix(in srgb,var(--fg) 35%,transparent);stroke-width:2;vector-effect:non-scaling-stroke}
.map line.hot{stroke:var(--green);stroke-width:3.5}
.node{position:absolute;transform:translate(-50%,-50%);display:grid;justify-items:center;gap:2px;min-width:104px;min-height:62px;padding:8px 10px;border:2px solid var(--line);border-radius:12px;background:var(--card);color:var(--fg);font:600 12px/1.2 var(--font);cursor:pointer;text-align:center}
.node:hover{border-color:var(--green)}
.node.sel{border-color:var(--green);box-shadow:0 0 0 3px color-mix(in srgb,var(--green) 28%,transparent)}
.node.net{background:color-mix(in srgb,#c0392b 10%,var(--card))}
.node.danger{border-color:#c0392b}
.node:focus-visible{outline:3px solid var(--neon);outline-offset:2px}
.node .alert,.node .count{position:absolute;top:-9px;right:-6px;padding:1px 7px;border-radius:999px;font:700 11px var(--font);font-style:normal}
.node .alert{background:#c0392b;color:#fff}
.node .count{background:var(--green);color:var(--on-green)}
.swipe{display:none}
@media (max-width:700px){.swipe{display:block}}
.grp{margin:0;padding:12px 14px;border:1px solid var(--line);border-radius:12px;display:grid;gap:8px}
.grp legend{padding:0 6px;font:700 13px var(--font)}
.chk{display:flex!important;align-items:center;gap:10px;min-height:32px;font-weight:500;font-size:15px}
.chk input{width:20px;height:20px;accent-color:var(--green)}
.meas p{margin:0 0 4px 30px}
.score{margin:0;font-size:18px}
.res{list-style:none;margin:0;padding:0;display:grid;gap:12px}
.res li{padding:14px 16px;border:1px solid var(--line);border-radius:12px;display:grid;gap:6px}
</style>
