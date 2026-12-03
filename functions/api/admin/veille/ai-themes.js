// Admin : thèmes de la veille automatique (nom, couleur, flux RSS, actif ou non).
import { json, readJson, route } from '../../../_lib/http.js'
import { requireAdmin } from '../../../_lib/auth.js'
import { getThemes, parseThemes, saveThemes } from '../../../_lib/aiveille.js'
import { log } from '../../../_lib/logger.js'

export const onRequest = (ctx) => route(ctx, { GET, PUT })

async function GET(ctx) {
  await requireAdmin(ctx)
  return json({ themes: await getThemes(ctx.env.DB), aiReady: !!ctx.env.AI, auto: ctx.env.VEILLE_IA_AUTO !== '0', publishAuto: ctx.env.VEILLE_IA_PUBLICATION_AUTO === '1' })
}

async function PUT(ctx) {
  await requireAdmin(ctx)
  const body = await readJson(ctx.request)
  try {
    const themes = parseThemes(body.themes)
    await saveThemes(ctx.env.DB, themes)
    await log(ctx, 'info', 'veille_ai_themes', { count: themes.length })
    return json({ themes })
  } catch (e) {
    return json({ error: e.message }, e.status ?? 400)
  }
}
