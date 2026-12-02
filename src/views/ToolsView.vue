<script setup>
// « Mes outils » : une bannière par technologie ; un clic montre les projets où elle est utilisée.
import { computed, onMounted, ref } from 'vue'
import { lang } from '../i18n/index.js'
import { TECHS, TECH_CATS, projectsFor } from '../data/techs.js'
import { loadProjects, projects, projectLink } from '../content/projects.js'

const TXT = {
  fr: { title: 'Mes outils', lead: 'Les langages, frameworks et outils avec lesquels je travaille. Clique sur l’un d’eux pour voir les projets où je l’utilise.', all: 'Tout', projects: (n) => (n === 0 ? 'Aucun projet listé' : n === 1 ? '1 projet' : `${n} projets`), related: 'Projets avec', none: 'Aucun projet n’est encore associé à cet outil : je l’utilise surtout au quotidien.', close: 'Fermer', open: 'Voir le projet →', filter: 'Filtrer par catégorie' },
  en: { title: 'My tools', lead: 'The languages, frameworks and tools I work with. Click one to see the projects where I use it.', all: 'All', projects: (n) => (n === 0 ? 'No listed project' : n === 1 ? '1 project' : `${n} projects`), related: 'Projects using', none: 'No project is linked to this tool yet: I mostly use it day to day.', close: 'Close', open: 'See the project →', filter: 'Filter by category' },
}
const tx = computed(() => TXT[lang.value] ?? TXT.fr)
const cat = ref('all')
const cats = computed(() => [{ id: 'all', fr: TXT.fr.all, en: TXT.en.all }, ...TECH_CATS])
const catName = (c) => c[lang.value] ?? c.fr
const list = computed(() => TECHS.filter((t) => cat.value === 'all' || t.cat === cat.value).map((t) => ({ ...t, ps: projectsFor(t, projects.value) })))

const sel = ref(null)
const dlg = ref(null)
const failed = ref(new Set())
function open(t) { sel.value = t; dlg.value?.showModal() }
function close() { dlg.value?.close() }
onMounted(loadProjects)
const ini = (n) => n.replace(/[^A-Za-z0-9]/g, '').slice(0, 2)
</script>

<template>
  <section class="container tools">
    <h1>{{ tx.title }}</h1>
    <p class="lead">{{ tx.lead }}</p>

    <div class="chips" role="group" :aria-label="tx.filter">
      <button v-for="c in cats" :key="c.id" type="button" class="chip" :class="{ on: cat === c.id }" :aria-pressed="cat === c.id" @click="cat = c.id">{{ catName(c) }}</button>
    </div>

    <ul class="grid">
      <li v-for="t in list" :key="t.id">
        <button type="button" class="card" :style="{ background: `linear-gradient(135deg, ${t.c[0]}, ${t.c[1]})` }" :aria-label="`${t.name} : ${tx.projects(t.ps.length)}`" @click="open(t)">
          <span class="logo" aria-hidden="true">
            <img v-if="!failed.has(t.id)" :src="`/techs/${t.id}.svg`" alt="" width="44" height="44" @error="failed = new Set(failed).add(t.id)" />
            <b v-else>{{ ini(t.name) }}</b>
          </span>
          <span class="name">{{ t.name }}</span>
          <span class="cat">{{ catName(TECH_CATS.find((c) => c.id === t.cat)) }}</span>
          <span class="badge">{{ tx.projects(t.ps.length) }}</span>
        </button>
      </li>
    </ul>

    <dialog ref="dlg" class="tdlg" aria-labelledby="t-title" @click="$event.target === dlg && close()" @close="sel = null">
      <div v-if="sel" class="box">
        <header :style="{ background: `linear-gradient(135deg, ${sel.c[0]}, ${sel.c[1]})` }">
          <h2 id="t-title">{{ sel.name }}</h2>
          <button type="button" class="x" :aria-label="tx.close" @click="close">×</button>
        </header>
        <p class="desc">{{ sel[lang] ?? sel.fr }}</p>
        <h3>{{ tx.related }} {{ sel.name }}</h3>
        <ul v-if="projectsFor(sel, projects).length" class="plist">
          <li v-for="p in projectsFor(sel, projects)" :key="p.slug">
            <RouterLink :to="projectLink(p)" @click="close">
              <strong>{{ p.name }}</strong>
              <span>{{ p.desc }}</span>
              <em>{{ tx.open }}</em>
            </RouterLink>
          </li>
        </ul>
        <p v-else class="none">{{ tx.none }}</p>
      </div>
    </dialog>
  </section>
</template>

<style scoped>
.tools{padding:48px 0 72px}
h1{margin:0 0 8px}
.lead{max-width:62ch;margin:0 0 20px;color:var(--muted);font-size:18px}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:22px}
.chip{min-height:42px;padding:0 16px;border:2px solid var(--line);border-radius:999px;background:var(--card);color:var(--fg);font:600 14px var(--font);cursor:pointer}
.chip:hover{border-color:var(--fg)}.chip.on{background:var(--green);border-color:var(--green);color:var(--on-green,#fff)}
.chip:focus-visible,.card:focus-visible{outline:3px solid var(--neon);outline-offset:3px}
ul{margin:0;padding:0;list-style:none}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr));gap:16px}
.card{position:relative;display:grid;gap:4px;align-content:end;width:100%;min-height:150px;padding:16px;border:0;border-radius:18px;color:#fff;text-align:left;cursor:pointer;overflow:hidden;transition:transform .2s,box-shadow .2s}
.card::after{content:'';position:absolute;inset:0;background:linear-gradient(0deg,rgba(0,0,0,.45),transparent 60%);pointer-events:none}
.card>*{position:relative;z-index:1}
.card:hover{transform:translateY(-4px);box-shadow:0 16px 30px -14px rgba(0,0,0,.5)}
.logo{position:absolute!important;top:14px;left:14px;display:grid;place-items:center;width:52px;height:52px;border-radius:14px;background:rgba(255,255,255,.2);backdrop-filter:blur(2px)}
.logo img{object-fit:contain}.logo b{font:800 22px var(--font);letter-spacing:.02em}
.name{font:700 22px var(--serif)}
.cat{font-size:13px;opacity:.9}
.badge{justify-self:start;margin-top:4px;padding:3px 10px;border-radius:999px;background:rgba(0,0,0,.35);font-size:12.5px;font-weight:600}
.tdlg{width:min(560px,calc(100vw - 32px));padding:0;border:2px solid var(--fg);border-radius:20px;background:var(--card);color:var(--fg)}
.tdlg::backdrop{background:rgba(0,0,0,.55)}
.box{display:grid;gap:10px;padding-bottom:20px}
header{display:flex;align-items:center;justify-content:space-between;padding:18px 20px;color:#fff}
header h2{margin:0;font:700 26px var(--serif)}
.x{width:44px;height:44px;border:0;border-radius:50%;background:rgba(0,0,0,.3);color:#fff;font-size:26px;cursor:pointer}
.x:focus-visible{outline:3px solid #fff;outline-offset:2px}
.desc,.none{margin:0 20px;color:var(--muted)}
h3{margin:6px 20px 0;font-size:16px}
.plist{display:grid;gap:10px;margin:0 20px}
.plist a{display:grid;gap:2px;padding:12px 14px;border:2px solid var(--line);border-radius:14px;color:var(--fg);text-decoration:none}
.plist a:hover{border-color:var(--green)}
.plist span{color:var(--muted);font-size:14px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.plist em{color:var(--green);font-style:normal;font-weight:600;font-size:14px}
</style>
