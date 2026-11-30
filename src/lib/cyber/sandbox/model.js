// Sandbox réseau : modèle de données, géométrie isométrique et règles d'édition. Aucun accès au DOM : testable seul.

export const LIMIT = 500 // le monde est « infini » : cases de -LIMIT à +LIMIT
export const TW = 88 // largeur d'une case losange (px dans le repère SVG)
export const TH = 44 // hauteur d'une case losange

// ---------- équipements ----------
// ports : nombre maximum de câbles · h : hauteur du bloc · host : machine qui exécute des programmes (peut être « à jour » ou non)
export const TYPES = {
  internet: { label: 'Internet', short: 'Internet', icon: 'globe', color: '#4f7cac', h: 12, ports: 4, host: false, max: 1,
    desc: "Le réseau public. Tout ce qui y est relié peut être vu et attaqué par n'importe qui." },
  attacker: { label: 'Pirate', short: 'Pirate', icon: 'bug', color: '#b23a48', h: 26, ports: 1, host: false, max: 3,
    desc: "Un attaquant extérieur. Il se branche sur Internet et tente d'entrer dans le réseau." },
  router: { label: 'Routeur', short: 'Routeur', icon: 'router', color: '#2f7d6d', h: 22, ports: 4, host: false,
    desc: "Relie des réseaux entre eux et aiguille les paquets. Souvent la première porte d'entrée depuis Internet." },
  switch: { label: 'Switch', short: 'Switch', icon: 'switch', color: '#3b8ea5', h: 18, ports: 8, host: false,
    desc: "Relie les machines d'un même réseau local. C'est lui qui applique les VLAN." },
  firewall: { label: 'Pare-feu', short: 'Pare-feu', icon: 'firewall', color: '#c4642d', h: 30, ports: 4, host: false,
    desc: "Filtre ce qui entre et sort selon des règles. Sépare Internet, le réseau interne et la zone publique (DMZ)." },
  vpn: { label: 'Passerelle VPN', short: 'VPN', icon: 'vpn', color: '#6b5b95', h: 24, ports: 2, host: false,
    desc: "Crée un tunnel chiffré pour les télétravailleurs et les administrateurs : l'accès au réseau interne passe par là." },
  wifi: { label: 'Borne Wi-Fi', short: 'Wi-Fi', icon: 'wifi', color: '#2e86ab', h: 16, ports: 2, host: false,
    desc: "Rend le réseau accessible sans fil. Mal protégée, c'est une porte d'entrée pour les voisins et les visiteurs." },
  pc: { label: 'Poste de travail', short: 'Poste', icon: 'pc', color: '#5c6b7a', h: 24, ports: 1, host: true,
    desc: "L'ordinateur d'un employé. Cible favorite du hameçonnage : un seul clic suffit." },
  laptop: { label: 'Portable', short: 'Portable', icon: 'laptop', color: '#70798c', h: 14, ports: 1, host: true,
    desc: "Un ordinateur nomade, souvent hors du bureau. Doit passer par le VPN pour atteindre le réseau interne." },
  server: { label: 'Serveur web', short: 'Serveur', icon: 'server', color: '#3d6b4f', h: 36, ports: 1, host: true,
    desc: "Héberge le site ou l'application. C'est lui qui répond au public : donc le plus exposé." },
  db: { label: 'Base de données', short: 'Base', icon: 'database', color: '#7a4e7e', h: 32, ports: 1, host: true,
    desc: "Contient les données de l'entreprise. Ne doit jamais être joignable directement depuis Internet." },
  backup: { label: 'Sauvegarde (NAS)', short: 'Sauvegarde', icon: 'archive', color: '#8a6d3b', h: 28, ports: 1, host: true,
    desc: "Garde des copies des données pour tout restaurer après une panne ou un rançongiciel." },
  mail: { label: 'Serveur de messagerie', short: 'Messagerie', icon: 'mail', color: '#a1665e', h: 30, ports: 1, host: true,
    desc: "Reçoit et distribue les courriels. Sans filtre antispam, c'est l'autoroute du hameçonnage vers les postes." },
  ad: { label: 'Annuaire (Active Directory)', short: 'Annuaire', icon: 'users', color: '#4d6a94', h: 36, ports: 1, host: true,
    desc: "Garde tous les comptes et mots de passe de l'entreprise. S'il tombe, tout le domaine tombe avec lui." },
  siem: { label: 'Supervision (SIEM)', short: 'SIEM', icon: 'monitor', color: '#2d6a8f', h: 30, ports: 1, host: true,
    desc: "Centralise les journaux de toutes les machines et lève des alertes. Sans lui, on ne voit pas les attaques." },
  honeypot: { label: 'Pot de miel', short: 'Pot de miel', icon: 'honey', color: '#b8891f', h: 22, ports: 1, host: true,
    desc: "Un faux serveur appétissant. Personne de légitime n'y va : dès qu'on le touche, une alerte part." },
  cdn: { label: 'Anti-DDoS / CDN', short: 'Anti-DDoS', icon: 'cloud', color: '#5b8fd1', h: 18, ports: 2, host: false,
    desc: "Absorbe les vagues de requêtes avant qu'elles n'atteignent ton pare-feu et tes serveurs." },
  iot: { label: 'Caméra / imprimante', short: 'Objet', icon: 'camera', color: '#a3a380', h: 16, ports: 1, host: true,
    desc: "Un objet connecté. Souvent livré avec un mot de passe par défaut et rarement mis à jour : maillon faible classique." },
}

// ---------- modules ----------
export const MODULES = {
  antivirus: { label: 'Antivirus / EDR', short: 'Antivirus', icon: 'shieldcheck', on: ['pc', 'laptop', 'server'],
    desc: "Détecte et bloque les logiciels malveillants sur la machine." },
  diskenc: { label: 'Chiffrement du disque', short: 'Chiffré', icon: 'lock', on: ['pc', 'laptop', 'server', 'db', 'backup'],
    desc: "Rend les données illisibles si la machine ou le disque est volé." },
  mfa: { label: 'Double authentification', short: '2FA', icon: 'key', on: ['pc', 'laptop', 'server', 'vpn'],
    desc: "Un mot de passe volé ne suffit plus : un second facteur est exigé." },
  pwd: { label: 'Mots de passe robustes', short: 'Mdp forts', icon: 'asterisk', on: ['pc', 'laptop', 'server', 'db', 'router', 'switch', 'firewall', 'wifi', 'iot', 'vpn'],
    desc: "Remplace les mots de passe par défaut ou faibles par des mots de passe longs et uniques." },
  hostfw: { label: 'Pare-feu local', short: 'Pare-feu local', icon: 'brick', on: ['pc', 'laptop', 'server', 'db'],
    desc: "Filtre le trafic directement sur la machine, même si le réseau est compromis." },
  waf: { label: 'WAF', short: 'WAF', icon: 'filter', on: ['server'],
    desc: "Filtre les requêtes web et bloque les injections et le flot de requêtes abusives." },
  tls: { label: 'Chiffrement des échanges (TLS)', short: 'TLS', icon: 'tls', on: ['server', 'db'],
    desc: "Chiffre les communications : impossible de les lire ou de les modifier en route." },
  logs: { label: 'Supervision (journaux)', short: 'Logs', icon: 'eye', on: ['pc', 'laptop', 'server', 'db', 'router', 'firewall'],
    desc: "Envoie les journaux vers un point central : on voit les attaques au lieu de les subir en silence." },
  ids: { label: "Détection d'intrusion (IDS)", short: 'IDS', icon: 'radar', on: ['firewall', 'router'],
    desc: "Repère les comportements anormaux sur le réseau et lève des alertes." },
  immutable: { label: 'Copie immuable', short: 'Immuable', icon: 'vault', on: ['backup'],
    desc: "Les sauvegardes ne peuvent plus être modifiées ni effacées, même par un administrateur compromis." },
  antispam: { label: 'Filtre antispam', short: 'Antispam', icon: 'mailshield', on: ['mail'],
    desc: "Écarte le courriel piégé avant qu'il n'arrive dans une boîte aux lettres." },
  wpa3: { label: 'Wi-Fi chiffré (WPA3)', short: 'WPA3', icon: 'wifilock', on: ['wifi'],
    desc: "Chiffre le Wi-Fi avec une clé forte : un voisin ne peut plus écouter ni s'inviter." },
}

// Les nouveaux équipements acceptent aussi les modules existants
const EXTRA_ON = { antivirus: ['mail', 'ad'], diskenc: ['mail', 'ad', 'siem'], mfa: ['ad', 'mail'], pwd: ['mail', 'ad', 'siem'], hostfw: ['mail', 'ad', 'siem'], tls: ['mail', 'siem'], logs: ['mail', 'ad'] }
for (const [m, t] of Object.entries(EXTRA_ON)) MODULES[m].on.push(...t)
MODULES.logs.desc = "Envoie les journaux vers le SIEM : on voit les attaques au lieu de les subir en silence. Inutile sans SIEM relié."

// Modules recommandés par type d'équipement (sert à la fiche et au score de durcissement)
export const RECO = {
  pc: ['antivirus', 'diskenc', 'mfa', 'pwd', 'hostfw', 'logs'], laptop: ['antivirus', 'diskenc', 'mfa', 'pwd', 'hostfw', 'logs'],
  server: ['antivirus', 'waf', 'tls', 'mfa', 'pwd', 'hostfw', 'logs', 'diskenc'], db: ['diskenc', 'tls', 'pwd', 'hostfw', 'logs'],
  backup: ['diskenc', 'immutable'], mail: ['antispam', 'antivirus', 'tls', 'pwd', 'hostfw', 'logs', 'diskenc'], ad: ['mfa', 'pwd', 'hostfw', 'logs', 'diskenc', 'antivirus'], siem: ['pwd', 'hostfw', 'diskenc', 'tls'], router: ['pwd', 'logs', 'ids'], firewall: ['pwd', 'logs', 'ids'], switch: ['pwd'], wifi: ['wpa3', 'pwd'], vpn: ['mfa', 'pwd'], iot: ['pwd'],
}
export function checklist(d) {
  const items = (RECO[d.type] ?? []).map((m) => ({ id: m, kind: 'module', done: d.modules.includes(m) }))
  if (patchable(d)) items.unshift({ id: 'update', kind: 'update', done: d.updated })
  const done = items.filter((i) => i.done).length
  return { items, done, total: items.length, pct: items.length ? Math.round((100 * done) / items.length) : 100 }
}
// ---------- VLAN et pare-feu ----------
// Un VLAN sépare le trafic d'un même réseau physique. La DMZ est une zone publique isolée du réseau interne.
export const VLANS = {
  1: { name: 'Défaut', short: 'Défaut', color: '#5f6975', desc: "VLAN par défaut : tout le monde au même endroit. À éviter en entreprise." },
  10: { name: 'Utilisateurs', short: 'Utilisateurs', color: '#2f6fae', desc: "Les postes des employés." },
  20: { name: 'Serveurs internes', short: 'Serveurs', color: '#1f7d52', desc: "Bases de données, sauvegardes et applications internes." },
  30: { name: 'DMZ (zone publique)', short: 'DMZ', color: '#a85a05', desc: "Les serveurs visibles depuis Internet, isolés du réseau interne." },
  40: { name: 'Invités', short: 'Invités', color: '#94408a', desc: "Wi-Fi visiteurs : Internet seulement, jamais le réseau interne." },
  50: { name: 'Objets connectés', short: 'Objets', color: '#7a5c3a', desc: "Caméras, imprimantes : isolés car peu mis à jour." },
}
export const vlanCapable = (type) => !!TYPES[type]?.host || type === 'wifi'
// Une machine qu'on peut « mettre à jour » (le pot de miel est un leurre : non concerné)
export const patchable = (d) => !!TYPES[d.type]?.host && d.type !== 'honeypot'
export const POLICIES = { strict: 'Strict (recommandé)', open: 'Permissif (tout autorisé)' }
// ---------- zones peintes au sol ----------
// Le VLAN d'une machine est celui de la zone peinte sous elle (VLAN 1 « Défaut » si le sol n'est pas peint).
export const MAX_ZONE_CELLS = 3000
export const vlanOf = (s, d) => (vlanCapable(d.type) ? s.zones[d.x + ',' + d.y] ?? 1 : undefined)
export function paintCell(s, x, y, vlan) {
  if (!inGrid(x, y)) return false
  const k = x + ',' + y
  if (!vlan) { if (!(k in s.zones)) return false; delete s.zones[k]; return true }
  if (!VLANS[vlan] || vlan === 1) { if (vlan === 1 && k in s.zones) { delete s.zones[k]; return true } return false }
  if (s.zones[k] === vlan) return false
  if (!(k in s.zones) && Object.keys(s.zones).length >= MAX_ZONE_CELLS) return false
  s.zones[k] = vlan
  return true
}
export const compatible = (moduleId, type) => !!MODULES[moduleId]?.on.includes(type)

// ---------- état ----------
export const emptyState = () => ({ v: 2, devices: [], links: [], zones: {}, seq: 1 })
export const clone = (s) => JSON.parse(JSON.stringify(s))
export const inGrid = (x, y) => Number.isInteger(x) && Number.isInteger(y) && Math.abs(x) <= LIMIT && Math.abs(y) <= LIMIT
export const deviceAt = (s, x, y) => s.devices.find((d) => d.x === x && d.y === y) ?? null
export const byId = (s, id) => s.devices.find((d) => d.id === id) ?? null
export const linkKey = (a, b) => [a, b].sort().join('|')
export const linksOf = (s, id) => s.links.filter((l) => l.a === id || l.b === id)
export const portsUsed = (s, id) => linksOf(s, id).length

export function firstFree(s, cx = 0, cy = 0) {
  // case libre la plus proche (en spirale) du point demandé
  for (let r = 0; r < 40; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
    const x = cx + dx, y = cy + dy
    if (!deviceAt(s, x, y)) return [x, y]
  }
  return null
}

export function addDevice(s, type, x, y) {
  if (!TYPES[type]) return { ok: false, msg: 'Équipement inconnu.' }
  if (!inGrid(x, y)) return { ok: false, msg: 'Hors de la grille.' }
  if (deviceAt(s, x, y)) return { ok: false, msg: 'Cette case est déjà occupée.' }
  if (TYPES[type].max && s.devices.filter((d) => d.type === type).length >= TYPES[type].max) return { ok: false, msg: `Un seul « ${TYPES[type].label} » est autorisé.` }
  if (s.devices.length >= 150) return { ok: false, msg: 'Limite de 150 équipements atteinte.' }
  const n = s.devices.filter((d) => d.type === type).length + 1
  const d = { id: 'd' + s.seq++, type, x, y, name: n > 1 || type === 'internet' ? `${TYPES[type].short} ${n}` : TYPES[type].short, updated: true, modules: [] }
  if (type === 'firewall') d.policy = 'strict'
  if (type === 'internet') d.name = 'Internet'
  s.devices.push(d)
  return { ok: true, device: d }
}

export function moveDevice(s, id, x, y) {
  const d = byId(s, id)
  if (!d || !inGrid(x, y)) return false
  const other = deviceAt(s, x, y)
  if (other && other.id !== id) return false
  d.x = x; d.y = y
  return true
}

export function removeDevice(s, id) {
  s.devices = s.devices.filter((d) => d.id !== id)
  s.links = s.links.filter((l) => l.a !== id && l.b !== id)
}

export function addLink(s, a, b) {
  if (a === b) return { ok: false, msg: 'Un équipement ne peut pas être relié à lui-même.' }
  const A = byId(s, a), B = byId(s, b)
  if (!A || !B) return { ok: false, msg: 'Équipement introuvable.' }
  if (s.links.some((l) => linkKey(l.a, l.b) === linkKey(a, b))) return { ok: false, msg: 'Ces deux équipements sont déjà reliés.' }
  if (portsUsed(s, a) >= TYPES[A.type].ports) return { ok: false, msg: `« ${A.name} » n'a plus de port libre (${TYPES[A.type].ports} au maximum).` }
  if (portsUsed(s, b) >= TYPES[B.type].ports) return { ok: false, msg: `« ${B.name} » n'a plus de port libre (${TYPES[B.type].ports} au maximum).` }
  s.links.push({ a, b })
  return { ok: true }
}
export const removeLink = (s, a, b) => { s.links = s.links.filter((l) => linkKey(l.a, l.b) !== linkKey(a, b)) }

export function equip(s, id, moduleId) {
  const d = byId(s, id)
  if (!d) return { ok: false, msg: "Dépose le module sur un équipement." }
  if (!MODULES[moduleId]) return { ok: false, msg: 'Module inconnu.' }
  if (!compatible(moduleId, d.type)) return { ok: false, msg: `« ${MODULES[moduleId].label} » ne peut pas équiper un(e) ${TYPES[d.type].label.toLowerCase()}.` }
  if (d.modules.includes(moduleId)) return { ok: false, msg: `« ${d.name} » a déjà ce module.` }
  d.modules.push(moduleId)
  return { ok: true }
}
export const unequip = (s, id, moduleId) => { const d = byId(s, id); if (d) d.modules = d.modules.filter((m) => m !== moduleId) }

// Validation d'un état importé (fichier JSON) : on ne fait confiance à rien.
export function parseState(raw) {
  let o
  try { o = typeof raw === 'string' ? JSON.parse(raw) : raw } catch { return null }
  if (!o || typeof o !== 'object' || !Array.isArray(o.devices) || !Array.isArray(o.links) || o.devices.length > 150 || o.links.length > 400) return null
  const s = emptyState(), ids = new Set(), cells = new Set()
  for (const d of o.devices) {
    if (!d || !TYPES[d.type] || !inGrid(d.x, d.y) || typeof d.id !== 'string' || !/^d\d{1,5}$/.test(d.id) || ids.has(d.id) || cells.has(d.x + ',' + d.y)) return null
    ids.add(d.id); cells.add(d.x + ',' + d.y)
    s.devices.push({ id: d.id, type: d.type, x: d.x, y: d.y, name: String(d.name ?? TYPES[d.type].short).slice(0, 24), updated: d.updated !== false,
      modules: [...new Set((Array.isArray(d.modules) ? d.modules : []).filter((m) => compatible(m, d.type)))],
      ...(d.type === 'firewall' ? { policy: d.policy === 'open' ? 'open' : 'strict' } : {}) })
  }
  if (o.zones && typeof o.zones === 'object') {
    for (const [k, v] of Object.entries(o.zones)) {
      const m = /^(-?\d{1,3}),(-?\d{1,3})$/.exec(k)
      if (m) paintCell(s, Number(m[1]), Number(m[2]), v)
    }
  }
  for (const d of o.devices) if (VLANS[d.vlan] && d.vlan !== 1 && !(d.x + ',' + d.y in s.zones)) paintCell(s, d.x, d.y, d.vlan) // ancien plan : le VLAN de la machine devient une zone
  for (const l of o.links) {
    if (!l || !ids.has(l.a) || !ids.has(l.b)) return null
    const r = addLink(s, l.a, l.b); if (!r.ok) return null
  }
  s.seq = Math.max(1, ...s.devices.map((d) => Number(d.id.slice(1)) + 1))
  return s
}

// ---------- géométrie isométrique ----------
// (x, y) = case du modèle · r = quart de tour de la vue (0 à 3) · (u, v) = case à l'écran. Le monde n'a pas de bord.
export const rot = (x, y, r) => [[x, y], [0 - y, x], [0 - x, 0 - y], [y, 0 - x]][((r % 4) + 4) % 4]
export const unrot = (u, v, r) => [[u, v], [v, 0 - u], [0 - u, 0 - v], [0 - v, u]][((r % 4) + 4) % 4]
export const project = (u, v, z = 0) => [(u - v) * TW / 2, (u + v) * TH / 2 - z]
export function cellAt(sx, sy, r) {
  const a = sx / (TW / 2), b = sy / (TH / 2)
  const u = Math.floor((a + b) / 2), v = Math.floor((b - a) / 2)
  const [x, y] = unrot(u, v, r)
  return inGrid(x, y) ? [x, y] : null
}
