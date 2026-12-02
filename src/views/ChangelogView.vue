<script setup>
// Changelog : frise verticale, du plus récent au plus ancien. Les grandes mises à jour (titre commençant par ★) ont un grand point.
import { computed } from 'vue'
import RichText from '../components/RichText.vue'
import { useBlock } from '../content/blocks.js'
import { CHANGELOG_DEFAULT } from '../content/pageDefaults.js'
import { lang } from '../i18n/index.js'

const { data, ready } = useBlock('changelog')
const page = computed(() => data.value ?? CHANGELOG_DEFAULT)
const TXT = { fr: { title: 'Changelog', lead: 'Les évolutions du site, de la plus récente à la plus ancienne. Les grands points marquent les grosses mises à jour.', major: 'Grosse mise à jour', updated: 'Dernière mise à jour' }, en: { title: 'Changelog', lead: 'How the site evolves, newest first. Large dots mark the major updates.', major: 'Major update', updated: 'Last update' } }
const tx = computed(() => TXT[lang.value] ?? TXT.fr)

const entries = computed(() => page.value.sections.map((s) => {
  const major = s.title.trim().startsWith('★')
  const [date, ...rest] = s.title.replace(/^★\s*/, '').split('·')
  return { major, date: date.trim(), title: rest.join('·').trim() || date.trim(), body: s.body, year: (date.match(/\d{4}/) ?? [''])[0] }
}))
</script>

<template>
  <article v-if="ready" class="cl">
    <div class="container narrow">
      <h1>{{ tx.title }}</h1>
      <p class="lead">{{ tx.lead }}</p>
      <p class="upd">{{ tx.updated }} : {{ page.updated }}</p>
      <ol class="line">
        <template v-for="(e, i) in entries" :key="i">
          <li v-if="e.year && e.year !== entries[i - 1]?.year" class="year" aria-hidden="true"><span>{{ e.year }}</span></li>
          <li class="item" :class="{ major: e.major }">
            <span class="dot" aria-hidden="true" />
            <div class="card">
              <p class="date">{{ e.date }}<span v-if="e.major" class="tag">★ {{ tx.major }}</span></p>
              <h2>{{ e.title }}</h2>
              <RichText :body="e.body" />
            </div>
          </li>
        </template>
      </ol>
    </div>
  </article>
</template>

<style scoped>
.cl{padding:56px 0 80px}
.narrow{max-width:820px}
h1{margin:0 0 8px;font-size:clamp(34px,5vw,48px)}
.lead{margin:0 0 6px;color:var(--muted);font-size:18px}
.upd{margin:0 0 28px;color:var(--muted);font-size:14px}
.line{position:relative;margin:0;padding:0 0 0 38px;list-style:none}
.line::before{content:'';position:absolute;left:11px;top:6px;bottom:0;width:3px;border-radius:3px;background:linear-gradient(var(--green),var(--line))}
.year{margin:18px 0 10px -38px;font:800 14px var(--font);letter-spacing:.16em;color:var(--muted)}
.year span{display:inline-block;padding:3px 12px;border:2px solid var(--line);border-radius:999px;background:var(--bg)}
.item{position:relative;margin:0 0 18px}
.dot{position:absolute;left:-34px;top:20px;width:15px;height:15px;border:3px solid var(--bg);border-radius:50%;background:var(--muted);box-shadow:0 0 0 2px var(--line)}
.item.major .dot{left:-39px;top:16px;width:25px;height:25px;border-width:4px;background:var(--green);box-shadow:0 0 0 3px var(--green),0 0 18px var(--glow)}
.card{padding:16px 20px;border:2px solid var(--line);border-radius:16px;background:var(--card)}
.item.major .card{border-color:var(--green);box-shadow:6px 6px 0 var(--green)}
.date{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:0 0 4px;color:var(--muted);font-size:14px;font-weight:600}
.tag{padding:2px 10px;border-radius:999px;background:var(--green);color:var(--on-green,#fff);font-size:12px}
h2{margin:0 0 6px;font-size:22px}
:deep(ul){margin:6px 0 0;padding-left:20px}
:deep(li),:deep(p){color:var(--muted)}
@media(prefers-reduced-motion:no-preference){.item{animation:rise .5s both}@keyframes rise{from{opacity:0;transform:translateY(10px)}}}
</style>
