// Vraie réponse HTTP 418 « I'm a teapot » (RFC 2324) pour /teapot et /418 : la page du site s'affiche, avec le bon code de statut.
export async function onRequest({ request, env }) {
  const url = new URL(request.url)
  const shell = await env.ASSETS.fetch(new Request(new URL('/', url), { headers: request.headers }))
  const headers = new Headers(shell.headers)
  headers.set('Cache-Control', 'no-store')
  headers.set('X-Robots-Tag', 'noindex')
  return new Response(shell.body, { status: 418, statusText: "I'm a teapot", headers })
}
