<script setup>
// Page « 418 I'm a teapot » (RFC 2324) : une théière à incliner pour remplir une tasse. Succès cachés : visite, tasse parfaite, débordement.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { lang } from '../i18n/index.js'
import { unlock } from '../lib/achievements.js'


const TXT = {
  fr: { sub: 'Je suis une théière.', lead: 'Le serveur refuse de préparer du café : il est, de façon permanente, une théière (RFC 2324).', pour: 'Verser le thé', hold: 'Maintiens appuyé (ou Espace) pour verser, relâche pour arrêter.', drink: 'Boire', wipe: 'Essuyer la table', home: 'Retour à l\'accueil', empty: 'La tasse est vide.', fill: 'Remplissage', ok: 'Parfait : la tasse est pleine, pas une goutte de perdue !', low: 'Encore un peu…', high: 'Presque au bord…', spill: 'Oups, ça déborde !', gone: 'Tasse vidée. Délicieux.', clean: 'Table essuyée.', level: 'Niveau de la tasse' },
  en: { sub: 'I’m a teapot.', lead: 'The server refuses to brew coffee: it is, permanently, a teapot (RFC 2324).', pour: 'Pour tea', hold: 'Hold down (or Space) to pour, release to stop.', drink: 'Drink', wipe: 'Wipe the table', home: 'Back to home', empty: 'The cup is empty.', fill: 'Filling', ok: 'Perfect: the cup is full, not a drop wasted!', low: 'A little more…', high: 'Almost at the brim…', spill: 'Oops, it is overflowing!', gone: 'Cup emptied. Delicious.', clean: 'Table wiped.', level: 'Cup level' },
}
const tx = computed(() => TXT[lang.value] ?? TXT.fr)

const pouring = ref(false)
const level = ref(0) // 0-100 : tasse pleine à 100
const spill = ref(0) // 0-100 : flaque sur la table
const msg = ref('')
let raf = 0, last = 0, spilled = false
const MAX = 100

function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now
  if (pouring.value) {
    if (level.value < MAX) level.value = Math.min(MAX + 0.01, level.value + dt * 16)
    else { spill.value = Math.min(100, spill.value + dt * 30); if (!spilled) { spilled = true; unlock('debordement'); msg.value = tx.value.spill } }
  }
  raf = requestAnimationFrame(loop)
}
function start() { if (!pouring.value) { pouring.value = true; msg.value = tx.value.fill } }
function stop() {
  if (!pouring.value) return
  pouring.value = false
  if (spill.value > 0) { msg.value = tx.value.spill; return }
  if (level.value >= 88 && level.value <= MAX + 0.02) { msg.value = tx.value.ok; unlock('the') }
  else msg.value = level.value > 70 ? tx.value.high : tx.value.low
}
const onKeyDown = (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); start() } }
const onKeyUp = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); stop() } }
function drink() { pouring.value = false; level.value = 0; spilled = spill.value > 0; msg.value = tx.value.gone }
function wipe() { spill.value = 0; spilled = false; msg.value = tx.value.clean }

onMounted(() => { unlock('theiere'); try { console.log('%c☕ cafe()', 'color:#9a9a9a') } catch { /* console indisponible */ }; last = performance.now(); raf = requestAnimationFrame(loop); msg.value = tx.value.empty; window.addEventListener('pointerup', stop); window.addEventListener('blur', stop) })
onBeforeUnmount(() => { cancelAnimationFrame(raf); window.removeEventListener('pointerup', stop); window.removeEventListener('blur', stop) })

// Géométrie : la théière pivote autour de son coin bas-droit ; le jet part de l'extrémité du bec et tombe dans la tasse.
const ANGLE = 24, PX = 50, PY = 50, TIP = [117, -47], POT = [276, 292]
const rad = (ANGLE * Math.PI) / 180
const tipX = POT[0] + PX + (TIP[0] - PX) * Math.cos(rad) - (TIP[1] - PY) * Math.sin(rad)
const tipY = POT[1] - 34 + PY + (TIP[0] - PX) * Math.sin(rad) + (TIP[1] - PY) * Math.cos(rad)
const surface = computed(() => 366 - Math.min(level.value, MAX) * 0.5)
const pct = computed(() => Math.round(Math.min(level.value, MAX)))
</script>

<template>
  <section class="container tp">
    <p class="code" aria-hidden="true">418</p>
    <h1>{{ tx.sub }}</h1>
    <p class="lead">{{ tx.lead }}</p>

    <figure class="scene">
      <svg viewBox="0 170 600 230" role="img" :aria-label="`${tx.sub} ${tx.level} : ${pct} %`">
        <defs>
          <clipPath id="tp-cup"><path d="M388 318h84l-7 48a10 10 0 0 1-10 8h-50a10 10 0 0 1-10-8z" /></clipPath>
          <linearGradient id="tp-body" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9f3ec" /><stop offset="1" stop-color="#9ec8ae" /></linearGradient>
        </defs>
        <ellipse cx="300" cy="384" rx="270" ry="10" class="shadow" />
        <!-- flaque -->
        <ellipse cx="430" cy="382" :rx="20 + spill * 1.6" :ry="2 + spill * 0.07" class="puddle" :opacity="spill > 0 ? 1 : 0" />
        <!-- tasse -->
        <ellipse cx="430" cy="376" rx="62" ry="7" class="saucer" />
        <g clip-path="url(#tp-cup)">
          <rect x="380" y="316" width="100" height="62" class="cup-in" />
          <rect x="380" :y="surface" width="100" :height="380 - surface" class="tea" />
        </g>
        <path d="M388 318h84l-7 48a10 10 0 0 1-10 8h-50a10 10 0 0 1-10-8z" class="cup" />
        <path d="M472 326h8a13 13 0 0 1 0 26h-12" class="cup-handle" />
        <path v-if="spill > 0" d="M470 318v50" class="drip" />
        <!-- vapeur -->
        <g v-if="level > 4" class="steam" aria-hidden="true">
          <path d="M412 304c-8-10 8-16 0-28" /><path d="M432 306c-8-10 8-16 0-30" style="animation-delay:.6s" /><path d="M452 304c-8-10 8-16 0-28" style="animation-delay:1.2s" />
        </g>
        <!-- jet -->
        <path v-if="pouring && level <= MAX + 0.02 || pouring && spill > 0" :d="`M${tipX} ${tipY}Q${tipX + 14} ${tipY + 40} 430 ${Math.min(surface, 366)}`" class="stream" />
        <!-- théière -->
        <g :transform="`translate(${POT[0]} ${POT[1] - (pouring ? 34 : 0)}) rotate(${pouring ? ANGLE : 0} ${PX} ${PY})`" class="pot">
          <path d="M-66 -22C-112 -30-112 34-62 30" class="handle" />
          <path d="M58-8C85-10 95-30 112-50l10 6C108-20 95 5 62 22z" class="spout" />
          <ellipse cx="0" cy="0" rx="70" ry="55" fill="url(#tp-body)" class="body" />
          <path d="M-48 -50a48 14 0 0 1 96 0z" class="lid" /><circle cx="0" cy="-66" r="8" class="knob" />
          <path d="M-40 -16c18 10 62 10 80 0" class="band" />
          <circle cx="-14" cy="-6" r="2.4" class="eye" /><circle cx="14" cy="-6" r="2.4" class="eye" /><path d="M-9 8q9 8 18 0" class="smile" />
          <path d="M-40 56h80" class="foot" />
        </g>
        <line x1="20" y1="378" x2="580" y2="378" class="table" />
      </svg>
    </figure>

    <div class="ctrl">
      <button type="button" class="btn btn-primary pour" :aria-pressed="pouring" @pointerdown.prevent="start" @keydown="onKeyDown" @keyup="onKeyUp" @blur="stop">{{ tx.pour }}</button>
      <button type="button" class="btn btn-ghost" :disabled="level === 0" @click="drink">{{ tx.drink }}</button>
      <button v-if="spill > 0" type="button" class="btn btn-ghost" @click="wipe">{{ tx.wipe }}</button>
    </div>
    <p class="hint">{{ tx.hold }}</p>
    <p class="status" role="status" aria-live="polite">{{ msg }} <span v-if="level > 0" class="pct">{{ pct }} %</span></p>
    <RouterLink class="btn btn-ghost" to="/">{{ tx.home }}</RouterLink>
  </section>
</template>

<style scoped>
.tp{display:grid;justify-items:center;gap:6px;padding:20px 0 56px;text-align:center}
.code{margin:0;font:800 clamp(52px,9vw,88px)/1 var(--serif);color:var(--green);letter-spacing:.04em}
h1{margin:0;font-size:clamp(24px,3.4vw,34px)}
.lead{max-width:56ch;margin:0 0 2px;color:var(--muted);font-size:16px}
.scene{width:min(560px,100%);margin:0}
svg{width:100%;height:auto;overflow:visible;touch-action:none;user-select:none}
.shadow{fill:rgba(0,0,0,.12)}
.table{stroke:var(--line);stroke-width:3;stroke-linecap:round}
.puddle{fill:#b8742e;opacity:.8}
.saucer{fill:var(--card);stroke:var(--fg);stroke-width:2}
.cup{fill:rgba(255,255,255,.18);stroke:var(--fg);stroke-width:3}
.cup-in{fill:color-mix(in srgb,var(--card) 70%,#fff)}
.cup-handle{fill:none;stroke:var(--fg);stroke-width:3.5;stroke-linecap:round}
.tea{fill:#b8742e}
.drip{stroke:#b8742e;stroke-width:3;stroke-linecap:round;opacity:.8}
.stream{fill:none;stroke:#b8742e;stroke-width:5;stroke-linecap:round}
.pot .body{stroke:var(--fg);stroke-width:3}
.pot .lid,.pot .knob,.pot .spout{fill:#cfe4d6;stroke:var(--fg);stroke-width:3;stroke-linejoin:round}
.pot .handle{fill:none;stroke:var(--fg);stroke-width:9;stroke-linecap:round}
.pot .band{fill:none;stroke:var(--fg);stroke-width:2.5;stroke-linecap:round;opacity:.5}
.pot .eye{fill:var(--fg)}.pot .smile{fill:none;stroke:var(--fg);stroke-width:2.5;stroke-linecap:round}
.pot .foot{stroke:var(--fg);stroke-width:5;stroke-linecap:round}
.pot{transition:transform .35s cubic-bezier(.3,1.4,.5,1)}
.steam path{fill:none;stroke:var(--muted);stroke-width:3;stroke-linecap:round;opacity:0;animation:rise 2.4s ease-in-out infinite}
@keyframes rise{0%{opacity:0;transform:translateY(8px)}30%{opacity:.7}100%{opacity:0;transform:translateY(-26px)}}
.ctrl{display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin-top:8px}
.pour{min-width:200px;touch-action:none;user-select:none}
.hint{margin:0;color:var(--muted);font-size:14px}
.status{min-height:1.8em;margin:2px 0 8px;font-weight:600}
.pct{margin-left:6px;padding:2px 8px;border-radius:999px;background:color-mix(in srgb,var(--green) 14%,var(--card));font-size:13px}
</style>
