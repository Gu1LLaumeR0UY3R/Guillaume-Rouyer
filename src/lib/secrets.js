// Petits secrets du site : message dans la console du navigateur et inactivité (AFK). Rien n'est envoyé nulle part.
import { unlock } from './achievements.js'

let done = false
export function setupSecrets() {
  if (done || typeof window === 'undefined') return
  done = true
  // Console (F12) : aucune annonce ici ; l'indice se trouve sur la page 418
  window.cafe = () => {
    unlock('inspecteur')
    console.log('%c☕ 418 : I’m a teapot.%c Le serveur refuse de préparer du café. La théière, elle, t’attend sur /teapot.', 'font:700 14px sans-serif;color:#8a4b14', 'color:#555')
    return 'Erreur 418'
  }
  // Inactif 2 minutes (onglet visible) : succès « Parti prendre un café »
  let timer
  const arm = () => { clearTimeout(timer); timer = setTimeout(() => { if (document.visibilityState === 'visible') unlock('afk') }, 120_000) }
  for (const ev of ['pointermove', 'pointerdown', 'keydown', 'scroll', 'touchstart']) window.addEventListener(ev, arm, { passive: true })
  document.addEventListener('visibilitychange', arm)
  arm()
}
