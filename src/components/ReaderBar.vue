<script setup>
// Barre du lecteur vocal : lit la sélection ou toute la page. Visible seulement quand l'option est activée.
import { onBeforeUnmount, watch } from 'vue'
import { prefs } from '../composables/useA11y.js'
import { pageText, pauseResume, playing, rate, selectedText, speak, state, stop, supported } from '../composables/useReader.js'
import { t } from '../i18n/index.js'
import { unlock } from '../lib/achievements.js'

const readSel = () => { const s = selectedText(); speak(s || ''); if (s) unlock('liseur') }
const readPage = () => { speak(pageText()); unlock('liseur') }
watch(() => prefs.reader, (on) => { if (!on) stop() })
onBeforeUnmount(stop)
</script>

<template>
  <section v-if="prefs.reader" class="reader" :aria-label="t('reader.title')">
    <p v-if="!supported" class="msg">{{ t('reader.none') }}</p>
    <template v-else>
      <button type="button" class="btn btn-primary sm" @click="readPage">{{ t('reader.page') }}</button>
      <button type="button" class="btn btn-ghost sm" @mousedown.prevent @click="readSel">{{ t('reader.selection') }}</button>
      <button v-if="playing" type="button" class="btn btn-ghost sm" @click="pauseResume">{{ state === 'paused' ? t('reader.resume') : t('reader.pause') }}</button>
      <button v-if="playing" type="button" class="btn btn-ghost sm" @click="stop">{{ t('reader.stop') }}</button>
      <label class="spd">{{ t('reader.speed') }}
        <select v-model.number="rate">
          <option :value="0.75">0,75×</option><option :value="1">1×</option><option :value="1.25">1,25×</option><option :value="1.5">1,5×</option>
        </select>
      </label>
    </template>
  </section>
</template>

<style scoped>
.reader{position:fixed;left:14px;bottom:14px;z-index:40;display:flex;flex-wrap:wrap;gap:8px;align-items:center;max-width:calc(100vw - 90px);padding:10px 12px;border:2px solid var(--fg);border-radius:16px;background:var(--card);color:var(--fg);box-shadow:0 8px 24px rgba(0,0,0,.25)}
.sm{min-height:40px;padding:0 14px;font-size:14px}
.spd{display:inline-flex;gap:6px;align-items:center;font-size:14px;font-weight:600}
select{min-height:40px;padding:0 8px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--fg);font:inherit}
.msg{margin:0;font-size:14px}
</style>
