// Exemples de réseaux prêts à charger. Chaque exemple est volontairement imparfait (sauf « référence ») :
// le but est de lancer le test, de repérer les failles puis de les corriger.
import { addDevice, addLink, emptyState, paintCell } from './model.js'

// d : [clé, type, x, y, options]  ·  l : [clé, clé]  ·  z : zones peintes au sol [vlan, x0, y0, x1, y1] (les suivantes recouvrent les précédentes)
const ALL_PC = ['antivirus', 'diskenc', 'mfa', 'pwd', 'hostfw', 'logs']
export const PRESETS = [
  {
    id: 'plat', title: 'Réseau à plat', tags: ['Sans VLAN', 'Sans DMZ'], level: 'Débutant',
    desc: "Tout est branché sur le même switch, sans pare-feu ni protections. Le réseau de beaucoup de petites structures.",
    hint: "Lance le test : un seul poste infecté donne accès à tout, base et sauvegardes comprises.",
    d: [['att', 'attacker', 0, 0], ['net', 'internet', 2, 0], ['rt', 'router', 4, 0], ['sw', 'switch', 6, 0], ['web', 'server', 8, -2], ['db', 'db', 8, 2], ['bk', 'backup', 6, 3], ['pc1', 'pc', 4, 3], ['pc2', 'pc', 4, -3]],
    l: [['att', 'net'], ['net', 'rt'], ['rt', 'sw'], ['sw', 'web'], ['sw', 'db'], ['sw', 'bk'], ['sw', 'pc1'], ['sw', 'pc2']],
  },
  {
    id: 'sansdmz', title: 'Pare-feu sans DMZ', tags: ['Pare-feu permissif', 'Sans DMZ'], level: 'Débutant',
    desc: "Un pare-feu est là, mais il laisse tout passer et le serveur web vit au milieu du réseau interne.",
    hint: "Un pare-feu mal réglé est un décor. Passe sa politique en « Strict » (fiche du pare-feu, onglet Réseau) et relance.",
    d: [['att', 'attacker', 0, 0], ['net', 'internet', 2, 0], ['fw', 'firewall', 4, 0, { policy: 'open', modules: ['pwd'] }], ['sw', 'switch', 6, 0], ['web', 'server', 8, -2, { modules: ['antivirus'] }], ['db', 'db', 8, 2], ['pc1', 'pc', 6, 3, { modules: ['antivirus'] }], ['bk', 'backup', 4, 3]],
    l: [['att', 'net'], ['net', 'fw'], ['fw', 'sw'], ['sw', 'web'], ['sw', 'db'], ['sw', 'pc1'], ['sw', 'bk']],
  },
  {
    id: 'dmz', title: 'Avec DMZ et VLAN', tags: ['DMZ', 'VLAN', 'Pare-feu strict'], level: 'Intermédiaire',
    desc: "Le serveur web est isolé en DMZ (VLAN 30). La base et les sauvegardes sont dans un VLAN interne, les postes dans un autre.",
    hint: "Même si le serveur web tombe, le pirate ne peut pas rebondir vers la base. Retire la DMZ en changeant le VLAN du serveur pour comparer.",
    d: [['att', 'attacker', 0, 0], ['net', 'internet', 2, 0], ['fw', 'firewall', 4, 0, { policy: 'strict', modules: ['pwd', 'logs'] }], ['web', 'server', 4, -3, { modules: ['antivirus'] }], ['sw', 'switch', 6, 0], ['db', 'db', 8, -2], ['bk', 'backup', 8, 2], ['pc1', 'pc', 6, 3, { modules: ['antivirus'] }], ['pc2', 'pc', 4, 3, { modules: ['antivirus'] }]],
    l: [['att', 'net'], ['net', 'fw'], ['fw', 'web'], ['fw', 'sw'], ['sw', 'db'], ['sw', 'bk'], ['sw', 'pc1'], ['sw', 'pc2']],
    z: [[30, 3, -4, 5, -2], [20, 7, -3, 9, 3], [10, 3, 2, 6, 4]],
  },
  {
    id: 'sansvpn', title: 'Télétravail sans VPN', tags: ['Sans VPN', 'Accès exposé'], level: 'Intermédiaire',
    desc: "Pour que les télétravailleurs accèdent aux outils, le pare-feu a été ouvert vers l'intérieur. Pratique, mais dangereux.",
    hint: "Les services internes sont joignables depuis Internet. Compare avec l'exemple « Télétravail avec VPN ».",
    d: [['att', 'attacker', 0, 0], ['net', 'internet', 2, 0], ['lap', 'laptop', 2, -3, { modules: ['antivirus'] }], ['fw', 'firewall', 4, 0, { policy: 'open', modules: ['pwd'] }], ['sw', 'switch', 6, 0], ['web', 'server', 8, -2, { modules: ['antivirus', 'waf'] }], ['db', 'db', 8, 2, { modules: ['pwd'] }], ['pc1', 'pc', 6, 3, { modules: ['antivirus'] }]],
    l: [['att', 'net'], ['lap', 'net'], ['net', 'fw'], ['fw', 'sw'], ['sw', 'web'], ['sw', 'db'], ['sw', 'pc1']],
  },
  {
    id: 'vpn', title: 'Télétravail avec VPN', tags: ['VPN', 'DMZ', 'VLAN'], level: 'Intermédiaire',
    desc: "L'accès interne passe par une passerelle VPN. Le serveur web reste en DMZ. Mais le VPN n'a pas encore de double authentification.",
    hint: "Un mot de passe volé suffit à entrer. Installe la double authentification sur le VPN (fiche, onglet Modules) et relance.",
    d: [['att', 'attacker', 0, 0], ['net', 'internet', 2, 0], ['lap', 'laptop', 2, -3, { modules: ['antivirus', 'diskenc'] }], ['vpn', 'vpn', 2, 3, { modules: ['pwd'] }], ['fw', 'firewall', 4, 0, { policy: 'strict', modules: ['pwd', 'logs'] }], ['web', 'server', 4, -3, { modules: ['antivirus', 'waf'] }], ['sw', 'switch', 6, 0], ['db', 'db', 8, -2, { modules: ['hostfw'] }], ['pc1', 'pc', 6, 3, { modules: ['antivirus'] }]],
    l: [['att', 'net'], ['lap', 'net'], ['net', 'vpn'], ['net', 'fw'], ['fw', 'web'], ['fw', 'sw'], ['vpn', 'sw'], ['sw', 'db'], ['sw', 'pc1']],
    z: [[30, 3, -4, 5, -2], [20, 7, -3, 9, -1], [10, 5, 2, 7, 4]],
  },
  {
    id: 'wifi', title: 'Wi-Fi et objets connectés', tags: ['Wi-Fi', 'IoT', 'VLAN'], level: 'Intermédiaire',
    desc: "Une borne Wi-Fi sans chiffrement fort et une caméra avec son mot de passe d'usine, tous deux dans le réseau principal.",
    hint: "Place le Wi-Fi dans le VLAN Invités (40), la caméra dans le VLAN Objets (50), active WPA3 et change les mots de passe.",
    d: [['att', 'attacker', 0, 0], ['net', 'internet', 2, 0], ['fw', 'firewall', 4, 0, { policy: 'strict', modules: ['pwd'] }], ['sw', 'switch', 6, 0], ['wf', 'wifi', 6, -3], ['cam', 'iot', 8, -1], ['db', 'db', 8, 2], ['pc1', 'pc', 6, 3, { modules: ['antivirus'] }]],
    l: [['att', 'net'], ['net', 'fw'], ['fw', 'sw'], ['sw', 'wf'], ['sw', 'cam'], ['sw', 'db'], ['sw', 'pc1']],
    z: [[20, 7, 1, 9, 3], [10, 5, 2, 6, 4]],
  },
  {
    id: 'entreprise', title: 'Entreprise complète', tags: ['Messagerie', 'Annuaire', 'SIEM', 'Pot de miel', 'Anti-DDoS'], level: 'Avancé',
    desc: "Un réseau d'entreprise avec ses services : messagerie en DMZ, annuaire, supervision, pot de miel et anti-DDoS. Quelques réglages manquent.",
    hint: "Trouve ce qui manque : antispam, double authentification de l'annuaire, journaux sur les machines. Le pot de miel déclenche-t-il une alerte ?",
    d: [['att', 'attacker', 0, 0], ['net', 'internet', 2, 0], ['cdn', 'cdn', 4, 0], ['fw', 'firewall', 6, 0, { policy: 'strict', modules: ['pwd', 'logs', 'ids'] }],
      ['sdmz', 'switch', 6, -2], ['web', 'server', 4, -2, { modules: ['antivirus', 'waf'] }], ['mail', 'mail', 8, -2, { modules: ['antivirus'] }],
      ['sw', 'switch', 8, 0], ['ad', 'ad', 10, -1, { modules: ['pwd'] }], ['db', 'db', 10, 1, { modules: ['diskenc', 'hostfw'] }], ['bk', 'backup', 10, 3, { modules: ['diskenc'] }],
      ['siem', 'siem', 12, 0, { modules: ['pwd'] }], ['hp', 'honeypot', 12, 2],
      ['pc1', 'pc', 8, 3, { modules: ['antivirus', 'logs'] }], ['pc2', 'pc', 6, 3]],
    l: [['att', 'net'], ['net', 'cdn'], ['cdn', 'fw'], ['fw', 'sdmz'], ['fw', 'sw'], ['sdmz', 'web'], ['sdmz', 'mail'], ['sw', 'ad'], ['sw', 'db'], ['sw', 'bk'], ['sw', 'siem'], ['sw', 'hp'], ['sw', 'pc1'], ['sw', 'pc2']],
    z: [[30, 3, -3, 9, -1], [20, 9, -1, 12, 3], [10, 5, 2, 8, 4]],
  },
  {
    id: 'reference', title: 'Réseau de référence', tags: ['DMZ', 'VLAN', 'VPN', 'Durci'], level: 'Avancé',
    desc: "Le même réseau, bien conçu : zones séparées, pare-feu strict, VPN avec double authentification, Wi-Fi invités isolé, objets cloisonnés, sauvegardes immuables.",
    hint: "Lance le test : tout est au vert. Casse une protection à la fois pour voir laquelle compte vraiment.",
    d: [['att', 'attacker', 0, 0], ['net', 'internet', 1, 0], ['cdn', 'cdn', 3, 0], ['lap', 'laptop', 2, -3, { modules: ['antivirus', 'diskenc', 'pwd', 'hostfw', 'mfa', 'logs'] }], ['vpn', 'vpn', 2, 3, { modules: ['mfa', 'pwd'] }],
      ['fw', 'firewall', 4, 0, { policy: 'strict', modules: ['pwd', 'logs', 'ids'] }], ['web', 'server', 4, -3, { modules: ['antivirus', 'waf', 'tls', 'mfa', 'pwd', 'hostfw', 'logs', 'diskenc'] }],
      ['sw', 'switch', 6, 0, { modules: ['pwd'] }], ['db', 'db', 8, -2, { modules: ['diskenc', 'tls', 'pwd', 'hostfw', 'logs'] }], ['bk', 'backup', 8, 2, { modules: ['diskenc', 'immutable', 'hostfw'] }],
      ['pc1', 'pc', 6, 3, { vlan: 10, modules: ALL_PC }], ['pc2', 'pc', 4, 3, { vlan: 10, modules: ALL_PC }],
      ['wf', 'wifi', 6, -3, { modules: ['wpa3', 'pwd'] }], ['cam', 'iot', 8, 0, { modules: ['pwd'] }]],
    l: [['att', 'net'], ['lap', 'net'], ['net', 'vpn'], ['net', 'cdn'], ['cdn', 'fw'], ['fw', 'web'], ['fw', 'sw'], ['vpn', 'sw'], ['sw', 'db'], ['sw', 'bk'], ['sw', 'pc1'], ['sw', 'pc2'], ['sw', 'wf'], ['sw', 'cam']],
    z: [[30, 3, -4, 5, -2], [20, 7, -3, 9, -1], [20, 7, 1, 9, 3], [50, 7, 0, 9, 0], [10, 3, 2, 6, 4], [40, 6, -4, 6, -3]],
  },
]

export function buildPreset(p) {
  const s = emptyState(), ids = {}
  for (const [k, type, x, y, extra] of p.d) {
    const r = addDevice(s, type, x, y)
    if (!r.ok) throw new Error(`${p.id}/${k} : ${r.msg}`)
    ids[k] = r.device.id
    if (extra) Object.assign(r.device, extra)
  }
  for (const [v, x0, y0, x1, y1] of p.z ?? []) for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) paintCell(s, x, y, v)
  for (const [a, b] of p.l) { const r = addLink(s, ids[a], ids[b]); if (!r.ok) throw new Error(`${p.id} ${a}-${b} : ${r.msg}`) }
  return s
}
