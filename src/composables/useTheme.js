import { computed, ref, watchEffect } from 'vue'
import { track } from '../stats.js'
import { unlock } from '../lib/achievements.js'

// Thème : « auto » suit l'heure de la journée (clair de 7 h à 19 h 30, sombre ensuite), sinon le choix du visiteur (clair ou sombre).
// Le choix reste dans le navigateur. Pour tester l'automatique : ajouter ?heure=22 dans l'URL.
const KEY = 'theme-mode'
const read = () => { try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'auto' } catch { return 'auto' } }
export const mode = ref(read())
const clock = ref(Date.now()) // fait avancer le thème automatique sans recharger la page

function autoTheme() {
  const q = typeof location !== 'undefined' ? parseFloat(new URLSearchParams(location.search).get('heure')) : NaN
  const d = new Date(clock.value)
  const h = Number.isFinite(q) ? ((q % 24) + 24) % 24 : d.getHours() + d.getMinutes() / 60
  return h >= 7 && h < 19.5 ? 'light' : 'dark'
}
const theme = computed(() => (mode.value === 'auto' ? autoTheme() : mode.value))

if (typeof window !== 'undefined') setInterval(() => { clock.value = Date.now() }, 60_000)
watchEffect(() => { document.documentElement.dataset.theme = theme.value })

export function setMode(m) {
  mode.value = m
  try { m === 'auto' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, m) } catch { /* stockage indisponible */ }
  if (theme.value === 'dark') unlock('nocturne')
  track.theme(m === 'auto' ? theme.value : m) // compte seulement le choix (aucun identifiant)
}

export function useTheme() {
  const toggle = () => setMode(theme.value === 'dark' ? 'light' : 'dark')
  return { theme, mode, setMode, toggle }
}
