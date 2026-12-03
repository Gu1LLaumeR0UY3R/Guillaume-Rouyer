// Admin : génère maintenant des brouillons de veille par IA (un par thème actif, ou un seul thème avec { "theme": "<id>" }). À relire avant publication.
import { json, readJson, route } from '../../../_lib/http.js'
import { requireAdmin } from '../../../_lib/auth.js'
import { generateDrafts } from '../../../_lib/aiveille.js'
import { log } from '../../../_lib/logger.js'

export const onRequest = (ctx) => route(ctx, { POST })

async function POST(ctx) {
  await requireAdmin(ctx)
  const body = await readJson(ctx.request).catch(() => ({}))
  try {
    const r = await generateDrafts(ctx.env, typeof body?.theme === 'string' ? body.theme : null)
    await log(ctx, 'info', 'veille_ai_draft', { count: r.created.length })
    return json({ ok: true, ...r }, 201)
  } catch (e) {
    console.error('veille_ai', e?.message)
    // Route réservée à l'admin : on affiche la vraie cause pour pouvoir la corriger
    return json({ error: `Génération impossible : ${String(e?.message ?? e).slice(0, 200)}` }, e.status ?? 502)
  }
}
