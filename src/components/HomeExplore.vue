<script setup>
// Accès direct à toutes les pages depuis l'accueil, sans passer par la barre de navigation.
const MAIN = [
  { to: '/projets', title: 'Projets', desc: 'Web, API, 3D, mobile, IA et self-hosting, avec les technologies de chacun.', icon: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
    links: [{ to: '/projets/bataille-navale', label: 'Bataille Navale' }, { to: '/projets/goodnight', label: 'Goodnight' }] },
  { to: '/cybersecurite', title: 'Cybersécurité', desc: 'Outils interactifs et mini-labs pour comprendre les attaques et les défenses.', icon: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
    links: [{ to: '/cybersecurite?outil=sandbox', label: 'Bac à sable réseau' }] },
  { to: '/veille', title: 'Veille', desc: 'Articles et sujets suivis sur le développement, la cybersécurité et l’IA.', icon: 'M4 5h13a3 3 0 0 1 3 3v11H7a3 3 0 0 1-3-3zM8 9h8M8 13h8' },
  { to: '/a-propos', title: 'À propos', desc: 'Mon parcours, ma formation en alternance et ma façon de travailler.', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0' },
  { to: '/contact', title: 'Contact', desc: 'Un projet, une mission ou une question : écris-moi.', icon: 'M3 6h18v12H3zM3 7l9 7 9-7' },
]
const MORE = [
  { to: '/maintenant', label: 'Maintenant', desc: 'Ce que je fais en ce moment' },
  { to: '/outils', label: 'Mes outils', desc: 'Langages et outils du quotidien' },
  { to: '/changelog', label: 'Changelog', desc: 'Les évolutions du site' },
]
</script>

<template>
  <section class="explore" v-reveal aria-labelledby="explore-title">
    <div class="container">
      <h2 id="explore-title">Explorer le site</h2>
      <p class="intro">Toutes les pages sont accessibles d’ici, en un clic.</p>
      <ul class="grid">
        <li v-for="c in MAIN" :key="c.to" class="card">
          <RouterLink class="main" :to="c.to">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="c.icon" /></svg>
            <h3>{{ c.title }}</h3>
            <p>{{ c.desc }}</p>
            <span class="go" aria-hidden="true">Ouvrir →</span>
          </RouterLink>
          <div v-if="c.links" class="deep">
            <RouterLink v-for="l in c.links" :key="l.to" :to="l.to">{{ l.label }}</RouterLink>
          </div>
        </li>
      </ul>
      <ul class="more">
        <li v-for="m in MORE" :key="m.to"><RouterLink :to="m.to"><b>{{ m.label }}</b><span>{{ m.desc }}</span></RouterLink></li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.explore{padding-bottom:0}
.intro{max-width:60ch;margin:0 0 28px;color:var(--muted);font-size:18px}
ul{margin:0;padding:0;list-style:none}
.grid{display:grid;grid-template-columns:repeat(6,1fr);gap:18px}
.card{grid-column:span 2}
.card:nth-child(-n+2){grid-column:span 3}
@media(max-width:860px){.card,.card:nth-child(-n+2){grid-column:span 3}.card:last-child{grid-column:1/-1}}
@media(max-width:560px){.grid{grid-template-columns:1fr}.card,.card:nth-child(-n+2),.card:last-child{grid-column:auto}}
.card{display:flex;flex-direction:column;overflow:hidden;border:1px solid var(--line);border-radius:var(--radius);background:var(--card);transition:transform .3s,box-shadow .3s,border-color .3s}
.card:hover,.card:focus-within{transform:translateY(-4px);box-shadow:0 20px 36px -18px var(--glow);border-color:var(--neon)}
.main{display:flex;flex:1;flex-direction:column;gap:8px;padding:22px 22px 14px;text-decoration:none;color:var(--fg)}
.main svg{color:var(--green)}
h3{margin:4px 0 0;font-size:22px}
.main p{margin:0;color:var(--muted);font-size:15px}
.go{margin-top:auto;padding-top:6px;color:var(--green);font-weight:600;font-size:14px}
.deep{display:flex;flex-wrap:wrap;gap:6px;padding:0 22px 18px}
.deep a{padding:4px 10px;border:1px solid var(--line);border-radius:999px;color:var(--fg);font-size:13px;text-decoration:none}
.deep a:hover{border-color:var(--green);color:var(--green)}
.more{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:12px;margin-top:18px}
.more a{display:flex;flex-direction:column;gap:2px;padding:12px 16px;border:1px dashed var(--line);border-radius:12px;color:var(--fg);text-decoration:none}
.more a:hover{border-color:var(--green)}
.more span{color:var(--muted);font-size:13px}
a:focus-visible{outline:3px solid var(--neon);outline-offset:2px}
</style>
