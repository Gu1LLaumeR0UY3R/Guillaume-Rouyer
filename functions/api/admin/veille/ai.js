// Admin : génère maintenant un brouillon de veille par IA (à relire avant publication).
import { json, route } from '../../../_lib/http.js'
import { requireAdmin } from '../../../_lib/auth.js'
import { generateDraft } from '../../../_lib/aiveille.js'
import { log } from '../../../_lib/logger.js'

export const onRequest = (ctx) => route(ctx, { POST })

async function POST(ctx) {
  await requireAdmin(ctx)
  try {
    const r = await generateDraft(ctx.env)
    await log(ctx, 'info', 'veille_ai_draft', { slug: r.slug })
    return json({ ok: true, ...r }, 201)
  } catch (e) {
    return json({ error: e.status ? e.message : 'Génération impossible pour le moment. Réessaie plus tard.' }, e.status ?? 502)
  }
}
