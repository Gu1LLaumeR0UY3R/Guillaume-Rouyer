// Simulation du bac à sable : cherche les chemins que peuvent prendre des paquets (VLAN, pare-feu, VPN)
// puis joue des scénarios d'attaque. Aucun accès au DOM : testable seul.
import { TYPES, VLANS, byId, linksOf, vlanCapable, vlanOf } from './model.js'

const L2 = ['switch', 'wifi']
const isHost = (d) => !!TYPES[d.type].host
const zoneOf = (d) => (d.type === 'attacker' || d.type === 'internet' ? 'internet' : d.vlan ?? 1)
export const zoneName = (z) => (z === 'internet' ? 'Internet' : z === 'vpn' ? 'tunnel VPN' : VLANS[z]?.name ?? 'zone')
const has = (d, m) => d.modules.includes(m)
const neighbors = (s, id) => linksOf(s, id).map((l) => byId(s, l.a === id ? l.b : l.a)).filter(Boolean)

// Politique d'un pare-feu : le trafic de la zone `src` vers l'équipement `dst` est-il autorisé ?
function allowed(policy, src, dst) {
  if (policy === 'open') return true
  const z = zoneOf(dst)
  if (src === 'vpn') return true // tunnel authentifié : traité comme un administrateur
  if (src === 'internet') return z === 30 && (dst.type === 'server' || dst.type === 'mail') // seuls le site web et la messagerie sont publiés
  if (z === 'internet') return true
  if (src === 30 || src === 40 || src === 50) return false // DMZ, invités, objets : jamais vers l'intérieur
  return true
}

/** Plus court chemin valide de `from` à `to`. Renvoie { ok, path } ou { ok:false, block } (où et pourquoi le trafic s'arrête). */
export function findPath(s, from, to, opt = {}) {
  const src = byId(s, from), dst = byId(s, to)
  if (!src || !dst) return { ok: false, block: null }
  const srcZone = opt.srcZone ?? zoneOf(src)
  const start = L2.includes(src.type) ? (src.type === 'wifi' ? src.vlan : null) : isHost(src) || src.type === 'attacker' ? src.vlan ?? null : null
  const queue = [{ id: from, seg: start, path: [from] }], seen = new Set([from + '|' + start])
  let block = null
  const stop = (path, at, reason, kind) => { if (!block || path.length > block.path.length) block = { path, at, reason, kind } }
  while (queue.length) {
    const { id, seg, path } = queue.shift()
    for (const n of neighbors(s, id)) {
      if (path.includes(n.id) && !L2.includes(n.type)) continue // un switch peut être revu : le trafic passe par le routeur puis revient (routeur sur un fil)
      const np = [...path, n.id]
      let nseg = seg
      if (n.id === to) {
        if ((isHost(n) || n.type === 'attacker') && seg !== null && seg !== undefined && n.vlan !== undefined && seg !== n.vlan) { stop(np, n.id, `VLAN différent : « ${n.name} » est dans « ${zoneName(n.vlan)} », le réseau local transporte « ${zoneName(seg)} »`, 'vlan'); continue }
        return { ok: true, path: np }
      }
      if (isHost(n) || n.type === 'attacker') continue // une machine ne fait pas suivre le trafic
      if (L2.includes(n.type)) {
        if (n.type === 'wifi') { if (seg !== null && seg !== undefined && seg !== n.vlan) { stop(np, n.id, `Le Wi-Fi « ${n.name} » est dans « ${zoneName(n.vlan)} » : le trafic ne passe pas d'un VLAN à l'autre sans routeur`, 'vlan'); continue } nseg = n.vlan }
      } else {
        nseg = null
        if (n.type === 'firewall' && !allowed(n.policy ?? 'strict', srcZone, dst)) { stop(np, n.id, `Le pare-feu « ${n.name} » refuse : ${zoneName(srcZone)} → ${zoneName(zoneOf(dst))}`, 'firewall'); continue }
        if (n.type === 'vpn' && !opt.vpn) { stop(np, n.id, `Le VPN « ${n.name} » exige une authentification`, 'vpn'); continue }
      }
      const key = n.id + '|' + nseg
      if (seen.has(key)) continue
      seen.add(key); queue.push({ id: n.id, seg: nseg, path: np })
    }
  }
  return { ok: false, block }
}

// Rebond : depuis une machine compromise, que peut atteindre l'attaquant ?
function pivot(s, from, opt = {}) {
  const hits = [], blocks = [], decoys = []
  for (const t of s.devices.filter((d) => isHost(d) && d.id !== from && d.type !== 'ad' && d.type !== 'siem')) {
    const r = findPath(s, from, t.id, opt)
    if (t.type === 'honeypot') { if (r.ok) decoys.push({ id: t.id, path: r.path }); continue }
    if (!r.ok) { if (r.block && r.block.kind !== 'vpn') blocks.push({ id: t.id, path: r.block.path, at: r.block.at, reason: r.block.reason }); continue }
    if (has(t, 'hostfw')) blocks.push({ id: t.id, path: r.path, at: t.id, reason: `Le pare-feu local de « ${t.name} » bloque la connexion` })
    else hits.push({ id: t.id, path: r.path })
  }
  return { hits, blocks, decoys }
}

const step = (kind, path, outcome, at, label) => ({ kind, path, outcome, at: at ?? path[path.length - 1], label })
const names = (s, ids) => ids.map((i) => byId(s, i)?.name).filter(Boolean).join(', ')

export const SCENARIOS = [
  { id: 'visiteur', title: 'Visiteur légitime', icon: 'globe', goal: 'Le site doit rester accessible au public.' },
  { id: 'web', title: 'Injection web', icon: 'bug', goal: "Un pirate envoie des requêtes piégées au serveur web." },
  { id: 'ddos', title: 'Déni de service (DDoS)', icon: 'cloud', goal: "Un pirate inonde le serveur web de requêtes pour le mettre hors service." },
  { id: 'db', title: 'Accès direct aux données', icon: 'database', goal: "Un pirate cherche à joindre la base de données ou l'annuaire depuis Internet." },
  { id: 'phish', title: 'Hameçonnage', icon: 'mail', goal: "Un courriel piégé arrive chez les employés." },
  { id: 'wifi', title: 'Intrusion Wi-Fi', icon: 'wifi', goal: "Un pirate à proximité tente de rejoindre le Wi-Fi." },
  { id: 'iot', title: 'Objet connecté', icon: 'camera', goal: "Un pirate teste les mots de passe par défaut des objets." },
  { id: 'vpn', title: 'Mot de passe VPN volé', icon: 'vpn', goal: "Un pirate se connecte au VPN avec un mot de passe volé." },
  { id: 'ad', title: "Vol de l'annuaire", icon: 'users', goal: "Avec une machine compromise, le pirate s'attaque à l'annuaire de l'entreprise." },
  { id: 'ransom', title: 'Rançongiciel', icon: 'archive', goal: "Une machine infectée chiffre ce qu'elle atteint, sauvegardes comprises." },
]

// Le VLAN de chaque machine vient de la zone peinte au sol sous elle
function resolve(s0) {
  const s = JSON.parse(JSON.stringify(s0))
  for (const d of s.devices) if (vlanCapable(d.type)) d.vlan = vlanOf(s, d)
  return s
}

export function runTests(s0) {
  const s = resolve(s0)
  const out = { ready: false, msg: '', results: [], score: 100, flags: {}, events: { siem: false, honeypot: false } }
  const attacker = s.devices.find((d) => d.type === 'attacker'), internet = s.devices.find((d) => d.type === 'internet')
  if (!attacker) { out.msg = "Ajoute un « Pirate » relié à Internet : sans attaquant, il n'y a rien à tester."; return out }
  out.ready = true
  const flag = (id, sev) => { if (out.flags[id] !== 'bad') out.flags[id] = sev }
  const compromised = new Map() // id → chemin depuis la source
  const footholds = [] // { id, opt }
  const hostTargets = (type) => s.devices.filter((d) => d.type === type)
  const siems = hostTargets('siem')
  const R = (id) => ({ ...SCENARIOS.find((x) => x.id === id), status: 'ok', text: '', fix: '', steps: [] })
  // une détection réduit les dégâts : l'équipe réagit plus vite (30 % de pénalité en moins)
  const add = (r, pen) => { r.pen = r.det ? Math.round(pen * 0.7) : pen; out.results.push(r); out.score -= r.pen }
  // une machine est « surveillée » si elle envoie ses journaux et qu'un SIEM est joignable
  const watched = (id) => { const h = byId(s, id); return !!h && has(h, 'logs') && siems.some((sm) => findPath(s, id, sm.id, { srcZone: zoneOf(h) }).ok) }
  const detNote = (r, ids, paths = []) => {
    const idsOnPath = siems.length && paths.flat().some((i) => { const d = byId(s, i); return d && ['firewall', 'router'].includes(d.type) && has(d, 'ids') })
    if (r.alert) { r.det = true; out.events.honeypot = true; return " Le pot de miel a piégé l'attaquant : alerte immédiate." }
    if (ids.some(watched) || idsOnPath) { r.det = true; out.events.siem = true; return ' Attaque détectée par la supervision : l’équipe peut réagir.' }
    if (!siems.length && ids.some((i) => has(byId(s, i), 'logs'))) return ' Les journaux existent mais aucun SIEM ne les centralise.'
    return ' Attaque silencieuse : aucune supervision.'
  }

  // rebond depuis une machine compromise : ajoute des étapes et renvoie les machines atteintes
  const rebound = (r, fromId, opt = {}, maxSteps = 3) => {
    const pv = pivot(s, fromId, opt), real = pv.hits.filter((h) => byId(s, h.id).type !== 'backup')
    pv.hits.forEach((h) => { if (!compromised.has(h.id)) compromised.set(h.id, h.path); flag(h.id, 'bad') })
    footholds.push({ id: fromId, opt })
    pv.hits.slice(0, maxSteps).forEach((h) => r.steps.push(step('lateral', h.path, 'hit')))
    pv.blocks.slice(0, 2).forEach((b) => r.steps.push(step('lateral', b.path.slice(0, b.path.indexOf(b.at) + 1), 'blocked', b.at, b.reason)))
    if (pv.decoys.length) { r.alert = true; r.steps.push(step('lateral', pv.decoys[0].path, 'blocked', pv.decoys[0].id, 'Le pot de miel déclenche une alerte')) }
    return { real, pv }
  }

  // 1. visiteur légitime
  if (internet && hostTargets('server').length) {
    const r = R('visiteur'); let bad = 0
    for (const sv of hostTargets('server')) {
      const f = findPath(s, internet.id, sv.id, { srcZone: 'internet' })
      if (f.ok) r.steps.push(step('legit', f.path, 'pass'))
      else { bad++; flag(sv.id, 'warn'); if (f.block) r.steps.push(step('legit', f.block.path, 'blocked', f.block.at, f.block.reason)); r.why = f.block?.reason }
    }
    if (bad) { r.status = 'warn'; r.text = `Le site n'est pas joignable par les visiteurs${r.why ? ' : ' + r.why : ' : aucun chemin jusqu’au serveur web'}.`; r.fix = "Place le serveur web dans une zone DMZ (VLAN 30), derrière le pare-feu, et relie-le à Internet." }
    else r.text = 'Les visiteurs atteignent bien le serveur web.'
    add(r, bad ? 4 : 0)
  }

  // 2. injection web
  if (hostTargets('server').length) {
    const r = R('web'); let pen = 0, hit = [], warn = [], blocked = []
    for (const sv of hostTargets('server')) {
      const f = findPath(s, attacker.id, sv.id, { srcZone: 'internet' })
      if (!f.ok) { if (f.block) r.steps.push(step('attack', f.block.path, 'blocked', f.block.at, f.block.reason)); blocked.push(sv.name); continue }
      if (has(sv, 'waf') && sv.updated) { r.steps.push(step('attack', f.path, 'blocked', sv.id, 'Le WAF filtre la requête piégée')); blocked.push(sv.name) }
      else if (has(sv, 'waf')) { r.steps.push(step('attack', f.path, 'blocked', sv.id, 'Le WAF bloque, mais le serveur n’est pas à jour')); warn.push(sv.name); flag(sv.id, 'warn') }
      else { r.steps.push(step('attack', f.path, 'hit')); hit.push({ sv, path: f.path }); flag(sv.id, 'bad'); compromised.set(sv.id, f.path) }
    }
    let extra = ''
    for (const { sv } of hit) { const { real, pv } = rebound(r, sv.id); pen += 12 + real.length * 5; extra += real.length ? ` Rebond depuis « ${sv.name} » vers : ${names(s, real.map((h) => h.id))}.` : pv.blocks.length ? ` Le rebond depuis « ${sv.name} » est bloqué.` : '' }
    if (hit.length) {
      r.status = 'bad'; r.text = `Serveur compromis : ${names(s, hit.map((h) => h.sv.id))} (aucun WAF).${extra}`
      r.fix = 'Installe un WAF sur le serveur, garde-le à jour, et isole-le dans une zone DMZ pour limiter le rebond.'
      r.text += detNote(r, hit.map((h) => h.sv.id), hit.map((h) => h.path))
    } else if (warn.length) { r.status = 'warn'; pen = 5; r.text = `Le WAF protège, mais « ${warn.join(', ')} » n'est pas à jour : une faille connue peut le contourner.`; r.fix = 'Applique les correctifs du système.' }
    else if (blocked.length === hostTargets('server').length) { r.text = 'Les requêtes piégées sont arrêtées avant de nuire.' }
    add(r, pen)
  }

  // 3. déni de service
  if (hostTargets('server').length) {
    const r = R('ddos'); const down = []; let absorbed = 0
    for (const sv of hostTargets('server')) {
      const f = findPath(s, attacker.id, sv.id, { srcZone: 'internet' })
      if (!f.ok) continue
      const k = f.path.findIndex((i) => byId(s, i).type === 'cdn')
      if (k >= 0) { absorbed++; r.steps.push(step('attack', f.path.slice(0, k + 1), 'blocked', f.path[k], 'Le service Anti-DDoS absorbe le flot de requêtes')) }
      else { down.push(sv); flag(sv.id, 'bad'); r.steps.push(step('attack', f.path, 'hit')) }
    }
    if (down.length) { r.status = 'bad'; r.text = `Le serveur « ${names(s, down.map((d) => d.id))} » est saturé : le site est indisponible pour tout le monde.`; r.fix = 'Place un service Anti-DDoS / CDN entre Internet et le pare-feu.'; add(r, 10) }
    else if (absorbed) { r.text = 'Le flot de requêtes est absorbé en amont : le site reste en ligne.'; add(r, 0) }
  }

  // 4. accès direct aux données (base et annuaire)
  const vaults = [...hostTargets('db'), ...hostTargets('ad')]
  if (vaults.length) {
    const r = R('db'); const hit = []
    for (const v of vaults) {
      const f = findPath(s, attacker.id, v.id, { srcZone: 'internet' })
      if (f.ok) { hit.push({ v, path: f.path }); r.steps.push(step('attack', f.path, 'hit')); flag(v.id, 'bad'); compromised.set(v.id, f.path); if (v.type === 'ad') footholds.push({ id: v.id, opt: {} }) }
      else if (f.block) r.steps.push(step('attack', f.block.path, 'blocked', f.block.at, f.block.reason))
    }
    if (hit.length) { r.status = 'bad'; r.text = `Joignable depuis Internet : ${names(s, hit.map((h) => h.v.id))}. Toutes les données sont à portée du pirate.` + detNote(r, hit.map((h) => h.v.id), hit.map((h) => h.path)); r.fix = 'Place la base et l’annuaire dans une zone interne (VLAN 20) derrière un pare-feu strict : jamais en DMZ ni sur Internet.' }
    else r.text = "La base et l'annuaire ne sont pas joignables depuis Internet."
    add(r, hit.length * 20)
  }

  // 5. hameçonnage (par la messagerie s'il y en a une, sinon directement)
  const people = s.devices.filter((d) => d.type === 'pc' || d.type === 'laptop')
  if (people.length) {
    const r = R('phish'); let pen = 0, extra = ''; const owned = [], soft = [], delivery = new Map()
    const mails = hostTargets('mail')
    if (mails.length) {
      for (const m of mails) {
        const f1 = findPath(s, attacker.id, m.id, { srcZone: 'internet' })
        if (!f1.ok) { if (f1.block) r.steps.push(step('mail', f1.block.path, 'blocked', f1.block.at, f1.block.reason)); continue }
        if (has(m, 'antispam')) { r.steps.push(step('mail', f1.path, 'blocked', m.id, "Le filtre antispam écarte le courriel piégé")); r.filtered = true; continue }
        for (const p of people) { const f2 = findPath(s, p.id, m.id, { srcZone: zoneOf(p) }); /* le poste relève son courrier : c'est lui qui se connecte */ if (f2.ok && !delivery.has(p.id)) delivery.set(p.id, { p, path: [...f1.path, ...[...f2.path].reverse().slice(1)] }) }
      }
    } else {
      for (const p of people) { const m = findPath(s, p.id, attacker.id, { srcZone: zoneOf(p) }); if (m.ok) delivery.set(p.id, { p, path: [...m.path].reverse() }) }
    }
    for (const { p, path } of delivery.values()) {
      if (!has(p, 'antivirus')) { r.steps.push(step('mail', path, 'hit')); owned.push({ p, path }); flag(p.id, 'bad'); compromised.set(p.id, path) }
      else if (!p.updated) { r.steps.push(step('mail', path, 'blocked', p.id, 'L’antivirus détecte mais le système non corrigé est vulnérable')); soft.push(p); flag(p.id, 'warn') }
      else r.steps.push(step('mail', path, 'blocked', p.id, "L'antivirus bloque la pièce jointe"))
    }
    for (const { p } of owned) { const { real } = rebound(r, p.id); pen += 8 + real.length * 4; extra += real.length ? ` Depuis « ${p.name} », le pirate atteint : ${names(s, real.map((h) => h.id))}.` : '' }
    if (owned.length) { r.status = 'bad'; r.text = `Poste(s) infecté(s) : ${names(s, owned.map((o) => o.p.id))} (pas d'antivirus).${extra}` + detNote(r, owned.map((o) => o.p.id), owned.map((o) => o.path)); r.fix = "Installe un antivirus sur chaque poste, filtre le courrier (antispam), sépare les postes des serveurs avec des zones VLAN et active le pare-feu local." }
    else if (soft.length) { r.status = 'warn'; pen = 5; r.text = `Antivirus présent, mais « ${names(s, soft.map((d) => d.id))} » n'est pas à jour : l'infection reste possible.`; r.fix = 'Mets le système à jour.' }
    else if (r.filtered && !delivery.size) r.text = "L'antispam arrête le courriel piégé avant qu'il n'atteigne un poste."
    else if (r.steps.length) r.text = 'Les pièces jointes piégées sont bloquées par les antivirus.'
    else r.text = 'Aucun poste ne peut recevoir de courrier : ils ne sont pas reliés à Internet ou à la messagerie.'
    if (r.steps.length) add(r, pen)
  }

  // 6. Wi-Fi
  if (hostTargets('wifi').length) {
    const r = R('wifi'); let pen = 0, extra = ''; const owned = []
    for (const w of hostTargets('wifi')) {
      const path = [attacker.id, w.id]
      if (!has(w, 'wpa3')) { r.steps.push(step('radio', path, 'hit')); owned.push(w); flag(w.id, 'bad'); compromised.set(w.id, path) }
      else r.steps.push(step('radio', path, 'blocked', w.id, 'WPA3 : clé introuvable par force brute'))
    }
    for (const w of owned) { const { real } = rebound(r, w.id, { srcZone: w.vlan }); pen += 8 + real.length * 4; extra += real.length ? ` Depuis le Wi-Fi « ${w.name} » (${zoneName(w.vlan)}), il atteint : ${names(s, real.map((h) => h.id))}.` : ` Mais la zone « ${zoneName(w.vlan)} » le cantonne.` }
    if (owned.length) { r.status = 'bad'; r.text = `Le pirate rejoint « ${names(s, owned.map((d) => d.id))} ».${extra}` + detNote(r, owned.map((d) => d.id)); r.fix = 'Active WPA3 et peins le Wi-Fi des visiteurs en zone Invités (VLAN 40), isolée du reste.' }
    else r.text = 'Le Wi-Fi chiffré résiste.'
    add(r, pen)
  }

  // 7. objets connectés
  if (hostTargets('iot').length) {
    const r = R('iot'); let pen = 0, extra = ''; const owned = [], latent = []
    for (const o of hostTargets('iot')) {
      const f = findPath(s, attacker.id, o.id, { srcZone: 'internet' })
      if (f.ok && !has(o, 'pwd')) { r.steps.push(step('attack', f.path, 'hit')); owned.push({ o, path: f.path }); flag(o.id, 'bad'); compromised.set(o.id, f.path) }
      else if (f.ok) r.steps.push(step('attack', f.path, 'blocked', o.id, 'Mot de passe robuste : la tentative échoue'))
      else { if (f.block) r.steps.push(step('attack', f.block.path, 'blocked', f.block.at, f.block.reason)); if (!has(o, 'pwd')) { latent.push(o); flag(o.id, 'warn') } }
    }
    for (const { o } of owned) { const { real } = rebound(r, o.id); pen += 8 + real.length * 4; extra += real.length ? ` Il rebondit vers : ${names(s, real.map((h) => h.id))}.` : ' Le rebond est bloqué.' }
    if (owned.length) { r.status = 'bad'; r.text = `Objet(s) pris : ${names(s, owned.map((x) => x.o.id))} (mot de passe par défaut).${extra}` + detNote(r, owned.map((x) => x.o.id), owned.map((x) => x.path)); r.fix = 'Change les mots de passe par défaut et peins les objets en zone dédiée (VLAN 50).' }
    else if (latent.length) { r.status = 'warn'; pen = 4; r.text = `« ${names(s, latent.map((d) => d.id))} » garde son mot de passe par défaut : pas exposé ici, mais prêt à servir de rebond.`; r.fix = 'Installe le module « Mots de passe robustes ».' }
    else r.text = 'Les objets connectés ne cèdent pas.'
    add(r, pen)
  }

  // 8. VPN
  if (hostTargets('vpn').length) {
    const r = R('vpn'); let pen = 0, extra = ''; const owned = []
    for (const v of hostTargets('vpn')) {
      const f = findPath(s, attacker.id, v.id, { srcZone: 'internet' })
      if (!f.ok) { if (f.block) r.steps.push(step('attack', f.block.path, 'blocked', f.block.at, f.block.reason)); continue }
      if (!has(v, 'mfa')) { r.steps.push(step('attack', f.path, 'hit')); owned.push(v); flag(v.id, 'bad') }
      else r.steps.push(step('attack', f.path, 'blocked', v.id, 'Double authentification : le mot de passe seul ne suffit pas'))
    }
    for (const v of owned) { const { real } = rebound(r, v.id, { srcZone: 'vpn', vpn: true }); pen += 10 + real.length * 4; extra += real.length ? ` Dans le tunnel, il atteint : ${names(s, real.map((h) => h.id))}.` : '' }
    if (owned.length) { r.status = 'bad'; r.text = `Le VPN s'ouvre avec un mot de passe volé.${extra}` + detNote(r, []); r.fix = 'Ajoute la double authentification au VPN.' }
    else r.text = r.steps.length ? 'Le VPN exige un second facteur : le mot de passe volé est inutile.' : 'La passerelle VPN n’est pas joignable depuis Internet.'
    add(r, pen)
  }

  // 9. annuaire : depuis une machine compromise, le pirate vise l'annuaire (et donc tout le domaine)
  if (hostTargets('ad').length && footholds.length) {
    const r = R('ad'); let pen = 0; const taken = []
    for (const ad of hostTargets('ad')) {
      if (compromised.has(ad.id)) continue // déjà tombé par accès direct
      const via = footholds.map((f) => ({ f, p: findPath(s, f.id, ad.id, f.opt) })).find((x) => x.p.ok)
      if (!via) continue
      if (has(ad, 'hostfw')) { r.steps.push(step('lateral', via.p.path, 'blocked', ad.id, "Le pare-feu local de l'annuaire bloque la connexion")); continue }
      if (has(ad, 'mfa')) { r.steps.push(step('lateral', via.p.path, 'blocked', ad.id, "Double authentification : les identifiants volés ne suffisent pas")); continue }
      r.steps.push(step('lateral', via.p.path, 'hit')); taken.push(ad); flag(ad.id, 'bad'); compromised.set(ad.id, via.p.path); footholds.push({ id: ad.id, opt: {} })
    }
    const domain = taken.length ? s.devices.filter((d) => ['pc', 'laptop', 'server', 'mail', 'db'].includes(d.type) && !has(d, 'mfa') && !compromised.has(d.id)) : []
    domain.forEach((d) => { flag(d.id, 'bad'); compromised.set(d.id, []) })
    if (taken.length) {
      pen = 25; r.status = 'bad'; r.text = `L'annuaire « ${names(s, taken.map((d) => d.id))} » est compromis : le pirate crée des comptes et se connecte partout${domain.length ? ` (tombent aussi : ${names(s, domain.map((d) => d.id))})` : ''}.` + detNote(r, taken.map((d) => d.id))
      r.fix = "Ajoute la double authentification et le pare-feu local sur l'annuaire, et isole-le dans sa propre zone."
    } else if (r.steps.length) r.text = "L'annuaire est protégé : le rebond échoue."
    else r.text = "L'annuaire est hors de portée des machines compromises."
    add(r, pen)
  }

  // 10. rançongiciel : que perd-on une fois une machine compromise ?
  const infected = [...compromised.keys()].filter((id) => byId(s, id) && isHost(byId(s, id)) && byId(s, id).type !== 'backup')
  if (infected.length || footholds.length) {
    const r = R('ransom'); const backups = hostTargets('backup')
    const reached = backups.map((b) => ({ b, hit: footholds.map((f) => ({ f, p: findPath(s, f.id, b.id, f.opt) })).find((x) => x.p.ok && !has(b, 'hostfw')) })).filter((x) => x.hit)
    if (!backups.length) { r.status = 'warn'; r.text = "Aucune sauvegarde : une machine infectée ou en panne ferait perdre les données pour de bon."; r.fix = 'Ajoute un équipement « Sauvegarde » dans une zone interne, avec copie immuable.'; add(r, 8) }
    else {
      let pen = 0, bad = 0, ok = 0
      for (const { b, hit } of reached) {
        if (has(b, 'immutable')) { ok++; r.steps.push(step('lateral', hit.p.path, 'blocked', b.id, 'Copie immuable : impossible à chiffrer')) }
        else { bad++; pen += 15; flag(b.id, 'bad'); r.steps.push(step('lateral', hit.p.path, 'hit')) }
      }
      if (bad) { r.status = 'bad'; r.text = `Les sauvegardes « ${names(s, reached.filter((x) => !has(x.b, 'immutable')).map((x) => x.b.id))} » sont chiffrées avec le reste : plus aucun moyen de restaurer.`; r.fix = "Isole les sauvegardes dans leur propre zone et active la copie immuable." }
      else if (ok) r.text = "Les sauvegardes sont atteintes mais immuables : on restaure sans payer de rançon."
      else r.text = 'Les sauvegardes sont hors de portée des machines compromises.'
      add(r, pen)
    }
  }

  if (!out.results.length) out.msg = "Rien à tester : ajoute des serveurs, des postes ou des bases de données, et relie-les."
  out.score = Math.max(0, Math.round(out.score))
  return out
}
