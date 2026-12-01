// Réglages du site (e-mail, liens, pied de page, maintenance globale), lus depuis l'API.
// Si l'API est indisponible, on garde les valeurs par défaut : le site s'affiche comme avant.
import { computed, ref } from 'vue'

export const DEFAULTS = {
  contactEmail: 'gui.rouyer@gmail.com',
  githubUrl: 'https://github.com/Gu1LLaumeR0UY3R',
  linkedinUrl: 'https://www.linkedin.com/in/guillaume-rouyer',
  footerText: '© 2026 Guillaume Rouyer · Fait avec Vue.js',
  maintenanceOn: false,
  maintenanceMessage: '',
  announcement: null, // { text, type, link, linkLabel } quand une annonce est active
  availOn: true, availDays: [1, 2, 3, 4, 5].map((dow) => ({ dow, start: '18:00', end: '20:00' })), availDuration: 30, availNote: '', // disponibilités pour échanger (calendrier de contact)
}

export const settings = ref({ ...DEFAULTS })
export const settingsReady = ref(false)

// Défense en plus de la validation du serveur : seuls un e-mail simple et des liens https sont affichés
const EMAIL = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/
const https = (u) => (typeof u === 'string' && u.startsWith('https://') ? u : '')

export const links = computed(() => {
  const s = settings.value
  return [
    EMAIL.test(s.contactEmail) && { label: s.contactEmail, kind: 'email', href: `mailto:${s.contactEmail}`, primary: true },
    https(s.githubUrl) && { label: 'GitHub', kind: 'github', href: https(s.githubUrl), external: true },
    https(s.linkedinUrl) && { label: 'LinkedIn', kind: 'linkedin', href: https(s.linkedinUrl), external: true },
    s.hasCv === true && { label: 'CV', kind: 'cv', href: '/cv.pdf', cv: true },
  ].filter(Boolean)
})

let pending
export function loadSettings() {
  pending ??= fetch('/api/settings', { signal: AbortSignal.timeout(4000) }) // jamais de page blanche si l'API tarde
    .then((r) => { if (!r.ok) throw new Error(); return r.json() })
    .then((d) => { settings.value = { ...DEFAULTS, ...d.settings } })
    .catch(() => { /* valeurs par défaut */ })
    .finally(() => { settingsReady.value = true })
  return pending
}
