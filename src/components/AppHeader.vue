<script setup>
import { NAV } from '../data/nav.js'
import { t } from '../i18n/index.js'
import { unlock } from '../lib/achievements.js'

// Cliquer 7 fois de suite sur le nom : un petit succès caché
let clicks = 0, timer
function logoClick() {
  clicks++
  clearTimeout(timer); timer = setTimeout(() => { clicks = 0 }, 1500)
  if (clicks >= 7) { clicks = 0; unlock('signature') }
}
</script>

<template>
  <header class="site-header">
    <RouterLink class="brand" to="/" @click="logoClick">Guillaume <span>Rouyer</span></RouterLink>
    <nav :aria-label="t('nav.main')">
      <ul>
        <li v-for="item in NAV" :key="item.to"><RouterLink :to="item.to">{{ t(item.key) }}</RouterLink></li>
      </ul>
    </nav>
  </header>
</template>

<style scoped>
.site-header{position:sticky;top:0;z-index:20;display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between;padding:14px clamp(20px,5vw,48px);border-bottom:1px solid var(--line);background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:blur(8px)}
.brand{font:700 22px var(--serif);text-decoration:none}
.brand span{color:var(--green)}
ul{display:flex;gap:22px;flex-wrap:wrap;align-items:center;margin:0;padding:0;list-style:none}
li a{font-size:15px;text-decoration:none}
li a:hover,li a.router-link-active{color:var(--green)}
li a.router-link-active{font-weight:600}
</style>
