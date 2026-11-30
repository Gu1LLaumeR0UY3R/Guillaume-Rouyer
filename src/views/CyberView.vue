<script setup>
// Page /cybersecurite : un mini-laboratoire pédagogique. Chaque outil est chargé à la demande (onglet ouvert).
// L'onglet actif vit dans l'adresse (?outil=jwt) : on peut partager un lien direct vers une démo.
import { computed, defineAsyncComponent } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { usePageMeta } from '../composables/usePageMeta.js'
import { ICONS } from '../lib/cyber/sandbox/icons.js'
import '../components/cyber/lab.css'

const route = useRoute()
const router = useRouter()

const TOOLS = [
  { id: 'hash', label: 'Hachage', title: 'Hachage de mots de passe', comp: defineAsyncComponent(() => import('../components/cyber/HashLab.vue')),
    intro: "Un site sérieux ne stocke jamais un mot de passe : il stocke une empreinte. Mais toutes les empreintes ne se valent pas.",
    takeaway: "SHA-256 seul est trop rapide pour des mots de passe. On utilise un sel unique et une fonction lente (Argon2id, bcrypt, PBKDF2 avec beaucoup d'itérations)." },
  { id: 'mdp', label: 'Mots de passe', title: 'Robustesse des mots de passe', comp: defineAsyncComponent(() => import('../components/cyber/PasswordLab.vue')),
    intro: "Combien de temps faut-il à un attaquant pour trouver ton mot de passe ? Estimation 100 % locale, rien n'est transmis.",
    takeaway: "La longueur et l'imprévisibilité comptent plus que les symboles. Le mieux : un gestionnaire de mots de passe et un mot de passe unique par site." },
  { id: 'jwt', label: 'JWT', title: 'Fonctionnement et failles du JWT', comp: defineAsyncComponent(() => import('../components/cyber/JwtLab.vue')),
    intro: "Le JWT est partout dans les API. Lisible par tous, protégé uniquement par sa signature : voyons ce qui se passe quand on le falsifie.",
    takeaway: "Toujours vérifier la signature, imposer l'algorithme côté serveur (jamais celui du jeton), contrôler exp, et ne rien mettre de secret dans le contenu." },
  { id: 'sql', label: 'Injection SQL', title: "Démonstration d'injection SQL", comp: defineAsyncComponent(() => import('../components/cyber/SqliLab.vue')),
    intro: "Une page de connexion, une apostrophe, et toute la base s'ouvre. Compare le code vulnérable et la requête préparée.",
    takeaway: "Requêtes préparées (paramètres liés) partout, jamais de concaténation. Ce site, avec Cloudflare D1, n'utilise que des requêtes préparées." },
  { id: 'xss', label: 'XSS', title: 'Cross-Site Scripting (XSS)', comp: defineAsyncComponent(() => import('../components/cyber/XssLab.vue')),
    intro: "Quand un site réaffiche une saisie sans précaution, le code d'un attaquant s'exécute chez les autres visiteurs. Démo dans un cadre isolé.",
    takeaway: "Encoder en sortie (textContent), nettoyer le HTML avec une bibliothèque éprouvée, et ajouter une CSP stricte en seconde ligne de défense." },
  { id: 'headers', label: 'En-têtes HTTP', title: "Analyseur d'en-têtes HTTP de sécurité", comp: defineAsyncComponent(() => import('../components/cyber/HeadersLab.vue')),
    intro: "Quelques lignes dans la réponse du serveur suffisent à désarmer des familles entières d'attaques. Note le site de ton choix, ou celui-ci.",
    takeaway: "CSP, HSTS, nosniff, anti-clickjacking, Referrer-Policy : peu coûteux à mettre en place, très efficaces." },
  { id: '2fa', label: 'Double authentification', title: 'Double authentification (TOTP)', comp: defineAsyncComponent(() => import('../components/cyber/TotpLab.vue')),
    intro: "Le code à 6 chiffres de ton appli d'authentification n'a rien de magique : c'est un calcul. Comme celui qui protège l'administration de ce site.",
    takeaway: "Un second facteur bloque la plupart des vols de mots de passe. Limiter les essais reste indispensable (1 million de codes possibles)." },
  { id: 'sandbox', bleed: true, label: 'Bac à sable réseau', title: 'Bac à sable réseau isométrique', comp: defineAsyncComponent(() => import('../components/cyber/SandboxLab.vue')),
    intro: "Construis ton propre réseau : glisse des équipements sur la grille, relie-les par des câbles et équipe-les de modules de sécurité.",
    takeaway: "Un réseau bien conçu sépare les zones, limite ce qui est exposé et protège chaque machine individuellement." },
]

// Regroupement par thème, icône et phrase d'accroche de chaque carte de la page d'accueil
const ART = [{ x: 70, y: 105, h: 18, c: '#b23a48' }, { x: 130, y: 75, h: 12, c: '#4f7cac' }, { x: 190, y: 105, h: 30, c: '#c4642d' }, { x: 250, y: 75, h: 34, c: '#3d6b4f' }, { x: 250, y: 135, h: 24, c: '#5c6b7a' }, { x: 310, y: 105, h: 30, c: '#7a4e7e' }]
const META = {
  hash: { group: 'Fondamentaux', icon: 'asterisk', blurb: "Pourquoi une empreinte simple ne protège pas un mot de passe, et ce qui change avec un sel." },
  mdp: { group: 'Fondamentaux', icon: 'lock', blurb: "Estime en direct le temps nécessaire pour deviner un mot de passe." },
  '2fa': { group: 'Fondamentaux', icon: 'key', blurb: "Le code à 6 chiffres n'a rien de magique : génère-le toi-même." },
  jwt: { group: 'Web', icon: 'tls', blurb: "Lis, falsifie et vérifie un jeton, dont l'attaque alg: none." },
  sql: { group: 'Web', icon: 'database', blurb: "Une apostrophe ouvre toute la base : code vulnérable contre requête préparée." },
  xss: { group: 'Web', icon: 'bug', blurb: "Du code injecté s'exécute chez les visiteurs : démo dans un cadre isolé." },
  headers: { group: 'Web', icon: 'shieldcheck', blurb: "Note les en-têtes de sécurité d'un site, le tien ou un autre." },
  sandbox: { group: 'Réseau et serveur', icon: 'router', blurb: "Construis un réseau, découpe-le en VLAN, ajoute une DMZ et lance des attaques simulées." },
}
TOOLS.forEach((t) => Object.assign(t, META[t.id]))
const GROUPS = ['Réseau et serveur', 'Fondamentaux', 'Web'].map((name) => ({ name, tools: TOOLS.filter((t) => t.group === name) }))
const ALIAS = { reseau: 'sandbox' } // ancien lien vers la carte réseau
const active = computed(() => TOOLS.find((t) => t.id === (ALIAS[route.query.outil] ?? route.query.outil)) ?? null)
const link = (t) => ({ path: '/cybersecurite', query: { outil: t.id } })
const back = () => router.push('/cybersecurite')

usePageMeta(() => ({
  title: active.value ? `${active.value.title} · Laboratoire cybersécurité` : 'Laboratoire cybersécurité',
  description: active.value ? active.value.intro : "Mini-laboratoire interactif de Guillaume Rouyer : hachage, mots de passe, JWT, injection SQL, XSS, en-têtes HTTP, double authentification et un bac à sable réseau isométrique avec VLAN, DMZ et attaques simulées.",
  canonical: '/cybersecurite',
}))
</script>

<template>
  <div v-if="active?.bleed" class="bleed">
    <Suspense>
      <component :is="active.comp" :key="active.id" @exit="back" />
      <template #fallback><p class="lab-note" role="status">Chargement…</p></template>
    </Suspense>
  </div>

  <div v-else-if="active" class="cyber">
    <header class="hero slim">
      <div class="container">
        <RouterLink to="/cybersecurite" class="backlink"><span aria-hidden="true">←</span> Tous les outils</RouterLink>
        <p class="eyebrow"><span aria-hidden="true">$</span> {{ active.group.toLowerCase() }}</p>
        <h1>{{ active.title }}</h1>
        <p class="lead">{{ active.intro }}</p>
      </div>
    </header>
    <div class="container body">
      <section class="panel" :aria-label="active.title">
        <h2 class="sr">Démonstration</h2>
        <Suspense>
          <component :is="active.comp" :key="active.id" />
          <template #fallback><p class="lab-note" role="status">Chargement de la démo…</p></template>
        </Suspense>
        <aside class="takeaway"><span class="tk-label">À retenir</span><p>{{ active.takeaway }}</p></aside>
        <RouterLink to="/cybersecurite" class="backlink dark"><span aria-hidden="true">←</span> Retour aux outils</RouterLink>
      </section>
    </div>
  </div>

  <div v-else class="cyber">
    <header class="hero">
      <div class="container">
        <p class="eyebrow"><span aria-hidden="true">$</span> cybersécurité --laboratoire</p>
        <h1>Comprendre les attaques pour <em>mieux les bloquer</em></h1>
        <p class="lead">{{ TOOLS.length }} démos interactives que j'ai construites pour expliquer des notions de sécurité. Elles tournent dans ton navigateur : rien n'est envoyé, rien n'est stocké.</p>
        <ul class="facts" aria-label="En bref">
          <li><strong>{{ TOOLS.length }}</strong> démos</li><li><strong>100 %</strong> local</li><li><strong>0</strong> donnée envoyée</li>
        </ul>
      </div>
    </header>

    <div class="container body home">
      <section v-for="g in GROUPS" :key="g.name" class="group" :aria-labelledby="`g-${g.name}`">
        <h2 :id="`g-${g.name}`">{{ g.name }}</h2>
        <div class="cards">
          <RouterLink v-for="t in g.tools" :key="t.id" :to="link(t)" class="card" :class="{ feat: t.bleed }">
            <svg v-if="t.bleed" class="art" viewBox="0 0 380 210" aria-hidden="true">
              <g class="wires"><path d="M70 120 L130 90 L190 120" /><path d="M190 120 L250 90" /><path d="M190 120 L250 150 L310 120" /></g>
              <g v-for="b in ART" :key="b.x + '-' + b.y">
                <polygon :points="`${b.x - 30},${b.y} ${b.x},${b.y + 15} ${b.x},${b.y + 15 + b.h} ${b.x - 30},${b.y + b.h}`" :fill="b.c" /><polygon :points="`${b.x - 30},${b.y} ${b.x},${b.y + 15} ${b.x},${b.y + 15 + b.h} ${b.x - 30},${b.y + b.h}`" fill="#000" opacity=".28" />
                <polygon :points="`${b.x},${b.y + 15} ${b.x + 30},${b.y} ${b.x + 30},${b.y + b.h} ${b.x},${b.y + 15 + b.h}`" :fill="b.c" /><polygon :points="`${b.x},${b.y + 15} ${b.x + 30},${b.y} ${b.x + 30},${b.y + b.h} ${b.x},${b.y + 15 + b.h}`" fill="#000" opacity=".5" />
                <polygon :points="`${b.x},${b.y - 15} ${b.x + 30},${b.y} ${b.x},${b.y + 15} ${b.x - 30},${b.y}`" :fill="b.c" />
              </g>
            </svg>
            <span v-else class="ico"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[t.icon]" /></svg></span>
            <span class="txt">
              <span v-if="t.bleed" class="badge">Nouveau · bac à sable</span>
              <h3>{{ t.title }}</h3>
              <span class="bl">{{ t.blurb }}</span>
              <span class="go">Ouvrir <span aria-hidden="true">→</span></span>
            </span>
          </RouterLink>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
/* Outil plein écran (bac à sable) : tout l'espace sous l'en-tête du site */
.bleed{height:calc(100dvh - var(--header-h,66px));min-height:480px}
/* Bandeau d'en-tête toujours sombre : l'identité « terminal » du labo, en thème clair comme sombre */
.hero{position:relative;overflow:hidden;padding:72px 0 52px;background:#07140d;color:#e8f5ec;
  background-image:radial-gradient(60% 120% at 85% 0,rgba(57,255,136,.16),transparent 60%),linear-gradient(rgba(57,255,136,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(57,255,136,.06) 1px,transparent 1px);
  background-size:auto,44px 44px,44px 44px}
.hero .container{position:relative}
.eyebrow{margin:0 0 16px;color:#39ff88;font:600 14px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.04em}
.eyebrow span{margin-right:8px;opacity:.7}
h1{max-width:20ch;margin:0 0 16px;color:#fff;font-size:clamp(32px,5.4vw,56px);line-height:1.08}
h1 em{font-style:normal;color:#39ff88}
.lead{max-width:60ch;margin:0 0 26px;color:#b9d3c1;font-size:18px}
.facts{display:flex;flex-wrap:wrap;gap:10px;margin:0;padding:0;list-style:none}
.facts li{padding:8px 14px;border:1px solid rgba(57,255,136,.35);border-radius:999px;background:rgba(57,255,136,.08);color:#d6ecdc;font:500 14px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.facts strong{color:#39ff88}
.body{padding-top:0;padding-bottom:72px}
.sr{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.panel{display:grid;gap:18px;padding:0} /* la règle globale `section` ajoute 72 px : on l'annule */
.panel h2{margin:0;font-size:clamp(26px,3.6vw,36px)}
.intro{margin:0;max-width:70ch;color:var(--muted);font-size:17px}
.takeaway{display:grid;gap:6px;padding:18px 22px;border:1px solid color-mix(in srgb,var(--green) 40%,var(--line));border-radius:14px;background:color-mix(in srgb,var(--green) 8%,var(--card))}
.takeaway p{margin:0}
.tk-label{color:var(--green);font:700 12px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.12em;text-transform:uppercase}
.tk-label::before{content:'✓ '}
@media (max-width:600px){.hero{padding:48px 0 36px}}
.hero.slim{padding:36px 0 32px}.hero.slim h1{max-width:none;font-size:clamp(26px,4.4vw,40px)}.hero.slim .lead{margin:0}
.backlink{display:inline-flex;align-items:center;gap:8px;min-height:44px;margin:0 0 8px;padding:0 14px 0 10px;border:1px solid rgba(57,255,136,.4);border-radius:999px;color:#d6ecdc;font:600 14px var(--font);text-decoration:none}
.backlink:hover{background:rgba(57,255,136,.14)}
.backlink.dark{margin:8px 0 0;border-color:var(--line);color:var(--fg);justify-self:start}.backlink.dark:hover{background:color-mix(in srgb,var(--green) 10%,transparent)}
.body.home{padding-top:48px;display:grid;gap:48px}
.group{display:grid;gap:16px;padding:0}
.group h2{margin:0;font-size:clamp(22px,3vw,28px)}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:16px}
.card{display:flex;flex-direction:column;gap:14px;padding:20px;border:1px solid var(--line);border-radius:16px;background:var(--card);color:var(--fg);text-decoration:none;transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease}
.card:hover,.card:focus-visible{transform:translateY(-3px);border-color:var(--green);box-shadow:0 10px 28px rgba(0,0,0,.12)}
.card:focus-visible{outline:3px solid var(--neon);outline-offset:2px}
.ico{display:grid;place-items:center;width:52px;height:52px;border-radius:14px;background:linear-gradient(135deg,color-mix(in srgb,var(--green) 85%,#000),var(--green))}
.ico svg{width:28px;height:28px;fill:none;stroke:var(--on-green);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.txt{display:flex;flex-direction:column;gap:8px;flex:1}
.card h3{margin:0;font-size:20px}
.bl{color:var(--muted);font-size:15px;line-height:1.45}
.go{margin-top:auto;padding-top:6px;color:var(--green);font-weight:700}
.card.feat{grid-column:1/-1;flex-direction:row;align-items:center;gap:28px;padding:24px 28px;background:linear-gradient(120deg,#07140d,#0e2a1b);border-color:rgba(57,255,136,.4);color:#e8f5ec}
.card.feat h3{color:#fff;font-size:clamp(24px,3vw,32px)}.card.feat .bl{color:#b9d3c1;font-size:17px;max-width:52ch}.card.feat .go{color:#39ff88}
.badge{align-self:flex-start;padding:3px 12px;border-radius:999px;background:#39ff88;color:#06220f;font:700 12px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.art{flex:none;width:min(380px,44%);height:auto}
.art .wires path{fill:none;stroke:#39ff88;stroke-width:3;stroke-linejoin:round;opacity:.7}
@media (max-width:700px){.card.feat{flex-direction:column;align-items:flex-start}.art{width:100%}}
</style>
