<script setup>
defineProps({ asPage: { type: Boolean, default: false } })
import { openCv } from '../content/cvGate.js'
import { ref } from 'vue'
import { links, settings } from '../content/settings.js'
import { track } from '../stats.js'
import ContactForm from './ContactForm.vue'
import { contact, loadSite } from '../content/site.js'
import { pick, t } from '../i18n/index.js'

loadSite()
// Textes modifiés dans l'admin, sinon texte d'origine
const title = () => pick(contact.value, 'title') || t('contact.title')
// Copier l'adresse : le presse-papiers n'est autorisé que sur une page sécurisée et après un clic
const copyState = ref('') // '' | ok | fail
let copyTimer
async function copyEmail() {
  try { await navigator.clipboard.writeText(settings.value.contactEmail); copyState.value = 'ok' } catch { copyState.value = 'fail' }
  clearTimeout(copyTimer); copyTimer = setTimeout(() => { copyState.value = '' }, 3000)
}
const text = () => pick(contact.value, 'text') || t('contact.text')
</script>

<template>
  <section id="contact" class="contact" v-reveal>
    <div class="container wrap">
      <header class="intro">
        <p class="kicker">{{ t('contact.kicker') }}</p>
        <component :is="asPage ? 'h1' : 'h2'">{{ title() }}</component>
        <p class="text">{{ text() }}</p>
        <ul class="ways">
          <li v-for="l in links" :key="l.label">
            <a
              :href="l.href"
              :rel="l.external ? 'noopener' : null"
              @click="l.cv ? (($event.preventDefault(), openCv())) : track.click(l.kind)"
            >
              <span class="ico" aria-hidden="true">{{ l.kind === 'email' ? '@' : l.kind === 'github' ? '</>' : l.kind === 'linkedin' ? 'in' : 'CV' }}</span>
              <span class="lab"><b>{{ l.kind === 'email' ? t('contact.email') : l.label }}</b><small v-if="l.kind === 'email'">{{ l.label }}</small><small v-else-if="l.kind === 'cv'">{{ t('contact.download') }}</small><small v-else>{{ t('contact.profile') }}</small></span>
              <span class="arr" aria-hidden="true">↗</span>
            </a>
          </li>
          <li v-if="settings.contactEmail">
            <button class="copy" type="button" @click="copyEmail">
              <span class="ico" aria-hidden="true">⧉</span>
              <span class="lab"><b>{{ t('contact.copy') }}</b></span>
            </button>
          </li>
        </ul>
        <p class="sr-live" role="status" :class="{ fail: copyState === 'fail' }">{{ copyState === 'ok' ? t('contact.copied') : copyState === 'fail' ? t('contact.copyFail') : '' }}</p>
      </header>
      <ContactForm />
    </div>
  </section>
</template>

<style scoped>
.contact{padding:clamp(40px,7vw,88px) 0;background:radial-gradient(circle at 90% 0,color-mix(in srgb,var(--neon) 14%,transparent),transparent 45%),var(--bg);color:var(--fg)}
.wrap{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:clamp(28px,5vw,64px);align-items:start}
.intro{position:sticky;top:96px}
.kicker{display:inline-block;margin:0 0 14px;padding:4px 12px;border:2px solid var(--fg);border-radius:999px;font:700 12px var(--font);letter-spacing:.14em;text-transform:uppercase}
h1,h2{margin:0 0 16px;font:700 clamp(36px,5.5vw,60px)/1.05 var(--serif)}
.text{margin:0 0 28px;color:var(--muted);font-size:18px;max-width:46ch}
.ways{display:grid;gap:10px;margin:0;padding:0;list-style:none}
.ways a,.copy{display:flex;align-items:center;gap:14px;width:100%;box-sizing:border-box;padding:12px 14px;border:2px solid var(--fg);border-radius:14px;background:var(--card);color:var(--fg);font:inherit;text-align:left;text-decoration:none;cursor:pointer;transition:transform .15s,box-shadow .15s}
.ways a:hover,.copy:hover{transform:translate(-3px,-3px);box-shadow:5px 5px 0 var(--green)}
.ways a:focus-visible,.copy:focus-visible{outline:3px solid var(--neon);outline-offset:3px}
.ico{display:grid;place-items:center;flex:none;width:42px;height:42px;border-radius:10px;background:var(--green);color:var(--on-green,#fff);font:700 15px ui-monospace,Menlo,Consolas,monospace}
.lab{display:grid;min-width:0;flex:1}
.lab small{overflow:hidden;text-overflow:ellipsis;color:var(--muted);font-size:13px}
.arr{color:var(--green);font-weight:700}
.sr-live{min-height:1.6em;margin:12px 0 0;color:var(--green);font-weight:600}.sr-live.fail{color:#b42318}
@media(max-width:860px){.wrap{grid-template-columns:1fr}.intro{position:static}}
</style>
