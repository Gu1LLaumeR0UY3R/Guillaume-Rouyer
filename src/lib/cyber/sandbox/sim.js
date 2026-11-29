// Simulation du bac à sable : cherche les chemins que peuvent prendre des paquets (VLAN, pare-feu, VPN)
// puis joue des scénarios d'attaque. Aucun accès au DOM : testable seul.
import { TYPES, VLANS, byId, linksOf } from './model.js'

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
  if (src === 'internet') return z === 30 && dst.type === 'server' // seul le serveur web de la DMZ est publié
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
      if (path.includes(n.id)) continue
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
  const hits = [], blocks = []
  for (const t of s.devices.filter((d) => isHost(d) && d.id !== from)) {
    const r = findPath(s, from, t.id, opt)
    if (!r.ok) { if (r.block && r.block.kind !== 'vpn') blocks.push({ id: t.id, path: r.block.path, at: r.block.at, reason: r.block.reason }); continue }
    if (has(t, 'hostfw')) blocks.push({ id: t.id, path: r.path, at: t.id, reason: `Le pare-feu local de « ${t.name} » bloque la connexion` })
    else hits.push({ id: t.id, path: r.path })
  }
  return { hits, blocks }
}

const step = (kind, path, outcome, at, label) => ({ kind, path, outcome, at: at ?? path[path.length - 1], label })
const names = (s, ids) => ids.map((i) => byId(s, i)?.name).filter(Boolean).join(', ')

export const SCENARIOS = [
  { id: 'visiteur', title: 'Visiteur légitime', icon: 'globe', goal: 'Le site doit rester accessible au public.' },
  { id: 'web', title: 'Injection web', icon: 'bug', goal: "Un pirate envoie des requêtes piégées au serveur web." },
  { id: 'db', title: 'Accès direct à la base', icon: 'database', goal: "Un pirate cherche à joindre la base de données depuis Internet." },
  { id: 'phish', title: 'Hameçonnage', icon: 'pc', goal: "Un employé ouvre une pièce jointe piégée." },
  { id: 'wifi', title: 'Intrusion Wi-Fi', icon: 'wifi', goal: "Un pirate à proximité tente de rejoindre le Wi-Fi." },
  { id: 'iot', title: 'Objet connecté', icon: 'camera', goal: "Un pirate teste les mots de passe par défaut des objets." },
  { id: 'vpn', title: 'Mot de passe VPN volé', icon: 'vpn', goal: "Un pirate se connecte au VPN avec un mot de passe volé." },
  { id: 'ransom', title: 'Rançongiciel', icon: 'archive', goal: "Une machine infectée chiffre ce qu'elle atteint, sauvegardes comprises." },
]

export function runTests(s) {
  const out = { ready: false, msg: '', results: [], score: 100, flags: {} }
  const attacker = s.devices.find((d) => d.type === 'attacker'), internet = s.devices.find((d) => d.type === 'internet')
  if (!attacker) { out.msg = "Ajoute un « Pirate » relié à Internet : sans attaquant, il n'y a rien à tester."; return out }
  out.ready = true
  const flag = (id, sev) => { if (out.flags[id] !== 'bad') out.flags[id] = sev }
  const compromised = new Map() // id → chemin depuis la source
  const footholds = [] // { id, opt }
  const add = (r, pen) => { r.pen = pen; out.results.push(r); out.score -= pen }
  const R = (id) => ({ ...SCENARIOS.find((x) => x.id === id), status: 'ok', text: '', fix: '', steps: [] })
  const detected = (ids, paths = []) => ids.some((i) => has(byId(s, i), 'logs')) || paths.flat().some((i) => { const d = byId(s, i); return d && ['firewall', 'router'].includes(d.type) && has(d, 'ids') })
  const hostTargets = (type) => s.devices.filter((d) => d.type === type)

  // rebond depuis une machine compromise : ajoute des étapes et renvoie les machines atteintes
  const rebound = (r, fromId, opt = {}, maxSteps = 3) => {
    const pv = pivot(s, fromId, opt), real = pv.hits.filter((h) => byId(s, h.id).type !== 'backup')
    pv.hits.forEach((h) => { if (!compromised.has(h.id)) compromised.set(h.id, h.path) ; flag(h.id, 'bad') })
    footholds.push({ id: fromId, opt })
    pv.hits.slice(0, maxSteps).forEach((h) => r.steps.push(step('lateral', h.path, 'hit')))
    pv.blocks.slice(0, 2).forEach((b) => r.steps.push(step('lateral', b.path.slice(0, b.path.indexOf(b.at) + 1), 'blocked', b.at, b.reason)))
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
    if (bad) { r.status = 'warn'; r.text = `Le site n'est pas joignable par les visiteurs${r.why ? ' : ' + r.why : ' : aucun chemin jusqu’au serveur web'}.`; r.fix = "Place le serveur web dans la DMZ (VLAN 30), derrière le pare-feu, et relie-le à Internet." }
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
      else { r.steps.push(step('attack', f.path, 'hit')); hit.push(sv); flag(sv.id, 'bad'); compromised.set(sv.id, f.path) }
    }
    let extra = ''
    for (const sv of hit) { const { real, pv } = rebound(r, sv.id); pen += 12 + real.length * 5; extra += real.length ? ` Rebond depuis « ${sv.name} » vers : ${names(s, real.map((h) => h.id))}.` : pv.blocks.length ? ` Le rebond depuis « ${sv.name} » est bloqué.` : '' }
    if (hit.length) {
      r.status = 'bad'; r.text = `Serveur compromis : ${names(s, hit.map((h) => h.id))} (aucun WAF).${extra}`
      r.fix = 'Installe un WAF sur le serveur, garde-le à jour, et isole-le en DMZ pour limiter le rebond.'
      r.text += detected(hit.map((h) => h.id)) ? ' Attaque détectée grâce aux journaux.' : ' Attaque silencieuse : aucune supervision.'
    } else if (warn.length) { r.status = 'warn'; pen = 5; r.text = `Le WAF protège, mais « ${warn.join(', ')} » n'est pas à jour : une faille connue peut le contourner.`; r.fix = 'Applique les correctifs du système.' }
    else if (blocked.length === hostTargets('server').length) { r.text = 'Les requêtes piégées sont arrêtées avant de nuire.' }
    add(r, pen)
  }

  // 3. accès direct à la base
  if (hostTargets('db').length) {
    const r = R('db'); let n = 0
    for (const db of hostTargets('db')) {
      const f = findPath(s, attacker.id, db.id, { srcZone: 'internet' })
      if (f.ok) { n++; r.steps.push(step('attack', f.path, 'hit')); flag(db.id, 'bad'); compromised.set(db.id, f.path) }
      else if (f.block) r.steps.push(step('attack', f.block.path, 'blocked', f.block.at, f.block.reason))
    }
    if (n) { r.status = 'bad'; r.text = 'La base de données est joignable depuis Internet : toutes les données sont à portée du pirate.'; r.fix = 'Place la base dans un VLAN interne (20) derrière un pare-feu strict : jamais en DMZ ni sur Internet.' }
    else r.text = "La base n'est pas joignable depuis Internet."
    add(r, n * 20)
  }

  // 4. hameçonnage
  const people = s.devices.filter((d) => d.type === 'pc' || d.type === 'laptop')
  if (people.length) {
    const r = R('phish'); let pen = 0, owned = [], soft = [], extra = ''
    for (const p of people) {
      const m = findPath(s, p.id, attacker.id, { srcZone: zoneOf(p) })
      if (!m.ok) continue // pas de courrier sans accès Internet
      const path = [...m.path].reverse()
      if (!has(p, 'antivirus')) { r.steps.push(step('mail', path, 'hit')); owned.push(p); flag(p.id, 'bad'); compromised.set(p.id, m.path) }
      else if (!p.updated) { r.steps.push(step('mail', path, 'blocked', p.id, 'L’antivirus détecte mais le système non corrigé est vulnérable')); soft.push(p); flag(p.id, 'warn') }
      else r.steps.push(step('mail', path, 'blocked', p.id, "L'antivirus bloque la pièce jointe"))
    }
    for (const p of owned) { const { real } = rebound(r, p.id); pen += 8 + real.length * 4; extra += real.length ? ` Depuis « ${p.name} », le pirate atteint : ${names(s, real.map((h) => h.id))}.` : '' }
    if (owned.length) { r.status = 'bad'; r.text = `Poste(s) infecté(s) : ${names(s, owned.map((d) => d.id))} (pas d'antivirus).${extra}`; r.fix = "Installe un antivirus sur chaque poste, sépare les postes des serveurs avec des VLAN et active le pare-feu local." }
    else if (soft.length) { r.status = 'warn'; pen = 5; r.text = `Antivirus présent, mais « ${names(s, soft.map((d) => d.id))} » n'est pas à jour : l'infection reste possible.`; r.fix = 'Mets le système à jour.' }
    else if (r.steps.length) r.text = 'Les pièces jointes piégées sont bloquées par les antivirus.'
    else r.text = 'Aucun poste ne peut recevoir de courrier : ils ne sont pas reliés à Internet.'
    if (r.steps.length || owned.length) add(r, pen)
  }

  // 5. Wi-Fi
  if (hostTargets('wifi').length) {
    const r = R('wifi'); let pen = 0, owned = [], extra = ''
    for (const w of hostTargets('wifi')) {
      const path = [attacker.id, w.id]
      if (!has(w, 'wpa3')) { r.steps.push(step('radio', path, 'hit')); owned.push(w); flag(w.id, 'bad'); compromised.set(w.id, path) }
      else r.steps.push(step('radio', path, 'blocked', w.id, 'WPA3 : clé introuvable par force brute'))
    }
    for (const w of owned) { const { real } = rebound(r, w.id, { srcZone: w.vlan }); pen += 8 + real.length * 4; extra += real.length ? ` Depuis le Wi-Fi « ${w.name} » (${zoneName(w.vlan)}), il atteint : ${names(s, real.map((h) => h.id))}.` : ` Mais le VLAN « ${zoneName(w.vlan)} » le cantonne.` }
    if (owned.length) { r.status = 'bad'; r.text = `Le pirate rejoint « ${names(s, owned.map((d) => d.id))} ».${extra}`; r.fix = 'Active WPA3 et place le Wi-Fi des visiteurs dans un VLAN Invités (40) isolé.' }
    else r.text = 'Le Wi-Fi chiffré résiste.'
    add(r, pen)
  }

  // 6. objets connectés
  if (hostTargets('iot').length) {
    const r = R('iot'); let pen = 0, owned = [], latent = [], extra = ''
    for (const o of hostTargets('iot')) {
      const f = findPath(s, attacker.id, o.id, { srcZone: 'internet' })
      if (f.ok && !has(o, 'pwd')) { r.steps.push(step('attack', f.path, 'hit')); owned.push(o); flag(o.id, 'bad'); compromised.set(o.id, f.path) }
      else if (f.ok) r.steps.push(step('attack', f.path, 'blocked', o.id, 'Mot de passe robuste : la tentative échoue'))
      else { if (f.block) r.steps.push(step('attack', f.block.path, 'blocked', f.block.at, f.block.reason)); if (!has(o, 'pwd')) { latent.push(o); flag(o.id, 'warn') } }
    }
    for (const o of owned) { const { real } = rebound(r, o.id); pen += 8 + real.length * 4; extra += real.length ? ` Il rebondit vers : ${names(s, real.map((h) => h.id))}.` : ' Le rebond est bloqué.' }
    if (owned.length) { r.status = 'bad'; r.text = `Objet(s) pris : ${names(s, owned.map((d) => d.id))} (mot de passe par défaut).${extra}`; r.fix = 'Change les mots de passe par défaut et isole les objets dans un VLAN dédié (50).' }
    else if (latent.length) { r.status = 'warn'; pen = 4; r.text = `« ${names(s, latent.map((d) => d.id))} » garde son mot de passe par défaut : pas exposé ici, mais prêt à servir de rebond.`; r.fix = 'Installe le module « Mots de passe robustes ».' }
    else r.text = 'Les objets connectés ne cèdent pas.'
    add(r, pen)
  }

  // 7. VPN
  if (hostTargets('vpn').length) {
    const r = R('vpn'); let pen = 0, owned = [], extra = ''
    for (const v of hostTargets('vpn')) {
      const f = findPath(s, attacker.id, v.id, { srcZone: 'internet' })
      if (!f.ok) { if (f.block) r.steps.push(step('attack', f.block.path, 'blocked', f.block.at, f.block.reason)); continue }
      if (!has(v, 'mfa')) { r.steps.push(step('attack', f.path, 'hit')); owned.push(v); flag(v.id, 'bad') }
      else r.steps.push(step('attack', f.path, 'blocked', v.id, 'Double authentification : le mot de passe seul ne suffit pas'))
    }
    for (const v of owned) { const { real } = rebound(r, v.id, { srcZone: 'vpn', vpn: true }); pen += 10 + real.length * 4; extra += real.length ? ` Dans le tunnel, il atteint : ${names(s, real.map((h) => h.id))}.` : '' }
    if (owned.length) { r.status = 'bad'; r.text = `Le VPN s'ouvre avec un mot de passe volé.${extra}`; r.fix = 'Ajoute la double authentification au VPN.' }
    else r.text = r.steps.length ? 'Le VPN exige un second facteur : le mot de passe volé est inutile.' : 'La passerelle VPN n’est pas joignable depuis Internet.'
    add(r, pen)
  }

  // 8. rançongiciel : que perd-on une fois une machine compromise ?
  const infected = [...compromised.keys()].filter((id) => byId(s, id) && isHost(byId(s, id)) && byId(s, id).type !== 'backup')
  if (infected.length || footholds.length) {
    const r = R('ransom'); const backups = hostTargets('backup')
    const reached = backups.map((b) => ({ b, hit: footholds.map((f) => ({ f, p: findPath(s, f.id, b.id, f.opt) })).find((x) => x.p.ok && !has(b, 'hostfw')) })).filter((x) => x.hit)
    if (!backups.length) { r.status = 'warn'; r.text = "Aucune sauvegarde : une machine infectée ou en panne ferait perdre les données pour de bon."; r.fix = 'Ajoute un équipement « Sauvegarde » dans un VLAN interne, avec copie immuable.'; add(r, 8) }
    else {
      let pen = 0, bad = 0, ok = 0
      for (const { b, hit } of reached) {
        if (has(b, 'immutable')) { ok++; r.steps.push(step('lateral', hit.p.path, 'blocked', b.id, 'Copie immuable : impossible à chiffrer')) }
        else { bad++; pen += 15; flag(b.id, 'bad'); r.steps.push(step('lateral', hit.p.path, 'hit')) }
      }
      if (bad) { r.status = 'bad'; r.text = `Les sauvegardes « ${names(s, reached.filter((x) => !has(x.b, 'immutable')).map((x) => x.b.id))} » sont chiffrées avec le reste : plus aucun moyen de restaurer.`; r.fix = "Isole les sauvegardes dans leur propre VLAN et active la copie immuable." }
      else if (ok) r.text = "Les sauvegardes sont atteintes mais immuables : on restaure sans payer de rançon."
      else r.text = 'Les sauvegardes sont hors de portée des machines compromises.'
      add(r, pen)
    }
  }

  if (!out.results.length) out.msg = "Rien à tester : ajoute des serveurs, des postes ou des bases de données, et relie-les."
  out.score = Math.max(0, Math.round(out.score))
  // détection : un message de fin sur les failles silencieuses reste porté par chaque scénario
  void detected
  return out
}
