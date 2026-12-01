<script setup>
// Règle de lecture : une bande qui suit le pointeur (ou le focus clavier) pour guider la ligne lue.
import { onBeforeUnmount, ref, watch } from 'vue'
import { prefs } from '../composables/useA11y.js'

const y = ref(-200)
const move = (e) => { y.value = e.clientY }
const focus = (e) => { const r = e.target?.getBoundingClientRect?.(); if (r) y.value = r.top + r.height / 2 }
watch(() => prefs.ruler, (on) => {
  const act = on ? 'addEventListener' : 'removeEventListener'
  window[act]('pointermove', move, { passive: true }); window[act]('focusin', focus)
}, { immediate: true })
onBeforeUnmount(() => { window.removeEventListener('pointermove', move); window.removeEventListener('focusin', focus) })
</script>

<template>
  <div v-if="prefs.ruler" class="a11y-ruler" aria-hidden="true" :style="{ top: y + 'px' }" />
</template>
