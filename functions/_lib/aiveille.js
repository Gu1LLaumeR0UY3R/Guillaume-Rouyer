// Veille automatique par IA : lit quelques flux d'actualité, fait rédiger une synthèse en français par l'IA du site (Cloudflare Workers AI)
// et l'enregistre en BROUILLON. Rien n'est publié sans validation, sauf si la variable VEILLE_IA_PUBLICATION_AUTO vaut « 1 ».
// L'IA ne reçoit que des extraits réels : les sources sont ajoutées par le code (jamais inventées) et une mention de transparence est ajoutée.
import { parseArticle } from './veille.js'

const FEEDS = [
  { name: 'CERT-FR', url: 'https://www.cert.ssi.gouv.fr/feed/' },
  { name: 'The Hacker News', url: 'https://feeds.feedburner.com/TheHackersNews' },
  { name: 'BleepingComputer', url: 'https://www.bleepingcomputer.com/feed/' },
]
const MODEL = '@cf/meta/llama-3.1-8b-instruct'
const WEEK = 7 * 86400000
const NOTE = '*Synthèse préparée avec l’aide d’une IA à partir des sources ci-dessous, puis relue avant publication.*'

const decode = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i')); return m ? decode(m[1]) : '' }

export function parseFeed(xml, source) {
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].slice(0, 12).map((m) => ({
    source, title: tag(m[0], 'title').slice(0, 200), link: tag(m[0], 'link'), text: tag(m[0], 'description').slice(0, 600),
  })).filter((i) => i.title && /^https:\/\//.test(i.link))
}

async function fetchItems() {
  const all = await Promise.all(FEEDS.map(async (f) => {
    try {
      const r = await fetch(f.url, { headers: { 'User-Agent': 'portfolio-veille/1.0' }, signal: AbortSignal.timeout(6000) })
      return r.ok ? parseFeed(await r.text(), f.name) : []
    } catch { return [] }
  }))
  return all.flat()
}

const getKey = async (db, key) => (await db.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first())?.value
const setKey = (db, key, value) => db.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at').bind(key, value, Date.now()).run()

const slugify = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).replace(/-+$/, '')

export function parseAnswer(text) {
  const clean = String(text ?? '').replace(/\r/g, '').trim()
  const title = clean.match(/^\s*TITRE\s*:\s*(.+)$/im)?.[1]?.trim().replace(/^["«»*#\s]+|["«»*\s]+$/g, '')
  const excerpt = clean.match(/^\s*RESUME\s*:\s*(.+)$/im)?.[1]?.trim()
  // Corps : après la ligne « --- » ; à défaut, tout ce qui suit la ligne RESUME
  let body = clean.split(/^\s*-{3,}\s*$/m).slice(1).join('\n').trim()
  if (!body) body = clean.replace(/^[\s\S]*?^\s*RESUME\s*:.*$/im, '').trim()
  if (!title || !excerpt || body.length < 300) throw new Error('Réponse de l’IA incomplète (' + clean.length + ' caractères reçus)')
  return { title: title.slice(0, 140), excerpt: excerpt.slice(0, 280), body: body.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1') } // l'IA n'a pas le droit d'écrire des liens ni des images : les sources viennent du code
}

export async function generateDraft(env) {
  if (!env.AI) throw Object.assign(new Error('L’IA n’est pas configurée (liaison « AI » absente).'), { status: 503 })
  const db = env.DB
  let seen = []
  try { seen = JSON.parse((await getKey(db, 'ai.veille.seen')) ?? '[]') } catch { /* liste illisible : on repart de zéro */ }
  const items = (await fetchItems()).filter((i) => !seen.includes(i.link)).slice(0, 14)
  if (items.length < 3) throw Object.assign(new Error('Pas assez de nouveautés dans les flux pour le moment.'), { status: 422 })
  const picked = items.slice(0, 8)

  const prompt = `Voici des extraits d'actualités récentes (cybersécurité et technologie). Rédige un court article de veille en FRANÇAIS, à la première personne, ton clair et sobre, pour le portfolio d'un développeur full stack et cybersécurité.
Règles strictes : utilise UNIQUEMENT les informations des extraits ; n'invente aucun chiffre, nom, date ni détail ; si un point est incertain, dis-le. Choisis 3 à 4 sujets, explique pourquoi ils comptent pour un développeur, termine par ce que j'en retiens. N'écris pas de liens (ils seront ajoutés).
Format EXACT :
TITRE: <titre court>
RESUME: <une phrase de 250 caractères maximum>
---
<corps en Markdown, 300 à 450 mots, sous-titres ## autorisés>

Extraits :
${picked.map((i, n) => `${n + 1}. [${i.source}] ${i.title} : ${i.text}`).join('\n')}`

  const out = await env.AI.run(MODEL, { messages: [{ role: 'system', content: 'Tu écris en français correct, sans inventer de faits.' }, { role: 'user', content: prompt }], max_tokens: 1500, temperature: 0.4 })
  const a = parseAnswer(out?.response)
  const sources = picked.map((i) => `- [${i.title.replace(/[\[\]]/g, '')}](${i.link}) (${i.source})`).join('\n')
  const body = `${a.body}\n\n## Sources\n\n${sources}\n\n${NOTE}`
  const parsed = parseArticle({ title: a.title, excerpt: a.excerpt, body, topics: [] })

  const date = new Date().toISOString().slice(0, 10)
  let slug = `veille-${date}-${slugify(a.title)}`.replace(/-+$/, '')
  if (await db.prepare('SELECT 1 FROM veille_articles WHERE slug = ?').bind(slug).first()) slug += '-' + Math.random().toString(36).slice(2, 6)
  const publish = env.VEILLE_IA_PUBLICATION_AUTO === '1'
  const now = Date.now()
  const { results: tp } = await db.prepare("SELECT slug FROM veille_topics WHERE slug IN ('cybersecurite','securite','ia') ORDER BY position LIMIT 1").all()
  await db.batch([
    db.prepare(`INSERT INTO veille_articles (slug, title, excerpt, body, status, reading_minutes, published_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(slug, parsed.title, parsed.excerpt, parsed.body, publish ? 'published' : 'draft', parsed.reading_minutes, publish ? now : null, now, now),
    ...tp.map((t) => db.prepare('INSERT INTO veille_article_topics (article_slug, topic_slug) VALUES (?, ?)').bind(slug, t.slug)),
  ])
  await setKey(db, 'ai.veille.seen', JSON.stringify([...picked.map((i) => i.link), ...seen].slice(0, 200)))
  await setKey(db, 'ai.veille.last', String(now))
  return { slug, title: parsed.title, published: publish }
}

// Une fois par semaine au plus, déclenché par une visite de la page Veille (pas de tâche planifiée nécessaire). Silencieux en cas d'échec.
export async function weeklyDraft(env) {
  try {
    if (!env.AI || env.VEILLE_IA_AUTO === '0') return
    const last = Number(await getKey(env.DB, 'ai.veille.last')) || 0
    if (Date.now() - last < WEEK) return
    await setKey(env.DB, 'ai.veille.last', String(Date.now())) // réservé tout de suite : pas de double génération en cas de visites simultanées
    await generateDraft(env)
  } catch (e) { console.error('veille_ia', e.message) }
}
