// Succès : stockés uniquement dans le navigateur (localStorage), sans compte ni envoi au serveur.
import { ref, computed } from 'vue'
import { loadBlock } from '../content/blocks.js'

// rarity : 1 commun, 2 inhabituel, 3 rare, 4 épique. emblem : forme de l'emblème (voir AchEmblem.vue). cat : catégorie d'affichage.
export const BASE = [
  { id: 'bienvenue', emblem: 'star', rarity: 1, cat: 'Découverte', title: 'Premier pas', desc: 'Visiter le site.' },
  { id: 'contact', emblem: 'mail', rarity: 1, cat: 'Découverte', title: 'Prise de contact', desc: 'Visiter la page Contact.' },
  { id: 'explorateur', emblem: 'compass', rarity: 2, cat: 'Exploration', title: 'Explorateur', desc: 'Visiter 5 pages différentes.' },
  { id: 'lecteur', emblem: 'feather', rarity: 2, cat: 'Exploration', title: 'Lecteur', desc: 'Ouvrir un article de veille.' },
  { id: 'curieux', emblem: 'search', rarity: 2, cat: 'Découverte', title: 'Curieux', desc: 'Ouvrir la palette de commandes (Ctrl K).' },
  { id: 'nocturne', emblem: 'moon', rarity: 2, cat: 'Collection', title: 'Oiseau de nuit', desc: 'Passer en mode sombre.' },
  { id: 'accessible', emblem: 'person', rarity: 2, cat: 'Découverte', title: 'Pour tous', desc: 'Ouvrir les réglages d\'accessibilité.' },
  { id: 'biodiversite', emblem: 'sprout', rarity: 2, cat: 'Collection', title: 'Biodiversité', desc: 'Planter 5 essences différentes dans la grande forêt.' },
  { id: 'patience', emblem: 'sprout', rarity: 3, cat: 'Secrets', title: 'Patience récompensée', desc: 'Voir un de tes arbres devenir grand (30 jours).', hidden: true, hint: 'Les bonnes choses prennent du temps.' },
  { id: 'forestier', emblem: 'sprout', rarity: 2, cat: 'Collection', title: 'Forestier', desc: 'Planter un arbre dans la grande forêt partagée.' },
  { id: 'jardinier', emblem: 'sprout', rarity: 2, cat: 'Collection', title: 'Main verte', desc: 'Planter un arbre dans le décor.' },
  { id: 'cv', emblem: 'doc', rarity: 3, cat: 'Exploration', title: 'Recruteur', desc: 'Ouvrir le téléchargement du CV.' },
  { id: 'hacker', emblem: 'terminal', rarity: 3, cat: 'Maîtrise', title: 'Hacker', desc: 'Ouvrir le terminal (touche « ` »).' },
  { id: 'veilleur', emblem: 'eye', rarity: 3, cat: 'Collection', title: 'Veilleur de nuit', desc: 'Visiter le site entre minuit et 5 h.' },
  { id: 'konami', emblem: 'pad', rarity: 4, cat: 'Maîtrise', title: 'Vieille école', desc: 'Saisir le code Konami.' },
  { id: 'sudo', emblem: 'key', rarity: 4, cat: 'Maîtrise', title: 'Tentative d\'intrusion', desc: 'Essayer « sudo » dans le terminal.' },
  { id: 'architecte', emblem: 'network', rarity: 1, cat: 'Cybersécurité', title: 'Architecte réseau', desc: 'Poser un premier équipement dans le bac à sable.' },
  { id: 'cabliste', emblem: 'plug', rarity: 1, cat: 'Cybersécurité', title: 'Cabliste', desc: 'Relier deux équipements par un câble.' },
  { id: 'segmenteur', emblem: 'layers', rarity: 2, cat: 'Cybersécurité', title: 'Segmenteur', desc: 'Peindre une zone de VLAN sur le sol du bac à sable.' },
  { id: 'durcisseur', emblem: 'shield', rarity: 2, cat: 'Cybersécurité', title: 'Durcisseur', desc: 'Installer 10 modules de sécurité sur un même plan.' },
  { id: 'testeur', emblem: 'bug', rarity: 2, cat: 'Cybersécurité', title: 'Test de résistance', desc: 'Lancer une première simulation d\'attaque.' },
  { id: 'exemples', emblem: 'compass', rarity: 2, cat: 'Cybersécurité', title: 'Étude de cas', desc: 'Charger 4 exemples de réseaux différents.' },
  { id: 'piegeur', emblem: 'bug', rarity: 3, cat: 'Cybersécurité', title: 'Piégeur', desc: 'Faire tomber un attaquant dans un pot de miel.' },
  { id: 'sentinelle', emblem: 'shield', rarity: 3, cat: 'Cybersécurité', title: 'Sentinelle', desc: 'Détecter une attaque grâce au SIEM et aux journaux.' },
  { id: 'chasseur', emblem: 'search', rarity: 3, cat: 'Cybersécurité', title: 'Chasseur de failles', desc: 'Révéler au moins 3 failles en un seul test.' },
  { id: 'forteresse', emblem: 'castle', rarity: 3, cat: 'Cybersécurité', title: 'Forteresse', desc: 'Obtenir 90/100 ou plus sur un réseau d\'au moins 8 équipements.' },
  { id: 'sansfaille', emblem: 'star', rarity: 4, cat: 'Cybersécurité', title: 'Sans faille', desc: 'Obtenir 100/100 sur un réseau d\'au moins 10 équipements.' },
  // Succès cachés : nom et description restent masqués jusqu'au déblocage (hint = petit indice)
  { id: 'theiere', emblem: 'cup', rarity: 3, cat: 'Secrets', title: 'Je suis une théière', desc: 'Découvrir l\'erreur 418, « I\'m a teapot ».', hidden: true, hint: 'Certains serveurs refusent de faire du café.' },
  { id: 'the', emblem: 'cup', rarity: 3, cat: 'Secrets', title: 'Service du thé', desc: 'Remplir la tasse de la théière sans renverser une goutte.', hidden: true, hint: 'Un peu de patience, et de la précision.' },
  { id: 'debordement', emblem: 'cup', rarity: 2, cat: 'Secrets', title: 'Ça déborde !', desc: 'Verser du thé jusqu\'à ce que la tasse déborde.', hidden: true, hint: 'Et si on n\'arrêtait pas de verser ?' },
  { id: 'inspecteur', emblem: 'terminal', rarity: 3, cat: 'Secrets', title: 'Inspecteur des travaux finis', desc: 'Trouver le message laissé dans la console du navigateur.', hidden: true, hint: 'Les développeurs regardent sous le capot (F12).' },
  { id: 'voyageur', emblem: 'compass', rarity: 3, cat: 'Secrets', title: 'Voyageur du temps', desc: 'Changer l\'heure du décor avec « ?heure= » dans l\'adresse.', hidden: true, hint: 'Le ciel obéit à l\'adresse, pas à l\'horloge.' },
  { id: 'afk', emblem: 'eye', rarity: 2, cat: 'Secrets', title: 'Parti prendre un café', desc: 'Rester inactif 2 minutes sur le site.', hidden: true, hint: 'Parfois, ne rien faire suffit.' },
  { id: 'matinal', emblem: 'sprout', rarity: 2, cat: 'Secrets', title: 'Lève-tôt', desc: 'Visiter le site entre 5 h et 7 h du matin.', hidden: true, hint: 'Le soleil n\'est pas encore levé.' },
  { id: 'signature', emblem: 'star', rarity: 3, cat: 'Secrets', title: 'Fan du logo', desc: 'Cliquer 7 fois de suite sur mon nom dans l\'en-tête.', hidden: true, hint: 'Un nom qu\'on ne se lasse pas de cliquer.' },
  { id: 'noel', emblem: 'star', rarity: 3, cat: 'Fêtes', title: 'Joyeux Noël', desc: 'Visiter le site les 24 ou 25 décembre.', hidden: true, hint: 'Un jour d\'hiver, sous le sapin.' },
  { id: 'nouvelan', emblem: 'star', rarity: 3, cat: 'Fêtes', title: 'Bonne année', desc: 'Visiter le site le 31 décembre ou le 1er janvier.', hidden: true, hint: 'Au passage d\'une année à l\'autre.' },
  { id: 'halloween', emblem: 'eye', rarity: 3, cat: 'Fêtes', title: 'Une farce ou des bonbons', desc: 'Visiter le site le 31 octobre.', hidden: true, hint: 'La nuit où les citrouilles sourient.' },
  { id: 'valentin', emblem: 'mail', rarity: 3, cat: 'Fêtes', title: 'Un mot doux', desc: 'Visiter le site le 14 février.', hidden: true, hint: 'Un jour de cœurs et de lettres.' },
  { id: 'quatorze', emblem: 'castle', rarity: 3, cat: 'Fêtes', title: 'Feu d\'artifice', desc: 'Visiter le site le 14 juillet.', hidden: true, hint: 'Un jour de fête nationale.' },
  { id: 'poisson', emblem: 'search', rarity: 3, cat: 'Fêtes', title: 'Poisson d\'avril', desc: 'Visiter le site le 1er avril.', hidden: true, hint: 'On ne peut pas se fier à tout ce jour-là.' },
  { id: 'polyglotte', emblem: 'compass', rarity: 1, cat: 'Découverte', title: 'Polyglotte', desc: 'Passer le site en anglais.' },
  { id: 'liseur', emblem: 'person', rarity: 2, cat: 'Découverte', title: 'À voix haute', desc: 'Utiliser le lecteur vocal.' },
]
export const CATS = ['Exploration', 'Collection', 'Découverte', 'Maîtrise', 'Cybersécurité', 'Secrets', 'Fêtes']
export const RARITY = { 1: 'Commun', 2: 'Inhabituel', 3: 'Rare', 4: 'Épique' }
// Textes modifiables depuis l'admin (bloc « succes ») : remplacent le nom, la description et l'icône d'origine.
const custom = ref({})
const merged = computed(() => BASE.map((a) => ({ ...a, ...(custom.value[a.id] ?? {}) })))
// Un succès caché non débloqué affiche « ??? » et un simple indice
export const items = computed(() => merged.value.map((a) => (a.hidden && !unlocked.value[a.id] ? { ...a, title: '???', desc: a.hint ?? 'Succès caché : à toi de le trouver.' } : a)))
export const TOTAL = BASE.length
export async function loadCustom() {
  const d = await loadBlock('succes')
  if (!d?.items) return
  custom.value = Object.fromEntries(d.items.map((o) => [o.id, { ...(o.title && { title: o.title }), ...(o.desc !== undefined && { desc: o.desc }), }]))
}
const KEY = 'succes'
const readFrom = (st) => { try { const v = JSON.parse(st.getItem(KEY)); return v && typeof v === 'object' ? v : {} } catch { return {} } }
// localStorage d'abord, sessionStorage en secours (navigateur qui bloque ou efface le stockage local) : un succès n'est jamais annoncé deux fois
const read = () => ({ ...readFrom(sessionStorage), ...readFrom(localStorage) })
function save(v) {
  try { localStorage.setItem(KEY, JSON.stringify(v)) } catch { /* stockage local indisponible */ }
  try { sessionStorage.setItem(KEY, JSON.stringify(v)) } catch { /* ignoré */ }
}
export const unlocked = ref(read()) // { id: timestamp }
export const toasts = ref([])
export const count = computed(() => BASE.filter((a) => unlocked.value[a.id]).length)

// File d'attente : une notification à la fois, chacune visible 5,2 s.
function next() {
  setTimeout(() => {
    toasts.value = toasts.value.slice(1)
    if (toasts.value.length) next()
  }, 5200)
}
export function unlock(id) {
  unlocked.value = { ...read(), ...unlocked.value } // relit le stockage : un autre onglet a pu débloquer entre-temps
  if (unlocked.value[id]) return
  const a = merged.value.find((x) => x.id === id)
  if (!a) return
  unlocked.value = { ...unlocked.value, [id]: Date.now() }
  save(unlocked.value)
  toasts.value = [...toasts.value, { key: id + Date.now(), ...a }]
  if (toasts.value.length === 1) next()
}
export function reset() {
  unlocked.value = {}
  try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY) } catch { /* ignoré */ }
}

const seen = new Set()
export function onPage(route) {
  if (route.path.startsWith('/admin')) return
  unlock('bienvenue')
  seen.add(route.path)
  if (seen.size >= 5) unlock('explorateur')
  if (route.name === 'veille-article') unlock('lecteur')
  if (route.name === 'contact') unlock('contact')
  const d = new Date(), h = d.getHours(), m = d.getMonth() + 1, j = d.getDate()
  if (h < 5) unlock('veilleur')
  else if (h < 7) unlock('matinal')
  if (new URLSearchParams(location.search).has('heure')) unlock('voyageur')
  // Fêtes : jour réel du visiteur
  if (m === 12 && (j === 24 || j === 25)) unlock('noel')
  if ((m === 12 && j === 31) || (m === 1 && j === 1)) unlock('nouvelan')
  if (m === 10 && j === 31) unlock('halloween')
  if (m === 2 && j === 14) unlock('valentin')
  if (m === 7 && j === 14) unlock('quatorze')
  if (m === 4 && j === 1) unlock('poisson')
}
