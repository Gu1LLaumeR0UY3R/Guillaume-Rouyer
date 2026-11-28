// Simulateur pédagogique d'infrastructure. Pur calcul, sans DOM : testable seul.
// Le modèle est volontairement simple : il illustre des principes (défense en profondeur, moindre privilège,
// segmentation, sauvegardes), il ne remplace pas un vrai audit.

export const TYPES = {
  internet: { label: 'Internet', fixed: true, pos: [8, 50], icon: 'globe',
    role: "Le monde extérieur : visiteurs légitimes… et attaquants. Tout ce qui est relié à Internet sans protection est visible de tous, en permanence.",
    why: "Des robots scannent tout Internet en continu : un service exposé est trouvé en quelques minutes.", hardening: [] },
  firewall: { label: 'Pare-feu', pos: [26, 16], icon: 'shield',
    role: "Filtre le trafic réseau : il décide quels ports et quelles adresses peuvent entrer ou sortir.",
    why: "C'est la première barrière. Sans lui, chaque service de la machine est joignable depuis Internet.",
    hardening: [
      { id: 'deny', label: 'Tout refuser par défaut, n\'ouvrir que 80/443', tip: "Une liste blanche de ports vaut mieux qu'une liste noire : ce qui n'est pas explicitement autorisé est bloqué." },
      { id: 'logs', label: 'Journaliser les connexions refusées', tip: "Les refus répétés révèlent un scan en cours." },
    ] },
  waf: { label: 'WAF / proxy inverse', pos: [26, 50], icon: 'filter',
    role: "Se place devant le site web : il lit les requêtes HTTP, bloque les motifs d'attaque connus et absorbe une partie de la charge.",
    why: "Protège les applications même quand elles ont des failles non corrigées. Ne remplace pas un code sûr.",
    hardening: [
      { id: 'sqli', label: 'Règles anti-injection (SQL, XSS) actives', tip: "Les règles du WAF arrêtent les motifs connus, pas toutes les variantes." },
      { id: 'rate', label: 'Limitation du débit par adresse IP', tip: "Plafonner les requêtes par seconde rend le déni de service bien plus difficile." },
      { id: 'tls', label: 'HTTPS obligatoire (TLS 1.2 minimum)', tip: "Chiffre les échanges et empêche l'écoute ou la modification en route." },
    ] },
  vpn: { label: 'VPN', pos: [26, 84], icon: 'key',
    role: "Un tunnel chiffré réservé aux administrateurs : l'accès aux services d'administration ne se fait qu'à travers lui.",
    why: "Les services d'administration (SSH, bases de données) ne devraient jamais être visibles d'Internet.",
    hardening: [
      { id: 'mfa', label: 'Authentification forte (certificat + second facteur)', tip: "Un VPN protégé par un simple mot de passe devient lui-même la porte d'entrée." },
    ] },
  web: { label: 'Serveur web', pos: [50, 16], icon: 'server',
    role: "Exécute le site ou l'API : c'est la seule partie censée répondre au public.",
    why: "C'est la cible la plus exposée : le code applicatif contient les failles les plus exploitées (injections, XSS).",
    hardening: [
      { id: 'prepared', label: 'Requêtes préparées et validation des entrées', tip: "Les paramètres liés rendent l'injection SQL inopérante, quel que soit le texte envoyé." },
      { id: 'ports', label: 'Ports et services inutiles désactivés', tip: "Chaque service actif est une surface d'attaque en plus. Moins il y en a, mieux c'est." },
      { id: 'patch', label: 'Mises à jour de sécurité automatiques', tip: "La plupart des attaques réussies exploitent des failles dont le correctif existe déjà." },
    ] },
  siem: { label: 'Supervision', pos: [50, 50], icon: 'eye',
    role: "Collecte les journaux de tous les équipements et déclenche des alertes en cas de comportement anormal.",
    why: "On ne peut pas réagir à une attaque qu'on ne voit pas. La durée moyenne avant détection se compte en semaines sans supervision.",
    hardening: [
      { id: 'alerts', label: 'Alertes en temps réel vers une personne', tip: "Des journaux que personne ne lit n'aident pas : il faut une alerte qui arrive à quelqu'un." },
      { id: 'offsite', label: 'Journaux copiés hors des serveurs surveillés', tip: "Un attaquant efface d'abord ses traces : les logs doivent vivre ailleurs." },
    ] },
  ssh: { label: 'Accès admin (SSH)', pos: [50, 84], icon: 'terminal',
    role: "La porte d'administration des serveurs : on s'y connecte pour installer, réparer, configurer.",
    why: "Qui contrôle l'accès admin contrôle toute la machine. C'est la cible préférée des attaques par force brute.",
    hardening: [
      { id: 'keys', label: 'Clés SSH uniquement, root interdit, fail2ban', tip: "Une clé SSH ne se devine pas. Interdire les mots de passe supprime la force brute." },
      { id: 'mfa', label: 'Double authentification sur l\'accès admin', tip: "Même une clé volée ne suffit plus." },
    ] },
  db: { label: 'Base de données', pos: [76, 26], icon: 'database',
    role: "Stocke les données : comptes, messages, contenus. C'est le trésor visé par la plupart des attaques.",
    why: "Une fuite de base de données est l'incident le plus coûteux (données personnelles, obligations légales).",
    hardening: [
      { id: 'leastPriv', label: 'Compte applicatif aux droits minimaux', tip: "Le site n'a besoin ni de supprimer des tables ni de lire toutes les données : il ne doit pas pouvoir le faire." },
      { id: 'encrypt', label: 'Données chiffrées au repos', tip: "Un disque volé ou une sauvegarde qui fuit reste illisible." },
      { id: 'secret', label: 'Mot de passe fort, stocké hors du code', tip: "Jamais de mot de passe dans le dépôt Git : variables d'environnement ou coffre de secrets." },
    ] },
  backup: { label: 'Sauvegarde', pos: [76, 72], icon: 'archive',
    role: "Une copie des données, conservée à part, pour tout restaurer après une panne ou une attaque.",
    why: "C'est la seule vraie réponse à un rançongiciel : on restaure au lieu de payer.",
    hardening: [
      { id: 'immutable', label: 'Copie hors ligne ou immuable (règle 3-2-1)', tip: "Une sauvegarde accessible depuis le réseau sera chiffrée en même temps que le reste." },
      { id: 'tested', label: 'Restauration testée régulièrement', tip: "Une sauvegarde jamais restaurée est une hypothèse, pas une garantie." },
    ] },
}

export const ATTACKS = [
  { id: 'scan', label: 'Scan de ports', summary: "Un robot cherche les services joignables depuis Internet." },
  { id: 'sqli', label: 'Injection SQL', summary: "L'attaquant glisse du SQL dans un formulaire pour lire la base." },
  { id: 'brute', label: 'Force brute SSH', summary: "Des milliers de mots de passe sont essayés sur l'accès admin." },
  { id: 'ddos', label: 'Déni de service', summary: "Un flot de requêtes sature le site pour le rendre indisponible." },
  { id: 'ransom', label: 'Rançongiciel', summary: "Un poste admin est piégé : les données sont chiffrées contre rançon." },
]

export const PRESETS = {
  fragile: {
    label: 'Exemple fragile',
    nodes: { web: {}, db: {}, ssh: {} },
    links: [['internet', 'web'], ['web', 'db'], ['internet', 'ssh']],
  },
  durci: {
    label: 'Exemple durci',
    nodes: {
      firewall: { deny: true, logs: true }, waf: { sqli: true, rate: true, tls: true }, vpn: { mfa: true },
      web: { prepared: true, ports: true, patch: true }, siem: { alerts: true, offsite: true }, ssh: { keys: true, mfa: true },
      db: { leastPriv: true, encrypt: true, secret: true }, backup: { immutable: true, tested: true },
    },
    links: [['internet', 'firewall'], ['firewall', 'waf'], ['waf', 'web'], ['web', 'db'], ['internet', 'vpn'], ['vpn', 'ssh'], ['ssh', 'db'], ['db', 'backup'], ['web', 'siem'], ['db', 'siem']],
  },
  vide: { label: 'Repartir de zéro', nodes: {}, links: [] },
}

// ---------- graphe ----------
export const linkKey = (a, b) => [a, b].sort().join('|')
const present = (s, id) => id === 'internet' || id in s.nodes
function adj(s) {
  const m = new Map()
  for (const [a, b] of s.links) {
    if (!present(s, a) || !present(s, b)) continue
    m.set(a, [...(m.get(a) ?? []), b]); m.set(b, [...(m.get(b) ?? []), a])
  }
  return m
}
// Tous les chemins simples de `from` à `to` (le graphe a au plus 9 sommets).
function paths(s, from, to, forbid = []) {
  const g = adj(s), out = []
  const walk = (cur, seen) => {
    if (cur === to) { out.push(seen); return }
    for (const n of g.get(cur) ?? []) if (!seen.includes(n) && !forbid.includes(n)) walk(n, [...seen, n])
  }
  walk(from, [from])
  return out
}
// Chemins « d'entrée » Internet → cible : seuls les équipements de périmètre (pare-feu, WAF, VPN) peuvent s'intercaler.
// Passer par un autre serveur (web → base, par exemple) est un déplacement interne, pas une exposition à Internet.
const PERIMETER = ['firewall', 'waf', 'vpn']
const entryPaths = (s, to) => paths(s, 'internet', to).filter((p) => p.slice(1, -1).every((n) => PERIMETER.includes(n)))
const has = (s, id, h) => !!s.nodes[id]?.[h]
// Tous les chemins d'entrée passent-ils par un équipement de l'un des types donnés ?
const alwaysVia = (s, to, types) => entryPaths(s, to).every((p) => p.slice(1, -1).some((n) => types.includes(n)))
const reachable = (s, to) => entryPaths(s, to).length > 0
const name = (id) => TYPES[id].label

// ---------- attaques ----------
const R = (status, why, fix = '') => ({ status, why, fix })

function scan(s) {
  const services = ['web', 'ssh', 'db'].filter((id) => present(s, id) && reachable(s, id))
  if (!services.length) return R('na', "Aucun service n'est joignable depuis Internet : le robot ne trouve rien.")
  const open = services.filter((id) => !alwaysVia(s, id, ['firewall', 'vpn']))
  const bad = open.filter((id) => id !== 'web')
  if (bad.length) return R('breached', `Le scan trouve ${bad.map(name).join(' et ')} directement joignable depuis Internet, sans pare-feu ni VPN devant.`, "Place un pare-feu devant, ou réserve ces services à un VPN : ils ne doivent jamais être publics.")
  if (open.includes('web') && !has(s, 'web', 'ports')) return R('breached', "Le serveur web est joignable sans pare-feu et garde des ports inutiles ouverts : le scan les liste.", "Ajoute un pare-feu, et désactive les ports et services inutiles du serveur web.")
  if (!present(s, 'firewall')) return R('contained', "Seul le serveur web répond, et ses ports inutiles sont fermés. Mais sans pare-feu, la moindre erreur de configuration exposerait un service.", "Ajoute un pare-feu : c'est une seconde barrière qui ne dépend pas du serveur.")
  if (!has(s, 'firewall', 'deny')) return R('contained', "Le pare-feu existe mais sa règle par défaut est permissive : des ports inutiles peuvent rester ouverts.", "Passe le pare-feu en « tout refuser par défaut » et n'ouvre que 80/443.")
  return R('blocked', "Le pare-feu refuse tout sauf 80/443 : le scan ne voit que le site web, rien d'autre.")
}

function sqli(s) {
  if (!present(s, 'web')) return R('na', "Il n'y a pas de site web à attaquer.")
  if (!present(s, 'db')) return R('na', "Le site n'a pas de base de données : il n'y a rien à lire par injection.")
  if (!reachable(s, 'web')) return R('na', "Le serveur web n'est pas joignable depuis Internet.")
  if (!paths(s, 'web', 'db', ['internet']).length) return R('na', "Le serveur web n'est relié à aucune base de données : l'injection n'a pas de cible.")
  if (has(s, 'web', 'prepared')) return R('blocked', "Les requêtes préparées traitent la saisie comme une simple donnée : l'apostrophe de l'attaquant n'a aucun effet.")
  const waf = alwaysVia(s, 'web', ['waf']) && has(s, 'waf', 'sqli')
  const lp = has(s, 'db', 'leastPriv')
  if (waf && lp) return R('contained', "Le WAF arrête les motifs connus, et le compte de la base a des droits minimaux. Une variante de l'attaque pourrait passer, mais ne lirait presque rien.", "Corrige à la source : requêtes préparées sur le serveur web.")
  if (waf) return R('contained', "Le WAF arrête les motifs d'injection connus, mais une variante bien choisie peut le contourner : la faille du code existe toujours.", "Corrige à la source : requêtes préparées. Ajoute aussi des droits minimaux sur la base.")
  if (lp) return R('contained', "L'injection fonctionne, mais le compte de la base n'a que des droits limités : l'attaquant lit peu de données et ne peut rien détruire.", "Corrige la faille avec des requêtes préparées et ajoute un WAF.")
  return R('breached', "L'attaquant injecte du SQL dans le formulaire et la base répond à tout : comptes, mots de passe, messages.", "Utilise des requêtes préparées, donne des droits minimaux au compte applicatif, et mets un WAF devant.")
}

function brute(s) {
  if (!present(s, 'ssh')) return R('na', "Il n'y a pas d'accès administrateur à attaquer.")
  if (!reachable(s, 'ssh')) return R('blocked', "L'accès admin n'est relié à rien d'accessible depuis Internet.")
  const vpn = alwaysVia(s, 'ssh', ['vpn'])
  const fw = present(s, 'firewall') && has(s, 'firewall', 'deny') && alwaysVia(s, 'ssh', ['firewall'])
  if (vpn) return R('blocked', "L'accès admin est invisible depuis Internet : il faut d'abord passer le VPN. Un robot ne peut même pas tenter un mot de passe.")
  if (fw) return R('blocked', "Le pare-feu ferme le port d'administration au public : les tentatives n'arrivent jamais.")
  if (has(s, 'ssh', 'keys')) return R('contained', "Le port est visible mais seules les clés sont acceptées : les mots de passe devinés ne servent à rien. Le bruit des tentatives reste.", "Cache l'accès derrière un VPN pour qu'il ne soit plus visible du tout.")
  return R('breached', "Le port d'administration est visible et accepte les mots de passe : après quelques milliers d'essais, un mot de passe faible cède.", "Réserve l'accès admin à un VPN, impose des clés SSH et interdis la connexion du compte root.")
}

function ddos(s) {
  if (!present(s, 'web') || !reachable(s, 'web')) return R('na', "Aucun site n'est joignable : il n'y a rien à saturer.")
  const waf = alwaysVia(s, 'web', ['waf'])
  if (!waf) return R('breached', "Le serveur reçoit seul tout le flot de requêtes : il sature et le site devient indisponible.", "Place un proxy inverse / WAF devant, avec une limitation de débit par adresse.")
  if (has(s, 'waf', 'rate')) return R('blocked', "Le proxy limite le nombre de requêtes par adresse et absorbe le flot : le site reste disponible.")
  return R('contained', "Le proxy absorbe une partie de la charge, mais sans limitation de débit les requêtes abusives continuent de passer : le site ralentit.", "Active la limitation de débit par adresse IP sur le WAF.")
}

function ransom(s) {
  if (!present(s, 'db')) return R('na', "Il n'y a pas de données à chiffrer.")
  const b = present(s, 'backup') && paths(s, 'db', 'backup', ['internet']).length > 0
  if (!b) return R('breached', "Les données sont chiffrées et il n'existe aucune copie récupérable : il faut payer ou tout perdre.", "Mets en place des sauvegardes séparées, dont une hors ligne ou immuable.")
  if (!has(s, 'backup', 'immutable')) return R('breached', "La sauvegarde est accessible depuis le réseau : le rançongiciel la chiffre en même temps que la base.", "Garde une copie hors ligne ou immuable : c'est elle qui sauve quand tout le reste est chiffré.")
  if (!has(s, 'backup', 'tested')) return R('contained', "La copie immuable est intacte : on restaure. Mais la restauration n'a jamais été testée, la durée d'indisponibilité est incertaine.", "Teste la restauration régulièrement et chronomètre-la.")
  return R('contained', "La copie immuable est intacte et la restauration est rodée : quelques heures d'indisponibilité, aucune rançon à payer.")
}

const RUN = { scan, sqli, brute, ddos, ransom }

// Détection : une supervision avec alertes repère l'attaque même quand elle passe (ou passe en partie).
export function detection(s) {
  if (!present(s, 'siem')) return { on: false, note: "Aucune supervision : l'attaque se déroule sans que personne ne la voie." }
  if (!has(s, 'siem', 'alerts')) return { on: false, note: "Les journaux existent mais aucune alerte n'est configurée : personne n'est prévenu." }
  return { on: true, note: "La supervision détecte l'activité anormale et alerte l'équipe." }
}

export function simulate(s, id) {
  const r = RUN[id](s)
  const d = detection(s)
  return { id, ...r, detected: r.status === 'na' || r.status === 'blocked' ? null : d.on, detectNote: r.status === 'na' || r.status === 'blocked' ? '' : d.note }
}
export const simulateAll = (s) => ATTACKS.map((a) => simulate(s, a.id))
export const resilience = (res) => res.filter((r) => r.status === 'blocked' || r.status === 'contained' || r.status === 'na').length

// Équipements directement exposés à Internet, sans pare-feu ni VPN devant (pour les repères visuels de la carte).
export function exposed(s) {
  return ['web', 'ssh', 'db', 'backup', 'siem'].filter((id) => present(s, id) && reachable(s, id) && !alwaysVia(s, id, ['firewall', 'vpn']))
}
