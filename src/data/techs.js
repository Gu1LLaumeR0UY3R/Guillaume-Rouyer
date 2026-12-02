// Technologies et outils affichés sur la page « Mes outils ».
// Logos : public/techs/<id>.svg (icônes Simple Icons, CC0, et Lobe Icons pour ChatGPT/Grok ; marques déposées de leurs propriétaires). Sans fichier, une initiale colorée s'affiche.
// `match` : mots qui, au début d'une technologie listée dans un projet, la relient à cette fiche.
export const TECH_CATS = [
  { id: 'lang', fr: 'Langages', en: 'Languages' },
  { id: 'fw', fr: 'Frameworks et bibliothèques', en: 'Frameworks and libraries' },
  { id: 'db', fr: 'Bases de données', en: 'Databases' },
  { id: 'ops', fr: 'Outils et infrastructure', en: 'Tools and infrastructure' },
  { id: 'ai', fr: 'Intelligence artificielle', en: 'Artificial intelligence' },
  { id: 'design', fr: 'Design', en: 'Design' },
]

export const TECHS = [
  { id: 'php', name: 'PHP', cat: 'lang', c: ['#4f5b93', '#8892bf'], match: ['php'], fr: 'Mon langage serveur principal : MVC, PDO, sécurité.', en: 'My main server language: MVC, PDO, security.' },
  { id: 'javascript', name: 'JavaScript', cat: 'lang', c: ['#b8860b', '#f0db4f'], dark: true, match: ['js', 'javascript'], fr: 'Interfaces, interactions, jeux et outils dans le navigateur.', en: 'Interfaces, interactions, games and in-browser tools.' },
  { id: 'python', name: 'Python', cat: 'lang', c: ['#306998', '#ffd43b'], match: ['python'], fr: 'API, scripts et automatisation.', en: 'APIs, scripts and automation.' },
  { id: 'sql', name: 'SQL', cat: 'lang', c: ['#0f4c5c', '#2a9d8f'], match: ['sql', 'postgis'], fr: 'Requêtes, jointures, SQL spatial.', en: 'Queries, joins, spatial SQL.' },
  { id: 'html', name: 'HTML', cat: 'lang', c: ['#b23a12', '#f06529'], match: ['html'], fr: 'Structure sémantique et accessible.', en: 'Semantic, accessible structure.' },
  { id: 'css', name: 'CSS', cat: 'lang', c: ['#1c4fa1', '#2d8fe8'], match: ['css'], fr: 'Mise en page, thèmes clair et sombre, animations.', en: 'Layout, light and dark themes, animations.' },

  { id: 'laravel', name: 'Laravel', cat: 'fw', c: ['#a31f14', '#ff5a4d'], match: ['laravel'], fr: 'Framework PHP pour mes projets Web.', en: 'PHP framework for my web projects.' },
  { id: 'symfony', name: 'Symfony', cat: 'fw', c: ['#111827', '#374151'], match: ['symfony'], fr: 'Framework PHP du projet SpiderNet.', en: 'PHP framework behind the SpiderNet project.' },
  { id: 'vue', name: 'Vue.js', cat: 'fw', c: ['#1f6b4c', '#42b883'], match: ['vue'], fr: 'Interfaces réactives, dont ce portfolio.', en: 'Reactive interfaces, including this portfolio.' },
  { id: 'fastapi', name: 'FastAPI', cat: 'fw', c: ['#00695c', '#14b8a6'], match: ['fastapi'], fr: 'API Python rapides et documentées.', en: 'Fast, documented Python APIs.' },
  { id: 'vite', name: 'Vite', cat: 'fw', c: ['#5b3fd6', '#ffb400'], match: ['vite'], fr: 'Outil de build du front.', en: 'Front-end build tool.' },
  { id: 'chartjs', name: 'Chart.js', cat: 'fw', c: ['#c2185b', '#ff6384'], match: ['chart'], fr: 'Graphiques et tableaux de bord.', en: 'Charts and dashboards.' },
  { id: 'fullcalendar', name: 'FullCalendar', cat: 'fw', c: ['#1d4e89', '#4da3ff'], match: ['fullcalendar'], fr: 'Calendriers de réservation.', en: 'Booking calendars.' },

  { id: 'mysql', name: 'MySQL', cat: 'db', c: ['#00546b', '#f29111'], match: ['mysql'], fr: 'Base relationnelle de mes projets PHP.', en: 'Relational database for my PHP projects.' },
  { id: 'postgresql', name: 'PostgreSQL', cat: 'db', c: ['#1d3f6e', '#4f86c6'], match: ['postgres'], fr: 'Base relationnelle avec extension spatiale PostGIS.', en: 'Relational database with the PostGIS spatial extension.' },
  { id: 'sqlite', name: 'SQLite', cat: 'db', c: ['#0b3a53', '#3b8fc4'], match: ['sqlite', 'd1'], fr: 'Base légère, y compris Cloudflare D1.', en: 'Lightweight database, including Cloudflare D1.' },

  { id: 'git', name: 'Git', cat: 'ops', c: ['#a8321a', '#f05133'], match: ['git'], fr: 'Versions, branches et travail en binôme.', en: 'Versioning, branches and pair work.' },
  { id: 'github', name: 'GitHub', cat: 'ops', c: ['#161b22', '#4b5563'], match: ['github'], fr: 'Dépôts, revues et déploiement.', en: 'Repositories, reviews and deployment.' },
  { id: 'docker', name: 'Docker', cat: 'ops', c: ['#0b5ea8', '#2496ed'], match: ['docker'], fr: 'Environnements reproductibles.', en: 'Reproducible environments.' },
  { id: 'linux', name: 'Linux', cat: 'ops', c: ['#2b2b2b', '#6b7280'], match: ['linux'], fr: 'Poste de travail et serveurs.', en: 'Workstation and servers.' },
  { id: 'proxmox', name: 'Proxmox', cat: 'ops', c: ['#8a3a00', '#e57000'], match: ['proxmox'], fr: 'Mon serveur à la maison : tests et assistant IA local.', en: 'My home server: tests and local AI assistant.' },
  { id: 'cloudflare', name: 'Cloudflare', cat: 'ops', c: ['#b45309', '#f6821f'], match: ['cloudflare'], fr: 'Hébergement de ce site : Pages, Functions et D1.', en: 'Hosting for this site: Pages, Functions and D1.' },

  { id: 'claude', name: 'Claude', cat: 'ai', c: ['#8a4b2d', '#d97757'], match: ['claude'], fr: 'Assistant d\'IA : code, relecture et idées.', en: 'AI assistant: code, review and ideas.' },
  { id: 'chatgpt', name: 'ChatGPT', cat: 'ai', c: ['#0b6b57', '#10a37f'], match: ['chatgpt'], fr: 'Assistant d\'IA pour apprendre et prototyper.', en: 'AI assistant to learn and prototype.' },
  { id: 'gemini', name: 'Gemini', cat: 'ai', c: ['#3b4fd1', '#8e5cf0'], match: ['gemini'], fr: 'Assistant d\'IA de Google.', en: 'Google\'s AI assistant.' },
  { id: 'grok', name: 'Grok', cat: 'ai', c: ['#111111', '#4a4a4a'], match: ['grok'], fr: 'Assistant d\'IA de xAI.', en: 'xAI\'s AI assistant.' },

  { id: 'figma', name: 'Figma', cat: 'design', c: ['#a22fc4', '#f24e1e'], match: ['figma'], fr: 'Maquettes et prototypes d\'interfaces.', en: 'Interface mockups and prototypes.' },
]

const norm = (s) => String(s ?? '').toLowerCase().trim()
// Projets liés à une technologie : au moins une technologie de leur « stack » commence par un des mots de `match`
export const projectsFor = (tech, projects) =>
  projects.filter((p) => (p.stack ?? []).some((s) => tech.match.some((m) => norm(s) === m || norm(s).startsWith(m + ' ') || norm(s).startsWith(m + '.'))))
