// Veille automatique par IA : lit quelques flux d'actualité, fait rédiger une synthèse en français par l'IA du site (Cloudflare Workers AI)
// et l'enregistre en BROUILLON. Rien n'est publié sans validation, sauf si la variable VEILLE_IA_PUBLICATION_AUTO vaut « 1 ».
// L'IA ne reçoit que des extraits réels : les sources sont ajoutées par le code (jamais inventées) et une mention de transparence est ajoutée.
import { parseArticle } from './veille.js'

// Thèmes de la veille automatique. Modifiables depuis l'admin (réglage « ai.veille.themes ») ; ceux-ci servent de départ.
// `feeds` : flux RSS publics. Un flux qui ne répond pas est simplement ignoré.
export const DEFAULT_THEMES = [
  { name: 'Cybersécurité', color: '#e5484d', enabled: true, angle: 'pourquoi cela compte pour un développeur (failles, bonnes pratiques, réflexes à prendre)', feeds: ['https://www.cert.ssi.gouv.fr/feed/', 'https://feeds.feedburner.com/TheHackersNews', 'https://www.bleepingcomputer.com/feed/'] },
  { name: 'Espace', color: '#7c5cff', enabled: true, angle: 'ce qui est fascinant ou nouveau (missions, découvertes, lancements)', feeds: ['https://www.nasa.gov/rss/dyn/breaking_news.rss', 'https://www.esa.int/rssfeed/Our_Activities/Space_Science', 'https://www.space.com/feeds/all'] },
  { name: 'Océan', color: '#1d9bd1', enabled: true, angle: 'ce qui est fascinant ou préoccupant (vie marine, climat, exploration)', feeds: ['https://www.sciencedaily.com/rss/earth_climate/oceanography.xml', 'https://news.mongabay.com/feed/'] },
  { name: 'Sciences et nature', color: '#2fa36b', enabled: true, angle: 'ce qui est surprenant ou utile à comprendre', feeds: ['https://www.sciencedaily.com/rss/top/science.xml', 'https://www.futura-sciences.com/rss/actualites.xml'] },
  { name: 'IA et technologie', color: '#e8a317', enabled: true, angle: 'ce que cela change pour un développeur', feeds: ['https://www.technologyreview.com/feed/', 'https://feeds.arstechnica.com/arstechnica/index'] },
]
const MAX_THEMES = 12, MAX_FEEDS = 6, PER_RUN = 6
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

async function fetchItems(feeds) {
  const all = await Promise.all(feeds.map(async (url) => {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'portfolio-veille/1.0' }, signal: AbortSignal.timeout(6000) })
      return r.ok ? parseFeed(await r.text(), new URL(url).hostname.replace(/^www\./, '')) : []
    } catch { return [] }
  }))
  // Un élément de chaque flux à tour de rôle : la synthèse ne vient pas d'une seule source
  const out = []
  for (let i = 0; all.some((l) => i < l.length); i++) for (const l of all) if (l[i]) out.push(l[i])
  return out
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

const hex = /^#[0-9a-fA-F]{6}$/
export function parseThemes(input) {
  if (!Array.isArray(input) || input.length > MAX_THEMES) throw Object.assign(new Error(`Liste de thèmes invalide (${MAX_THEMES} au maximum).`), { status: 400 })
  const seen = new Set()
  return input.map((t) => {
    const name = String(t?.name ?? '').trim().slice(0, 40)
    if (!name) throw Object.assign(new Error('Chaque thème doit avoir un nom.'), { status: 400 })
    const feeds = [...new Set((Array.isArray(t.feeds) ? t.feeds : []).map((u) => String(u).trim()).filter(Boolean))]
    if (feeds.length > MAX_FEEDS || feeds.some((u) => !/^https:\/\/[^\s]+$/.test(u) || u.length > 300)) throw Object.assign(new Error(`« ${name} » : 1 à ${MAX_FEEDS} adresses de flux en https.`), { status: 400 })
    const id = slugify(name)
    if (!id || seen.has(id)) throw Object.assign(new Error(`Nom de thème en double : « ${name} ».`), { status: 400 })
    seen.add(id)
    return { id, name, color: hex.test(t.color) ? t.color : '#6c8cff', enabled: t.enabled !== false, angle: String(t.angle ?? '').trim().slice(0, 160), feeds }
  })
}
export async function getThemes(db) {
  try { const raw = await getKey(db, 'ai.veille.themes'); if (raw) return parseThemes(JSON.parse(raw)) } catch { /* réglage illisible : thèmes par défaut */ }
  return parseThemes(DEFAULT_THEMES)
}
export const saveThemes = (db, list) => setKey(db, 'ai.veille.themes', JSON.stringify(list))

// Un article pour un thème. Renvoie null s'il n'y a pas assez de nouveautés.
async function generateForTheme(env, theme, seen) {
  const db = env.DB
  const items = (await fetchItems(theme.feeds)).filter((i) => !seen.has(i.link)).slice(0, 14)
  if (items.length < 3) return null
  const picked = items.slice(0, 8)
  const angle = theme.angle || 'ce qui est intéressant à retenir'
  const prompt = `Voici des extraits d'actualités récentes sur le thème « ${theme.name} ». Rédige un court article de veille en FRANÇAIS, à la première personne, ton clair, sobre et curieux, pour le portfolio d'un développeur full stack et cybersécurité qui s'intéresse à de nombreux sujets.
Règles strictes : utilise UNIQUEMENT les informations des extraits ; n'invente aucun chiffre, nom, date ni détail ; si un point est incertain, dis-le. Choisis 3 à 4 sujets et explique ${angle}. Termine par ce que j'en retiens. N'écris pas de liens (ils seront ajoutés).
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
  const parsed = parseArticle({ title: a.title, excerpt: a.excerpt, body: `${a.body}\n\n## Sources\n\n${sources}\n\n${NOTE}`, topics: [] })

  const date = new Date().toISOString().slice(0, 10)
  let slug = `veille-${date}-${slugify(a.title)}`.replace(/-+$/, '')
  if (await db.prepare('SELECT 1 FROM veille_articles WHERE slug = ?').bind(slug).first()) slug += '-' + Math.random().toString(36).slice(2, 6)
  const publish = env.VEILLE_IA_PUBLICATION_AUTO === '1'
  const now = Date.now()
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO veille_topics (slug, name, color, position, created_at, updated_at) VALUES (?, ?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM veille_topics), ?, ?)").bind(theme.id, theme.name, theme.color, now, now),
    db.prepare(`INSERT INTO veille_articles (slug, title, excerpt, body, status, reading_minutes, published_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(slug, parsed.title, parsed.excerpt, parsed.body, publish ? 'published' : 'draft', parsed.reading_minutes, publish ? now : null, now, now),
    db.prepare('INSERT INTO veille_article_topics (article_slug, topic_slug) VALUES (?, ?)').bind(slug, theme.id),
  ])
  for (const i of picked) seen.add(i.link)
  return { slug, title: parsed.title, published: publish, theme: theme.name }
}

// Un article par thème actif (ou par le thème demandé). Un thème en échec n'empêche pas les autres.
export async function generateDrafts(env, themeId = null) {
  if (!env.AI) throw Object.assign(new Error('L’IA n’est pas configurée (liaison « AI » absente).'), { status: 503 })
  const db = env.DB
  let themes = await getThemes(db)
  themes = themeId ? themes.filter((t) => t.id === themeId) : themes.filter((t) => t.enabled)
  if (!themes.length) throw Object.assign(new Error('Aucun thème actif.'), { status: 422 })
  let seenList = []
  try { seenList = JSON.parse((await getKey(db, 'ai.veille.seen')) ?? '[]') } catch { /* liste illisible : on repart de zéro */ }
  const seen = new Set(seenList)
  const created = [], skipped = [], errors = []
  for (const th of themes.slice(0, PER_RUN)) {
    try {
      const r = await generateForTheme(env, th, seen)
      if (r) created.push(r); else skipped.push(th.name)
    } catch (e) { errors.push(`${th.name} : ${String(e?.message ?? e).slice(0, 160)}`) }
  }
  await setKey(db, 'ai.veille.seen', JSON.stringify([...seen].slice(-500)))
  await setKey(db, 'ai.veille.last', String(Date.now()))
  if (!created.length) throw Object.assign(new Error(errors[0] ?? 'Pas assez de nouveautés dans les flux pour le moment.'), { status: errors.length ? 502 : 422 })
  return { created, skipped, errors }
}

// Une fois par semaine au plus, déclenché par une visite de la page Veille (pas de tâche planifiée nécessaire). Silencieux en cas d'échec.
export async function weeklyDraft(env) {
  try {
    if (!env.AI || env.VEILLE_IA_AUTO === '0') return
    const last = Number(await getKey(env.DB, 'ai.veille.last')) || 0
    if (Date.now() - last < WEEK) return
    await setKey(env.DB, 'ai.veille.last', String(Date.now())) // réservé tout de suite : pas de double génération en cas de visites simultanées
    await generateDrafts(env)
  } catch (e) { console.error('veille_ia', e.message) }
}
