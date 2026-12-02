// La grande forêt : GET liste tous les arbres ; POST plante un arbre sur une case libre.
// Limites : 1 arbre toutes les 5 minutes par visiteur (empreinte du jour), 300 arbres par heure au total, 20 000 arbres au maximum.
import { HttpError, getIp, json, readJson, route, sameOrigin } from '../_lib/http.js'
import { dayHash } from '../_lib/visitor.js'

const W = 120, H = 80
const KINDS = 8, MAX_TREES = 20_000, PER_VISITOR_MS = 5 * 60_000, PER_HOUR = 300

export const onRequest = (ctx) => route(ctx, { GET, POST })

async function GET({ env }) {
  const { results } = await env.DB.prepare('SELECT x, y, k, at FROM forest_trees ORDER BY at LIMIT ?').bind(MAX_TREES).all()
  return json({ w: W, h: H, now: Date.now(), trees: results.map((r) => [r.x, r.y, r.k, r.at]) }, 200, { 'Cache-Control': 'public, max-age=10' })
}

async function POST({ request, env }) {
  if (!sameOrigin(request)) throw new HttpError(403, 'Origine refusée')
  const b = await readJson(request, 200)
  const x = b.x, y = b.y
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= W || y >= H) throw new HttpError(400, 'Case invalide')
  const now = Date.now()
  const day = new Date(now).toISOString().slice(0, 10)
  const h = await dayHash(env, day, 'forest:' + getIp(request))

  const mine = await env.DB.prepare('SELECT at FROM forest_rate WHERE day = ? AND h = ?').bind(day, h).first()
  if (mine && now - mine.at < PER_VISITOR_MS) throw new HttpError(429, `Patience : tu pourras replanter dans ${Math.ceil((PER_VISITOR_MS - (now - mine.at)) / 60000)} min.`)
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM forest_trees WHERE at > ?').bind(now - 3600_000).first()
  const total = await env.DB.prepare('SELECT COUNT(*) AS n FROM forest_trees').first()
  if (recent.n >= PER_HOUR) throw new HttpError(429, 'La forêt se repose un peu : réessaie plus tard.')
  if (total.n >= MAX_TREES) throw new HttpError(409, 'La forêt est pleine !')

  const k = b.k === undefined ? crypto.getRandomValues(new Uint8Array(1))[0] % KINDS : b.k // essence choisie par le visiteur
  if (!Number.isInteger(k) || k < 0 || k >= KINDS) throw new HttpError(400, 'Essence invalide')
  const ins = await env.DB.prepare('INSERT OR IGNORE INTO forest_trees (x, y, k, at) VALUES (?, ?, ?, ?)').bind(x, y, k, now).run()
  if (!ins.meta?.changes) throw new HttpError(409, 'Un arbre pousse déjà ici.')
  await env.DB.prepare('INSERT INTO forest_rate (day, h, at) VALUES (?, ?, ?) ON CONFLICT(day, h) DO UPDATE SET at = excluded.at').bind(day, h, now).run()
  return json({ ok: true, tree: [x, y, k, now], now, total: total.n + 1 }, 201)
}
