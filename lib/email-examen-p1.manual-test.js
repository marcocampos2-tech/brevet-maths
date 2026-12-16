// Test manuel : node lib/email-examen-p1.manual-test.js
// Couvre lib/email-examen-p1.js (rendu) et le type 'brevet-blanc' avec
// epreuve 'partie1' de api/email.js, contre un faux Supabase / Resend
// (16/12/2026). Aucune dépendance, aucun accès réseau.
'use strict'
const fs = require('fs')
const os = require('os')
const path = require('path')
const { pathToFileURL } = require('url')
const { rendreEmailP1, dureeTxt, jourParis } = require('./email-examen-p1')

const RACINE = path.join(__dirname, '..')
let nb = 0, ko = 0
const check = (nom, ok, info) => { nb++; if (!ok) { ko++; console.log(' ÉCHEC ' + nom + (info !== undefined ? ' — ' + JSON.stringify(info).slice(0, 400) : '')) } else if (process.env.VERBEUX) console.log('  ok   ' + nom) }
const titre = t => console.log('\n── ' + t + ' ──')

const RES_7 = { score: 7, total: 9, temps_secondes: 845, created_at: '2026-12-16T09:30:00+00:00', scores_themes: { FRAC: { ok: 1, total: 1 }, PUIS: { ok: 0, total: 1 }, DEC: { ok: 1, total: 1 }, EQ: { ok: 1, total: 1 }, LONG: { ok: 1, total: 1 }, ANGLE: { ok: 1, total: 1 }, PROP: { ok: 1, total: 1 }, FONC: { ok: 1, total: 1 }, ALGO: { ok: 0, total: 1 } } }
const RES_5 = { ...RES_7, score: 5, scores_themes: { ...RES_7.scores_themes, FRAC: { ok: 0, total: 1 }, LONG: { ok: 0, total: 1 } } }
const RES_9 = { ...RES_7, score: 9, scores_themes: Object.fromEntries(Object.keys(RES_7.scores_themes).map(k => [k, { ok: 1, total: 1 }])) }

;(async () => {
  titre('1. Rendu')
  check('durée : 14 min 05 s', dureeTxt(845) === '14 min 05 s')
  check('durée : 45 s ; 20 min', dureeTxt(45) === '45 s' && dureeTxt(1200) === '20 min')
  check('jour de Paris : mercredi 16 décembre 2026', jourParis('2026-12-16T09:30:00+00:00') === 'mercredi 16 décembre 2026')
  check('jour de Paris : 23h30 UTC le 15 → mercredi 16 (heure de Paris)', jourParis('2026-12-15T23:30:00Z') === 'mercredi 16 décembre 2026')
  check('jour de Paris : 11 mars reste « 11 mars » (pas « 1er1 »)', jourParis('2027-03-11T10:00:00Z') === 'jeudi 11 mars 2027', jourParis('2027-03-11T10:00:00Z'))
  check('jour de Paris : 31 décembre 23h30 UTC → 1er janvier de l\'année suivante', jourParis('2026-12-31T23:30:00Z') === 'vendredi 1er janvier 2027', jourParis('2026-12-31T23:30:00Z'))
  check('date illisible : vide', jourParis('zzz') === '')
  let m = rendreEmailP1({ prenom: 'léa', nom: 'Martin', resultat: RES_7, lienDesabonnement: 'p@x.fr' })
  check('sujet', m.sujet === "Léa a passé l'examen blanc type Brevet (Partie 1) — ACADEMIKA", m.sujet)
  check('7/9 : « Objectif atteint » au moins 7 sur 9', m.html.includes('Objectif atteint</strong>&nbsp;: au moins 7 bonnes réponses sur&nbsp;9.'))
  check('score 7 / 9 bonnes réponses', m.html.includes('>7<span') && m.html.includes(' / 9</span>') && m.html.includes('bonnes réponses'))
  check('durée sur 20 min', m.html.includes('14 min 05 s sur 20 min'))
  check('date « le mercredi 16 décembre 2026 »', m.html.includes('le mercredi 16 décembre 2026'))
  check('par domaine : 3 / 4, 2 / 2, 2 / 3', m.html.includes('Nombres et calculs') && m.html.includes('3 / 4') && m.html.includes('Données, fonctions, algorithmique') && m.html.includes('2 / 3'))
  check('à revoir : Puissances · Algorithmique', m.html.includes('Puissances · Algorithmique'))
  check('aucun pourcentage, aucune mention, ni « réussi son examen », ni « acquis »', !/%|Excellent|Très bon|À retravailler|réussi son|acquis/i.test(m.html.replace(/<[^>]*>/g, ' ')))
  check('lien espace parent', m.html.includes('https://www.academika.fr/espace-parent.html'))
  check('lien de désabonnement encodé', m.html.includes('desabonner.html?email=p%40x.fr'))
  m = rendreEmailP1({ prenom: 'Léa', resultat: RES_5, lienDesabonnement: 'p@x.fr' })
  check('typographie : espace insécable avant chaque « : » du texte', !/ :/.test(m.html.replace(/<[^>]*>/g, '')))
  check('5/9 : « Objectif pas encore atteint »', m.html.includes('Objectif pas encore atteint</strong>&nbsp;: il faut au moins 7 bonnes réponses sur&nbsp;9.') && !m.html.includes('Objectif atteint<'))
  m = rendreEmailP1({ prenom: 'Léa', resultat: RES_9, lienDesabonnement: 'p@x.fr' })
  check('9/9 : pas de rubrique « À revoir »', !m.html.includes('À revoir'))
  m = rendreEmailP1({ prenom: '<b>x</b>', nom: '"><script>', resultat: { ...RES_7, temps_secondes: null }, lienDesabonnement: 'p@x.fr', test: true })
  check('prénom et nom échappés', !m.html.includes('<b>x') && !m.html.includes('<script>') && m.html.includes('&lt;b&gt;'))
  check('test : sujet [TEST] et bandeau', m.sujet.startsWith('[TEST] ') && m.html.includes('Email de test'))
  check('sans durée : ligne omise', !m.html.includes('sur 20 min'))
  m = rendreEmailP1({ prenom: '', resultat: { score: 3, total: 9, scores_themes: null, created_at: null } })
  check('données minimales : pas d\'exception, « Votre enfant »', m.sujet.startsWith('Votre enfant') && !m.html.includes('Par domaine'))

  titre('2. api/email.js, type brevet-blanc, epreuve partie1')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'email-p1-'))
  for (const d of ['api', 'lib', 'js']) fs.mkdirSync(path.join(tmp, d))
  for (const f of ['gating', 'auth-token', 'recap-journalier', 'bilan-email', 'garde-envoi', 'email-examen-p1']) fs.copyFileSync(path.join(RACINE, `lib/${f}.js`), path.join(tmp, `lib/${f}.js`))
  for (const f of ['niveaux', 'prenom', 'examen-repere']) fs.copyFileSync(path.join(RACINE, `js/${f}.js`), path.join(tmp, `js/${f}.js`))
  const src = fs.readFileSync(path.join(RACINE, 'api/email.js'), 'utf8')
  fs.writeFileSync(path.join(tmp, 'api/email.mjs'), "import { createRequire } from 'module'\nconst require = createRequire(import.meta.url)\n" + src)
  const { default: handler } = await import(pathToFileURL(path.join(tmp, 'api/email.mjs')).href)
  process.env.SUPABASE_SERVICE_KEY = 'service-test'
  process.env.RESEND_API_KEY = 'resend-test'

  const UID = 'aaaaaaaa-0000-4000-8000-000000000001'
  const AUTRE = 'bbbbbbbb-0000-4000-8000-000000000002'
  const TENT = '11111111-2222-4333-8444-555555555555'
  // Ordre des questions de l'examen : ALGO en Q1, PUIS en Q8 (ids 501 à 509).
  const POSEES = [501, 502, 503, 504, 505, 506, 507, 508, 509]
  const FAM = { 501: 'ALGO', 502: 'FRAC', 503: 'DEC', 504: 'EQ', 505: 'LONG', 506: 'ANGLE', 507: 'PROP', 508: 'PUIS', 509: 'FONC' }
  function faux({ lignes = [{ user_id: UID, tentative_id: TENT, epreuve: 'partie1', abandonne: false, questions_posees: POSEES, ...RES_7 }], profil = { email_parent: 'parent@x.fr', email_actif: true }, lectureOk = true, ordreOk = true } = {}) {
    const a = { resend: [], urls: [] }
    global.fetch = async (url, opts = {}) => {
      url = String(url); a.urls.push(url)
      const rep = (corps, ok = true, status = 200) => ({ ok, status, json: async () => corps, text: async () => JSON.stringify(corps) })
      if (url.includes('/auth/v1/user')) return rep({ id: UID })
      if (url.includes('/rest/v1/examens_blancs')) {
        if (!lectureOk) return rep({ message: 'x' }, false, 500)
        const q = new URL(url).searchParams
        const val = k => (q.get(k) || '').replace(/^eq\./, '')
        return rep(lignes.filter(l => l.tentative_id === val('tentative_id') && l.user_id === val('user_id') && l.epreuve === val('epreuve') && String(l.abandonne) === val('abandonne')))
      }
      if (url.includes('/rest/v1/examen_p1_questions')) {
        if (!ordreOk) return rep({ message: 'x' }, false, 500)
        const ids = (url.match(/id=in\.\(([0-9,]+)\)/) || [])[1]
        return rep(ids ? ids.split(',').map(Number).filter(id => FAM[id]).map(id => ({ id, famille: FAM[id] })) : [])
      }
      if (url.includes('/rest/v1/profils')) return rep(profil ? [profil] : [])
      if (url.includes('/rest/v1/email_rate_limit') || url.includes('/rest/v1/rpc')) return rep([])
      if (url.includes('api.resend.com')) { a.resend.push(JSON.parse(opts.body)); return rep({ id: 'r1' }) }
      return rep([])
    }
    return a
  }
  async function appel(corps) {
    let statut = 200, out = null
    const res = { setHeader() {}, status(c) { statut = c; return this }, json(b) { out = b; return this }, end() { return this } }
    const log = console.log, err = console.error
    console.log = () => {}; console.error = () => {}
    try { await handler({ method: 'POST', headers: { authorization: 'Bearer jeton' }, body: corps }, res) } finally { console.log = log; console.error = err }
    return { statut, out }
  }
  const corps = (x = {}) => ({ type: 'brevet-blanc', epreuve: 'partie1', tentative_id: TENT, prenom: 'Léa', nom: '', ...x })

  process.env.VERCEL_ENV = 'production'
  let a = faux(), r = await appel(corps())
  check('production : envoi au parent', r.statut === 200 && r.out.success && a.resend.length === 1 && a.resend[0].to === 'parent@x.fr', r)
  check('le score vient de examens_blancs (7/9), filtré par tentative, élève, épreuve, non abandonné',
    a.resend[0] && a.resend[0].html.includes('Objectif atteint') && a.urls.some(u => u.includes('examens_blancs') && u.includes('tentative_id=eq.' + TENT) && u.includes('user_id=eq.' + UID) && u.includes('epreuve=eq.partie1') && u.includes('abandonne=eq.false')))
  check('« À revoir » dans l\'ordre des questions : Algorithmique (Q1) avant Puissances (Q8)', a.resend[0] && a.resend[0].html.includes('Algorithmique · Puissances'))
  a = faux({ ordreOk: false }); r = await appel(corps())
  check('ordre illisible : l\'email part quand même, ordre habituel', a.resend.length === 1 && a.resend[0].html.includes('Puissances · Algorithmique'))
  a = faux({ lignes: [{ user_id: UID, tentative_id: TENT, epreuve: 'partie1', abandonne: false, questions_posees: null, ...RES_7 }] }); r = await appel(corps())
  check('questions posées absentes : ordre habituel, aucune lecture de examen_p1_questions', a.resend.length === 1 && a.resend[0].html.includes('Puissances · Algorithmique') && !a.urls.some(u => u.includes('examen_p1_questions')))
  a = faux(); r = await appel(corps({ score: 9, total: 9, scoresThemes: {}, tempsSecondes: 1 }))
  check('un score envoyé par le navigateur est ignoré', a.resend[0] && a.resend[0].html.includes('>7<span') && !a.resend[0].html.includes('>9<span'))
  a = faux({ lignes: [{ user_id: AUTRE, tentative_id: TENT, epreuve: 'partie1', abandonne: false, ...RES_7 }] }); r = await appel(corps())
  check('tentative d\'un autre élève : rien n\'est envoyé', r.out.success === false && r.out.raison === 'resultat-introuvable' && a.resend.length === 0, r)
  a = faux({ lignes: [{ user_id: UID, tentative_id: TENT, epreuve: 'complet', abandonne: false, ...RES_7 }] }); r = await appel(corps())
  check('tentative de l\'ancien examen : pas d\'email Partie 1', r.out.raison === 'resultat-introuvable' && a.resend.length === 0)
  a = faux({ lignes: [{ user_id: UID, tentative_id: TENT, epreuve: 'partie1', abandonne: true, ...RES_7 }] }); r = await appel(corps())
  check('tentative abandonnée : pas d\'email', r.out.raison === 'resultat-introuvable' && a.resend.length === 0)
  a = faux(); r = await appel(corps({ tentative_id: '1 or 1=1' }))
  check('tentative_id invalide : 400, aucune lecture', r.statut === 400 && !a.urls.some(u => u.includes('examens_blancs')))
  a = faux(); r = await appel(corps({ tentative_id: undefined }))
  check('tentative_id absent : 400', r.statut === 400)
  a = faux({ profil: { email_parent: 'parent@x.fr', email_actif: false } }); r = await appel(corps())
  check('parent désabonné : pas d\'envoi', r.out.raison === 'desabonne' && a.resend.length === 0)
  a = faux({ profil: null }); r = await appel(corps())
  check('pas de profil (compte prof) : pas d\'envoi', r.out.raison === 'pas-de-destinataire' && a.resend.length === 0)
  a = faux({ lectureOk: false }); r = await appel(corps())
  check('lecture du résultat en échec : 500, pas d\'envoi', r.statut === 500 && a.resend.length === 0)
  a = faux({ profil: null }); r = await appel(corps({ apercu: true }))
  check('aperçu : { sujet, html } sans envoi, même sans profil', r.out.apercu === true && r.out.html.includes('Objectif atteint') && a.resend.length === 0)

  process.env.VERCEL_ENV = 'preview'
  process.env.EMAIL_TEST_DESTINATAIRE = 'test@example.fr'
  a = faux(); r = await appel(corps())
  check('aperçu Vercel : envoi à l\'adresse de test seulement, sujet [TEST]', a.resend.length === 1 && a.resend[0].to === 'test@example.fr' && a.resend[0].subject.startsWith('[TEST]'))
  delete process.env.EMAIL_TEST_DESTINATAIRE
  a = faux(); r = await appel(corps())
  check('aperçu Vercel sans adresse de test : aucun envoi', r.out.raison === 'envoi-desactive' && a.resend.length === 0)

  process.env.VERCEL_ENV = 'production'
  a = faux(); r = await appel({ type: 'brevet-blanc', prenom: 'Léa', score: 13, total: 20, scoresThemes: { 'Nombres et calculs': { ok: 3, total: 5 } }, tempsSecondes: 1800 })
  check('ancien examen (sans epreuve) : email inchangé, sur 20', a.resend.length === 1 && a.resend[0].subject.includes('13/20') && !a.urls.some(u => u.includes('examens_blancs')))

  console.log(`\n${nb - ko}/${nb} contrôles réussis`)
  process.exit(ko ? 1 : 0)
})()
