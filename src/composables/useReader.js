// Lecteur vocal : synthèse vocale du navigateur (Web Speech API), rien n'est envoyé à un serveur.
// Le texte est lu phrase par phrase : certains navigateurs coupent les lectures trop longues.
import { computed, ref } from 'vue'
import { lang } from '../i18n/index.js'

export const supported = typeof window !== 'undefined' && 'speechSynthesis' in window
export const state = ref('idle') // idle | playing | paused
export const rate = ref(1)
let run = 0

const split = (txt) => (txt.replace(/\s+/g, ' ').match(/[^.!?…:;]{1,220}[.!?…:;]?\s*/g) ?? []).map((s) => s.trim()).filter(Boolean)

function pickVoice() {
  const l = lang.value
  const vs = speechSynthesis.getVoices().filter((v) => v.lang?.toLowerCase().startsWith(l))
  return vs.find((v) => v.localService) ?? vs[0] ?? null
}

export function stop() {
  if (!supported) return
  run++; speechSynthesis.cancel(); state.value = 'idle'
}

export function speak(txt) {
  if (!supported || !txt?.trim()) return
  stop()
  const me = ++run
  const parts = split(txt)
  const voice = pickVoice()
  state.value = 'playing'
  parts.forEach((p, i) => {
    const u = new SpeechSynthesisUtterance(p)
    u.lang = lang.value === 'fr' ? 'fr-FR' : 'en-GB'; u.rate = rate.value
    if (voice) u.voice = voice
    if (i === parts.length - 1) u.onend = () => { if (run === me) state.value = 'idle' }
    u.onerror = () => { if (run === me) state.value = 'idle' }
    speechSynthesis.speak(u)
  })
}

export const selectedText = () => String(getSelection?.() ?? '').trim()
export const pageText = () => document.getElementById('contenu')?.innerText ?? ''
export function pauseResume() {
  if (!supported) return
  if (state.value === 'playing') { speechSynthesis.pause(); state.value = 'paused' }
  else if (state.value === 'paused') { speechSynthesis.resume(); state.value = 'playing' }
}
export const playing = computed(() => state.value !== 'idle')
