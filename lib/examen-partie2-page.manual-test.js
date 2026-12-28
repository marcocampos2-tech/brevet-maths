// /lib/examen-partie2-page.manual-test.js
//
// Test manuel — `NODE_PATH=/opt/node-tools/node_modules node lib/examen-partie2-page.manual-test.js`
// (quelques minutes) — à relancer après toute modification de
// js/examen-partie2.js, css/examen-partie2.css, partie2.html, de la partie
// « Partie 2 » de api/examen.js ou de lib/examen-partie2.js.
//
// 1. Module (Node, sans navigateur), sur les 28 exercices tels qu'en base
//    (lib/examen-partie2-exercices.fixture.js) : les bonnes réponses chargées dans le module
//    remplissent tous les trous, aucune n'est signalée « non reconnue », la
//    liste envoyée au serveur est corrigée juste (tous les points) ; résultat
//    et correction s'affichent ; aucune note ni pourcentage.
// 2. Lecture côté page comparée à la lecture du serveur (expressions avec x).
// 3. Page (Chromium piloté par Playwright) : le VRAI partie2.html et le VRAI
//    api/examen.js, avec un faux Supabase en mémoire. Compte prof : les 28
//    exercices lancés par leur code, TOUTES les réponses saisies par les vrais
//    boutons et champs (choix, nombre et ±, fraction, clavier des expressions,
//    cases de Pythagore et de rapport, étiquettes), rendus, toutes
//    questions justes. Puis : trous vides et réponses fausses (fenêtre « Rendre ton
//    exercice ? », résultat sans verdict, correction), reprise après rechargement,
//    chrono dépassé, compte élève refusé, redirection depuis examen.html.
// 4. Rédaction guidée (exercice d'essai lib/examen-partie2-essai.fixture.js) :
//    morceaux de propriété (dont un avec apostrophe) et série, calcul construit
//    (message « Calcul non reconnu », ⌫, « Effacer tout »), sin au lieu de cos,
//    Thalès et Pythagore avec valeurs, développement non réduit ; rendu
//    5 / 5, « 5 questions justes ».
//
// Avec CAPTURES=<dossier>, enregistre des captures d'écran à 390 px.

const fs = require('fs')
const os = require('os')
const path = require('path')
const { pathToFileURL } = require('url')

const RACINE = path.join(__dirname, '..')
const ORIGINE = 'http://localhost:4175'
const P2 = require('./examen-partie2.js')
const PAGE = require('../js/examen-partie2.js')

let ko = 0, nb = 0
const check = (nom, ok, info) => { nb++; if (!ok) { ko++; console.log(' ÉCHEC ' + nom + (info !== undefined ? ' — ' + JSON.stringify(info).slice(0, 400) : '')) } else if (process.env.VERBEUX) console.log('  ok   ' + nom) }
const titre = t => console.log('\n── ' + t + ' ──')

const EXOS = require(path.join(RACINE, 'lib', 'examen-partie2-exercices.fixture.js'))(RACINE).map((e, i) => ({ ...e, id: 100 + i }))

// ── Bonnes réponses (même construction que lib/examen-partie2.manual-test.js) ──
function etiquettesDe(exo, pid, n) { return exo.sujet.parties.find(p => p.id === pid).trous.find(t => t.n === n).saisie.etiquettes }
function enEtiquettes(texte, etiquettes) {
  const tri = etiquettes.slice().sort((a, b) => b.length - a.length)
  const out = []
  let s = texte.replace(/\s/g, '')
  while (s.length) {
    const e = tri.find(x => s.startsWith(x))
    if (e) { out.push(e); s = s.slice(e.length); continue }
    if (/^\d/.test(s) && etiquettes.includes(s[0])) { out.push(s[0]); s = s.slice(1); continue }
    throw new Error('étiquette introuvable pour ' + s)
  }
  return out
}
function reponseAffichee(exo, pid, n) { return exo.corrections.parties.find(p => p.id === pid).trous.find(t => t.n === n).reponse }
function bonneSaisie(exo, partie, trou, i = 0) {
  switch (trou.type) {
    case 'choix': return trou.bon || trou.bons[0]
    case 'etiquettes': return trou.mode === 'suite' ? trou.acceptes[0].slice() : enEtiquettes(reponseAffichee(exo, partie.id, trou.n), etiquettesDe(exo, partie.id, trou.n))
    case 'nombre': return trou.acceptes[i] ?? trou.acceptes[0]
    case 'lecture': return trou.attendu
    case 'fraction': { const [n, d] = trou.attendu.split('/'); return { num: n.trim(), den: d.trim() } }
    case 'expression': return trou.acceptes[i] ?? trou.acceptes[0]
    case 'pythagore': return { hyp: trou.hyp, cotes: trou.cotes.slice() }
    case 'rapport': {
      // Fraction qui dépend d'un choix (G1 Q4 : cos, sin ou tan) : celle du premier bon choix.
      const a = trou.attendu || trou.acceptes_si.find(c => { const ch = partie.trous.find(t => t.n === c.si.trou); return c.si.valeur === (ch.bon || ch.bons[0]) }).attendu
      return { num: a[0], den: a[1] }
    }
    case 'formule': return enEtiquettes(trou.attendu, etiquettesDe(exo, partie.id, trou.n))
    case 'decomposition': return enEtiquettes(trou.facteurs.join('×'), etiquettesDe(exo, partie.id, trou.n))
  }
}
function listeJuste(exo) {
  const out = []
  for (const p of exo.reponses.parties) {
    const vals = {}
    for (const t of p.trous) vals[t.n] = bonneSaisie(exo, p, t)
    for (const g of p.groupes) {
      if (g.type !== 'interchangeables') continue
      const t0 = p.trous.find(t => t.n === g.trous[0])
      const distinctes = []
      for (const a of t0.acceptes) {
        const k = t0.type === 'expression' ? P2.polynome(P2.analyserExpression(a)).map(r => r.n + '/' + r.d).join() : String(P2.lireNombre(a).valeur.n) + '/' + P2.lireNombre(a).valeur.d
        if (!distinctes.some(v => v.k === k)) distinctes.push({ k, a })
      }
      g.trous.forEach((n, i) => { vals[n] = distinctes[i].a })
    }
    for (const t of p.trous) out.push({ partie: p.id, n: t.n, valeur: vals[t.n] })
  }
  return out
}

// ═════════════════ 1. Module ═════════════════
function testsModule() {
  titre('1. Module : les 28 exercices, bonnes réponses chargées puis corrigées par le serveur')
  let trous = 0
  for (const exo of EXOS) {
    const sujet = P2.sujetPourClient(exo, 'graine-test')
    const liste = listeJuste(exo)
    trous += liste.length
    PAGE.init(sujet, liste, {})
    check(`${exo.code} : aucun trou vide`, PAGE.incomplets().length === 0, PAGE.incomplets())
    check(`${exo.code} : aucune réponse « non reconnue »`, PAGE.nonReconnus().length === 0, PAGE.nonReconnus())
    const h = PAGE.htmlExercice()
    check(`${exo.code} : chaque partie affiche « Ta rédaction, à relire »`, (h.match(/Ta rédaction, à relire<\/div>/g) || []).length === sujet.parties.length)
    check(`${exo.code} : aucun trou vide ni illisible à l'écran`, !/p2-trou-vide|p2-trou-illisible/.test(h))
    check(`${exo.code} : aucun ∠ laissé tel quel`, !h.includes('∠'))
    const envoyee = JSON.parse(JSON.stringify(PAGE.liste()))
    check(`${exo.code} : liste envoyée = liste chargée`, JSON.stringify(envoyee) === JSON.stringify(liste))
    const r = P2.corrigerExercice(exo, P2.saisiesDepuisListe(envoyee, exo))
    check(`${exo.code} : corrigé ${r.max} / ${r.max} par le serveur`, r.points === r.max && r.reussi, r.parties.flatMap(p => p.trous.filter(t => t.etat !== 'juste').map(t => p.id + '·' + t.n + ':' + t.etat)))
    const res = PAGE.htmlResultat({ correction: P2.correctionPourClient(exo, r), tempsSecondes: 1500, dureeConseillee: 2100 })
    check(`${exo.code} : résultat sans verdict, toutes les lignes vertes, toutes les questions justes`, !/réussi|insuffisant|objectif/i.test(res) && res.includes('Exercice ' + exo.code + ' · ') && res.includes('>' + sujet.parties.length + (sujet.parties.length > 1 ? ' questions justes' : ' question juste') + '<') && !/p2-fait-(mi|ko)/.test(res) && (res.match(/p2-r-ok/g) || []).length === sujet.parties.length && !/p2-r-(mi|ko)/.test(res))
    check(`${exo.code} : résultat sans note, sans pourcentage, sans « acquis »`, !/%|\/ ?20|sur 20|note|acquis/i.test(res.replace(/<[^>]+>/g, ' ')))
    const cor = PAGE.htmlCorrection()
    check(`${exo.code} : correction, une carte par partie, aucun trou rouge`, (cor.match(/class="card p2-cor"/g) || []).length === sujet.parties.length && !cor.includes('p2-cor-faux'))
  }
  check('428 trous au total', trous === 428, trous)

  titre('Ergonomie (maquettes V_*) : un mot dans chaque trou vide, titres sans modèle, consigne en deux temps')
  let sansMot = 0, titresModele = 0
  for (const exo of EXOS) {
    const sujet = P2.sujetPourClient(exo, 'g')
    PAGE.init(sujet, [], {})
    PAGE.fermer()
    const h = PAGE.htmlExercice()
    const nTrous = sujet.parties.reduce((a, p) => a + p.trous.length, 0)
    if ((h.match(/class="p2-mot"/g) || []).length !== nTrous) sansMot++
    for (const p of sujet.parties) for (const t of p.trous) if (/□/.test(PAGE._lecture.titreCourt(t))) titresModele++
    check(`${exo.code} : plus d'encadré « Comment répondre »`, !h.includes('Comment répondre'))
  }
  check('chaque trou vide des 28 exercices affiche son mot', sansMot === 0, sansMot)
  check('aucun titre de panneau ne montre le modèle (□)', titresModele === 0, titresModele)
  {
    const g4 = EXOS.find(e => e.code === 'G4'), sujet = P2.sujetPourClient(g4, 'g')
    PAGE.init(sujet, [], {}); PAGE.fermer()
    const h = PAGE.htmlExercice()
    check('G4 Q1 : « propriété », « égalité », « égalité », « nombre »', /① <span class="p2-mot">propriété/.test(h) && /② <span class="p2-mot">égalité/.test(h) && /③ <span class="p2-mot">égalité/.test(h) && /④ <span class="p2-mot">nombre/.test(h))
    check('G4 Q4a : contexte en texte normal, question « a. » en gras à part', /<p class="p2-contexte">4\. La droite/.test(h) && /<p class="p2-consigne">a\. Quelle fraction/.test(h))
    const p1 = sujet.parties[0], t3 = p1.trous[3]
    check('unité lue après le trou : « cm »', PAGE._lecture.uniteApres(p1, 4) === 'cm')
    check('« 12 cm » → message sur l\'unité', PAGE._lecture.messageNombre(p1, t3, '12 cm') === 'Écris seulement le nombre : « cm » est déjà écrit après le trou.')
    check('« = 12 » → message sur le signe', PAGE._lecture.messageNombre(p1, t3, '= 12') === 'Écris seulement le nombre, sans « = ».')
    check('« ① ou ② » : « ou » n\'est pas une unité', EXOS.every(e => e.sujet.parties.every(p => p.trous.every(t => !/^(ou|et|x|par)$/.test(PAGE._lecture.uniteApres(p, t.n))))))
  }

  titre('Résultat partiel : demi-points, faits sous le score, aucun verdict')
  const g7 = EXOS.find(e => e.code === 'G7')
  const l = listeJuste(g7)
  const p0 = g7.reponses.parties.find(p => p.bareme === 'mixte' && p.trous.some(t => t.role === 'resultat'))
  const tr = p0.trous.find(t => t.role === 'resultat')
  const faux = l.map(e => e.partie === p0.id && e.n === tr.n ? { ...e, valeur: tr.type === 'choix' ? 'c9' : '987654' } : e).filter(e => !(e.partie === g7.reponses.parties[0].id && e.partie !== p0.id))
  PAGE.init(P2.sujetPourClient(g7, 'g'), faux, {})
  const r = P2.corrigerExercice(g7, P2.saisiesDepuisListe(PAGE.liste(), g7))
  const res = PAGE.htmlResultat({ correction: P2.correctionPourClient(g7, r), tempsSecondes: 2400, dureeConseillee: 2100 })
  check('ligne en demi-point (orange) et « raisonnement ✓ · résultat ✕ »', res.includes('p2-r-mi') && res.includes('raisonnement ✓ · résultat ✕'))
  check('durée au-delà des 35 min signalée', res.includes('40 min (35 min conseillées)'))
  check('faits sous le score : justes, à moitié, à revoir, cohérents avec les lignes', (() => {
    const n = c => (res.match(new RegExp('p2-r-' + c, 'g')) || []).length
    const lu = c => { const m = res.match(new RegExp('p2-fait-' + c + '">(\\d+)')); return m ? Number(m[1]) : 0 }
    return lu('ok') === n('ok') && lu('mi') === n('mi') && lu('ko') === n('ko') && n('mi') > 0
  })())
  check('aucun verdict ni objectif (option C)', !/réussi|insuffisant|objectif|p2-repere/i.test(res) && PAGE.objectif === undefined)
  {
    PAGE.init(P2.sujetPourClient(g7, 'g'), [], {})
    const r0 = P2.corrigerExercice(g7, P2.saisiesDepuisListe([], g7)); r0.points = 0.5; r0.reussi = false
    const h0 = PAGE.htmlResultat({ correction: P2.correctionPourClient(g7, r0), tempsSecondes: 300, dureeConseillee: 2100 })
    check('score en décimal : « 0,5 / N », jamais « ½ / N »', h0.includes('>0,5 / ' + r0.max + '<') && !h0.includes('½ / '))
    check('aucune croix ✗ (remplacée par ✕)', !h0.includes('✗') && h0.includes('✕'))
  }
  check('points : ½ et virgule', PAGE.points(0.5) === '½' && PAGE.points(2.5) === '2,5' && PAGE.points(3) === '3')
}

// ═════════════════ 2. Lecture des expressions ═════════════════
function testsLecture() {
  titre('2. Lecture des expressions : page et serveur d\'accord')
  const cas = new Set(['x²-5x', 'x4', '1x', 'x+-5', ',', '3(x+1)', '-x²+5x', '(x', '2x(x-3)', 'x²', '−x² + 5x', 'x(5−x)', '()', 'x++1', '2,5x', '0,5x²', '1,0x', '01x', '(x+1)(x-1)', 'x²²', '3x²−2x+1', '+x', '-(x+1)', '2(x)', 'xx', 'x(x)', '7', '12x', '2x^2', 'x 2', '(x+1', 'x+1)', '5−', '', 'x²+', '3(', '(2x+3)²', 'x×2'])
  for (const e of EXOS) for (const p of e.reponses.parties) for (const t of p.trous) if (t.type === 'expression') t.acceptes.forEach(a => cas.add(a))
  let n = 0
  for (const s of cas) {
    n++
    const page = PAGE._lecture.expressionLisible(s), serveur = !!P2.analyserExpression(s)
    check(`« ${s} » : page ${page}, serveur ${serveur}`, page === serveur)
  }
  check('au moins 40 écritures comparées', n >= 40, n)
  const N = PAGE._lecture.nombreLisible
  check('nombres : 40,2 · −3 · 3/4 lisibles ; 2,5,3 · 3/0 · x illisibles', N('40,2') && N('−3') && N('3/4') && !N('2,5,3') && !N('3/0') && !N('x'))

  titre('Calculs et fractions comme sur papier (retours du 24/12/2026)')
  const M = PAGE._lecture.enMaths, NB = '\u00a0'
  const sans = h => h.replace(/<[^>]*>/g, '')
  const eq = M('x = 0 ou x − 5 = 0')
  check('« x − 5 » insécable, coupure permise seulement après « = »', eq === 'x' + NB + '= 0 ou x' + NB + '−' + NB + '5' + NB + '= 0', JSON.stringify(eq))
  check('« 2 × 3 + 1 ÷ 4 » : aucun espace sécable', !/ /.test(M('2 × 3 + 1 ÷ 4')))
  const th = M('BM / BA = BN / BC = MN / AC')
  check('« BM / BA = BN / BC = MN / AC » : 3 fractions en hauteur', (th.match(/class="p2-frac"/g) || []).length === 3 && sans(th).replace(/\s/g, '') === 'BMBA=BNBC=MNAC', sans(th))
  const ng = M('x = −6/9')
  check('« −6/9 » : signe devant la barre', ng.includes('p2-frac-signe">−<') && ng.includes('p2-frac-num">6<') && ng.includes('p2-frac-den">9<'))
  check('unités intactes : 15 km/h, 10,5 g/cm³', !M('15 km/h et 10,5 g/cm³').includes('p2-frac'))
  check('balises intactes : seul le texte est transformé', M('<div class="a b">3 / 4</div>').startsWith('<div class="a b">') && M('<div class="a b">3 / 4</div>').includes('p2-frac'))
  const arc = M('arctan(1,5 / 2,55) ≈ 30,5°')
  check('« arctan(1,5 / 2,55) » : la fraction reste avec sa parenthèse', /^<span class="p2-insec">arctan\(<span class="p2-frac">.*<\/span>\)<\/span>/.test(arc), arc)
  check('« 1,5 / 2,55 » : virgules gardées', arc.includes('p2-frac-num">1,5<') && arc.includes('p2-frac-den">2,55<'))
}

// ═════════════════ 3. Page ═════════════════
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url')
const SUB = '11111111-2222-3333-4444-555555555555'
const JETON = `x.${b64({ sub: SUB })}.y`

function preparerHandler() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'examen-p2-page-'))
  fs.mkdirSync(path.join(tmp, 'api')); fs.mkdirSync(path.join(tmp, 'lib'))
  for (const f of ['questions-vues.js', 'tirage-familles.js', 'examen-score.js', 'auth-eleve.js', 'auth-token.js', 'gating.js', 'examen-partie1.js', 'examen-partie2.js']) fs.copyFileSync(path.join(RACINE, 'lib', f), path.join(tmp, 'lib', f))
  fs.copyFileSync(path.join(RACINE, 'api/examen.js'), path.join(tmp, 'api/examen.mjs'))
  return tmp
}

function filtrer(url, lignes) {
  const st = url.match(/statut=(eq|in)\.\(?([a-z,]+)\)?/)
  if (st) { const ok = st[2].split(','); lignes = lignes.filter(q => ok.includes(q.statut)) }
  const id = url.match(/[?&]id=eq\.(\d+)/)
  if (id) lignes = lignes.filter(q => q.id === Number(id[1]))
  const code = url.match(/code=eq\.([A-Z0-9]+)/)
  if (code) lignes = lignes.filter(q => q.code === code[1])
  const sel = (url.match(/select=([^&]*)/) || [])[1]
  if (sel && sel !== '*') { const c = decodeURIComponent(sel).split(','); lignes = lignes.map(q => Object.fromEntries(c.filter(k => k in q).map(k => [k, q[k]]))) }
  return JSON.parse(JSON.stringify(lignes))
}
function installerFetchServeur(db) {
  global.fetch = async (url, opts = {}) => {
    const method = opts.method || 'GET'
    if (url.includes('/auth/v1/admin/users/')) return { ok: true, json: async () => ({ id: SUB, app_metadata: db.prof ? { role: 'prof' } : {} }) }
    if (url.includes('/auth/v1/user')) return { ok: true, json: async () => ({ id: SUB, email: 'e@test.fr', app_metadata: db.prof ? { role: 'prof' } : {} }) }
    if (url.includes('questions_vues')) {
      const src = (url.match(/source=eq\.([a-z_0-9]+)/) || [])[1]
      if (method === 'GET') return { ok: true, json: async () => db.vues.filter(v => v.source === src).map(v => ({ question_id: v.question_id })) }
      if (method === 'DELETE') { db.vues = db.vues.filter(v => v.source !== src); return { ok: true, text: async () => '' } }
      JSON.parse(opts.body).forEach(v => db.vues.push(v))
      return { ok: true, text: async () => '' }
    }
    if (url.includes('/rest/v1/profils')) return { ok: true, json: async () => (db.prof ? [] : [{ email_parent: 'p@test.fr', plan_actif: false }]) }
    if (url.includes('examen_p2_exercices')) return { ok: true, json: async () => filtrer(url, db.exos) }
    if (url.includes('examen_p1_questions')) return { ok: true, json: async () => [] }
    if (url.includes('examens_progression')) {
      const tent = (url.match(/tentative_id=eq\.([^&]+)/) || [])[1]
      if (method === 'POST') { db.prog = JSON.parse(opts.body); return { ok: true, status: 201, text: async () => '' } }
      if (method === 'GET') return { ok: true, json: async () => (db.prog && (!tent || db.prog.tentative_id === tent) ? [JSON.parse(JSON.stringify(db.prog))] : []) }
      if (method === 'PATCH') {
        const gte = (url.match(/heure_fin=gte\.([^&]+)/) || [])[1]
        const ok = db.prog && (!tent || db.prog.tentative_id === tent) && (!gte || Date.parse(db.prog.heure_fin) >= Date.parse(decodeURIComponent(gte)))
        if (ok) db.prog = { ...db.prog, ...JSON.parse(opts.body) }
        return { ok: true, json: async () => (ok ? [{ tentative_id: db.prog.tentative_id }] : []), text: async () => '' }
      }
      if (method === 'DELETE') { db.prog = null; return { ok: true, text: async () => '' } }
    }
    if (url.includes('examens_blancs')) {
      const corps = JSON.parse(opts.body)
      if (method === 'PATCH') return { ok: true, json: async () => [] }
      const ex = db.blancs.find(b => b.tentative_id === corps.tentative_id)
      if (ex) Object.assign(ex, corps); else db.blancs.push(corps)
      return { ok: true, text: async () => '' }
    }
    return { ok: true, json: async () => [] }
  }
}

function supabaseStub(prof) {
  return `
window.supabase = { createClient: function () {
  function chaine() {
    const c = {}
    ;['select', 'eq', 'limit', 'order', 'in', 'gte'].forEach(function (m) { c[m] = function () { return c } })
    c.then = function (ok, ko) { return Promise.resolve({ data: [{ prenom_affiche: 'Lea', email_parent: 'p@x.fr', plan_actif: false }], error: null }).then(ok, ko) }
    return c
  }
  return {
    auth: {
      getSession: async function () { return { data: { session: { access_token: '${JETON}', user: { id: '${SUB}', email: 'e@x.fr', user_metadata: { prenom: 'Lea' }, app_metadata: ${prof ? "{ role: 'prof' }" : '{}'} } } } } },
      onAuthStateChange: function () { return {} },
      refreshSession: async function () { return { data: { session: { access_token: '${JETON}' } }, error: null } },
      signOut: async function () { return { error: null } }
    },
    from: chaine
  }
} }`
}

async function ouvrir(browser, handler, db, { prof = true, page: chemin = '/partie2.html', attendre = '#main-area h1, .p2-enonce, .p2-repere' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  const appels = [], erreurs = []
  page.on('pageerror', e => erreurs.push(e.message))
  await page.route('**/*', async route => {
    const req = route.request(), url = req.url()
    if (url.includes('supabase-js')) return route.fulfill({ status: 200, contentType: 'application/javascript', body: supabaseStub(prof) })
    if (url.endsWith('/api/examen') && req.method() === 'POST') {
      const corps = JSON.parse(req.postData() || '{}')
      appels.push(corps)
      installerFetchServeur(db)
      let out = null, statut = 200
      const res = { setHeader() {}, status(c) { statut = c; return this }, json(b) { out = b; return this }, end() {} }
      const log = console.log, err = console.error
      console.log = () => {}; console.error = () => {}
      try { await handler({ method: 'POST', body: corps }, res) } finally { console.log = log; console.error = err }
      return route.fulfill({ status: statut, contentType: 'application/json', body: JSON.stringify(out) })
    }
    if (url.startsWith(ORIGINE + '/')) {
      const chemin2 = decodeURIComponent(new URL(url).pathname).slice(1)
      const fichier = path.join(RACINE, chemin2)
      if (fs.existsSync(fichier) && fs.statSync(fichier).isFile()) {
        const type = { html: 'text/html', js: 'application/javascript', css: 'text/css', svg: 'image/svg+xml' }[path.extname(fichier).slice(1)] || 'application/octet-stream'
        return route.fulfill({ status: 200, contentType: type, body: fs.readFileSync(fichier) })
      }
      return route.fulfill({ status: 404, body: '' })
    }
    return route.fulfill({ status: 200, contentType: 'text/plain', body: '' })
  })
  await page.goto(ORIGINE + chemin)
  if (attendre) await page.waitForSelector(attendre)
  return { page, ctx, appels, erreurs }
}

// Saisit la valeur v (format du serveur) dans le trou (pid, n) par les vrais
// boutons et champs. sujetTrou = trou tel que reçu par la page.
async function saisirTrou(page, pid, n, sujetTrou, v) {
  const id = `#p2-trou-${pid}-${n}`
  const ouvert = await page.locator(id).evaluate(el => el.classList.contains('p2-trou-ouvert'))
  if (!ouvert) await page.locator(id).click()
  const pan = page.locator('#p2-panneau')
  const bouton = nom => pan.getByRole('button', { name: nom, exact: true })
  switch (sujetTrou.saisie.type) {
    case 'choix': {
      const k = sujetTrou.saisie.choix.findIndex(c => c.id === v)
      await pan.locator('button.p2-choix').nth(k).click()
      return
    }
    case 'nombre': {
      const s = String(v)
      if (s.startsWith('-') && sujetTrou.saisie.signe) { await pan.locator('#p2-champ').fill(s.slice(1)); await bouton('Changer le signe').click() }
      else await pan.locator('#p2-champ').fill(s)
      break
    }
    case 'fraction':
      await pan.getByLabel('Numérateur').fill(String(v.num))
      await pan.getByLabel('Dénominateur').fill(String(v.den))
      break
    case 'expression': {
      const s = String(v).replace(/\s/g, '').replace(/-/g, '−')
      for (const c of s) await (c === '²' ? bouton('Au carré') : bouton(c)).click()
      break
    }
    case 'pythagore': case 'rapport': {
      // Un segment se nomme dans les deux sens : on touche l'étiquette proposée.
      const seg = x => /^[A-Z]{2}$/.test(x) ? x.split('').sort().join('') : x
      const vals = sujetTrou.saisie.type === 'pythagore' ? [v.hyp, v.cotes[0], v.cotes[1]] : [v.num, v.den]
      for (const s of vals) {
        const e = sujetTrou.saisie.etiquettes.find(x => seg(x) === seg(s))
        await pan.locator('.p2-choix-grille').getByRole('button', { name: e, exact: true }).click()
      }
      break
    }
    case 'formule': case 'decomposition':
      for (const s of v) await pan.locator('.p2-choix-grille').getByRole('button', { name: s, exact: true }).click()
      break
    case 'etiquettes': {
      // Étiquette par son texte exact ; en mode « suite », le premier morceau
      // encore libre (une valeur peut être deux fois dans une série).
      const sel = sujetTrou.saisie.mode === 'calcul' ? '.p2-choix-grille button' : 'button.p2-morceau:enabled'
      for (const s of v) await pan.locator(sel).filter({ hasText: new RegExp('^' + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') }).first().click()
      break
    }
  }
  await pan.locator('button.p2-ok').click()
}

async function attendre(cond, ms = 4000) { for (let t = 0; t < ms / 50; t++) { if (cond()) return true; await new Promise(r => setTimeout(r, 50)) } return cond() }

async function testsPage() {
  let chromium
  try { ({ chromium } = require('playwright')) } catch (e) { console.log('playwright introuvable (NODE_PATH=/opt/node-tools/node_modules ?)'); process.exit(2) }
  const tmp = preparerHandler()
  process.env.SUPABASE_SERVICE_KEY = 'service-test'
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-test'
  const { default: handler } = await import(pathToFileURL(path.join(tmp, 'api/examen.mjs')).href)
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  const captures = process.env.CAPTURES
  const capture = async (page, nom) => { if (captures) await page.screenshot({ path: path.join(captures, nom + '.png'), fullPage: true }) }

  titre('3. Page, compte prof : intro')
  const db = { exos: EXOS, prof: true, prog: null, blancs: [], vues: [] }
  const o = await ouvrir(browser, handler, db)
  let txt = await o.page.locator('#main-area').innerText()
  check('intro : Partie 2 · Un exercice, 35 min conseillées', txt.includes('Partie 2 · Un exercice') && txt.includes('35 min'))
  check('intro : cadre prof avec les 28 codes', (await o.page.locator('#choix-code option').count()) === 29)
  check('intro : aucune note', !/sur 20|\/ ?20|note/i.test(txt))
  await capture(o.page, '1-intro')

  titre('Les 28 exercices, toutes les réponses saisies par les boutons et les champs')
  const saisiesVues = new Set()
  for (const exo of EXOS) {
    await o.page.selectOption('#choix-code', exo.code)
    await o.page.getByRole('button', { name: 'Commencer · le chrono démarre' }).click()
    await o.page.waitForSelector('.p2-enonce')
    const dem = o.appels.filter(a => a.action === 'demarrer').pop()
    check(`${exo.code} : demarrer partie2_exo avec le code`, dem.epreuve === 'partie2_exo' && dem.code === exo.code)
    const sujet = await o.page.evaluate(() => exercice)
    check(`${exo.code} : la page ne reçoit aucune réponse`, !/"(bon|bons|acceptes|acceptes_si|attendu|facteurs|resultats|valeurs|operations|termes|hyp|cotes)"/.test(JSON.stringify(sujet)))
    const justes = listeJuste(exo)
    for (const e of justes) {
      const st = sujet.parties.find(p => p.id === e.partie).trous.find(t => t.n === e.n)
      saisiesVues.add(st.saisie.type)
      try { await saisirTrou(o.page, e.partie, e.n, st, e.valeur) } catch (err) { check(`${exo.code} Q${e.partie} trou ${e.n} (${st.saisie.type}) : saisie possible`, false, err.message.split('\n')[0]) }
    }
    const etat = await o.page.evaluate(() => ({ vides: ExamenP2.incomplets().length, illisibles: ExamenP2.nonReconnus().length, relire: document.querySelectorAll('.p2-relire').length }))
    check(`${exo.code} : tous les trous remplis et lisibles, « Ta rédaction, à relire » partout`, etat.vides === 0 && etat.illisibles === 0 && etat.relire === sujet.parties.length, etat)
    if (exo.code === 'G1') await capture(o.page, '2-exercice-rempli')
    await o.page.evaluate(() => ExamenP2.fermer && (ExamenP2.fermer(), window.dispatchEvent(new Event('resize'))))
    const largE = await o.page.evaluate(() => ({ w: document.documentElement.scrollWidth, trop: [...document.querySelectorAll('#main-area *')].filter(e => e.getBoundingClientRect().right > 390).slice(-3).map(e => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().right) + ' : ' + e.textContent.slice(0, 70)) }))
    check(`${exo.code} : exercice rempli dans la largeur du téléphone (390 px)`, largE.w <= 390 && !largE.trop.length, largE)
    await attendre(() => db.prog && Array.isArray(db.prog.reponses) && db.prog.reponses.length === justes.length)
    check(`${exo.code} : progression enregistrée (${justes.length} trous)`, db.prog && db.prog.reponses && db.prog.reponses.length === justes.length, db.prog && db.prog.reponses && db.prog.reponses.length)
    await o.page.getByRole('button', { name: 'Rendre mon exercice', exact: true }).first().click()
    const dlg = await o.page.locator('.p2-boite').innerText()
    check(`${exo.code} : fenêtre de remise sans trou vide`, !/vide/.test(dlg))
    await o.page.locator('.p2-boite').getByRole('button', { name: 'Rendre mon exercice', exact: true }).click()
    await o.page.waitForSelector('.p2-score')
    txt = await o.page.locator('#main-area').innerText()
    const max = exo.reponses.parties.length
    check(`${exo.code} : ${max} / ${max} points, sans verdict, code et thème en tête`, !/réussi|insuffisant/i.test(txt) && txt.includes(`${max} / ${max}`) && txt.includes(`Exercice ${exo.code} · ${exo.theme}`), txt.slice(0, 200))
    const b = db.blancs.find(x => x.tentative_id === dem.tentative_id || x.epreuve === 'partie2_exo' && x.questions_posees && x.questions_posees[0] === exo.id)
    check(`${exo.code} : examens_blancs, score ${max}`, b && Number(b.score) === max && b.epreuve === 'partie2_exo', b && b.score)
    if (exo.code === 'G1') await capture(o.page, '3-resultat-reussi')
    // Correction en largeur téléphone (390 px) : rien ne dépasse, sinon le
    // téléphone dézoome toute la page (constat du 24/12/2026 sur F4).
    await o.page.getByRole('button', { name: 'Voir la correction' }).click()
    await o.page.waitForSelector('.p2-cor')
    const larg = await o.page.evaluate(() => ({ w: document.documentElement.scrollWidth, trop: [...document.querySelectorAll('#main-area *')].filter(e => e.getBoundingClientRect().right > 390).slice(-3).map(e => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().right) + ' : ' + e.textContent.slice(0, 70)) }))
    check(`${exo.code} : correction dans la largeur du téléphone (390 px)`, larg.w <= 390 && !larg.trop.length, larg)
    await o.page.getByRole('button', { name: '← Retour au résultat' }).first().click()
    await o.page.waitForSelector('.p2-score')
    await o.page.getByRole('button', { name: 'Un autre exercice' }).click()
    await o.page.waitForSelector('#choix-code')
  }
  check('les 9 types de saisie ont été utilisés', saisiesVues.size === 9, [...saisiesVues])
  check('aucune erreur JavaScript', o.erreurs.length === 0, o.erreurs)

  titre('Corrections avec toutes les bonnes réponses affichées, en largeur téléphone')
  for (const exo of EXOS) {
    await o.page.selectOption('#choix-code', exo.code)
    await o.page.getByRole('button', { name: 'Commencer · le chrono démarre' }).click()
    await o.page.waitForSelector('.p2-enonce')
    await o.page.getByRole('button', { name: 'Rendre mon exercice', exact: true }).first().click()
    await o.page.getByRole('button', { name: 'Rendre mon exercice quand même' }).click()
    await o.page.waitForSelector('.p2-score')
    await o.page.getByRole('button', { name: 'Voir la correction' }).click()
    await o.page.waitForSelector('.p2-cor')
    const larg = await o.page.evaluate(() => ({ w: document.documentElement.scrollWidth, trop: [...document.querySelectorAll('#main-area *')].filter(e => e.getBoundingClientRect().right > 390).slice(-3).map(e => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().right) + ' : ' + e.textContent.slice(0, 70)) }))
    check(`${exo.code} : correction (trous vides) dans la largeur du téléphone`, larg.w <= 390 && !larg.trop.length, larg)
    await o.page.getByRole('button', { name: '← Retour au résultat' }).first().click()
    await o.page.waitForSelector('.p2-score')
    await o.page.getByRole('button', { name: 'Un autre exercice' }).click()
    await o.page.waitForSelector('#choix-code')
  }

  titre('Trous vides et réponses fausses')
  const g7 = EXOS.find(e => e.code === 'G7')
  await o.page.selectOption('#choix-code', 'G7')
  await o.page.getByRole('button', { name: 'Commencer · le chrono démarre' }).click()
  await o.page.waitForSelector('.p2-enonce')
  let sujet = await o.page.evaluate(() => exercice)
  const justes = listeJuste(g7)
  const p1 = sujet.parties[0], p2 = sujet.parties[1]
  // Q1 : tout juste ; Q2 : un trou faux ; le reste vide.
  for (const e of justes.filter(e => e.partie === p1.id)) await saisirTrou(o.page, e.partie, e.n, p1.trous.find(t => t.n === e.n), e.valeur)
  const e2 = justes.filter(e => e.partie === p2.id)
  for (const e of e2.slice(0, -1)) await saisirTrou(o.page, e.partie, e.n, p2.trous.find(t => t.n === e.n), e.valeur)
  const dernier = e2[e2.length - 1], tDernier = p2.trous.find(t => t.n === dernier.n)
  const faux = tDernier.saisie.type === 'choix' ? tDernier.saisie.choix.find(c => c.id !== dernier.valeur).id : '987654'
  await saisirTrou(o.page, dernier.partie, dernier.n, tDernier, faux)
  await o.page.getByRole('button', { name: 'Rendre mon exercice', exact: true }).first().click()
  const dlg = await o.page.locator('.p2-boite').innerText()
  check('fenêtre : trous vides listés par question', /trous? vides?/.test(dlg) && dlg.includes('Q' + sujet.parties[2].id), dlg)
  check('fenêtre : « Rendre mon exercice quand même »', dlg.includes('quand même'))
  await capture(o.page, '4-fenetre-rendre')
  // Une étiquette mène au trou vide et ferme la fenêtre.
  await o.page.locator('.p2-boite .p2-etiquette').first().click()
  check('étiquette : fenêtre fermée, trou ouvert', (await o.page.locator('.p2-boite').count()) === 0 && (await o.page.locator('.p2-trou-ouvert').count()) === 1)
  await o.page.getByRole('button', { name: 'Rendre mon exercice', exact: true }).first().click()
  await o.page.getByRole('button', { name: 'Rendre mon exercice quand même' }).click()
  await o.page.waitForSelector('.p2-score')
  txt = await o.page.locator('#main-area').innerText()
  check('résultat sans verdict ni objectif, faits « à revoir » affichés', !/réussi|insuffisant|objectif/i.test(txt) && /\d+ à revoir/.test(txt), txt.slice(0, 200))
  check('« À revoir » présent', txt.includes('À revoir'))
  check('aucune note ni pourcentage', !/%|sur 20|\/ ?20|note/i.test(txt))
  await capture(o.page, '5-resultat-partiel')
  await o.page.locator('.p2-revoir').first().click()
  await o.page.waitForSelector('.p2-cor')
  txt = await o.page.locator('#main-area').innerText()
  check('correction : « La bonne réponse pour »', txt.includes('La bonne réponse pour'))
  check('correction : trous vides signalés', /était vide|étaient vides/.test(txt))
  check('correction : trous en rouge et en vert', (await o.page.locator('.p2-cor-faux').count()) > 0 && (await o.page.locator('.p2-cor-juste').count()) > 0)
  await capture(o.page, '6-correction')
  await o.page.getByRole('button', { name: '← Retour au résultat' }).first().click()
  await o.page.waitForSelector('.p2-score')

  titre('Reprise après rechargement')
  await o.page.getByRole('button', { name: 'Un autre exercice' }).click()
  await o.page.selectOption('#choix-code', 'C1')
  await o.page.getByRole('button', { name: 'Commencer · le chrono démarre' }).click()
  await o.page.waitForSelector('.p2-enonce')
  sujet = await o.page.evaluate(() => exercice)
  const c1 = listeJuste(EXOS.find(e => e.code === 'C1'))
  for (const e of c1.slice(0, 3)) await saisirTrou(o.page, e.partie, e.n, sujet.parties.find(p => p.id === e.partie).trous.find(t => t.n === e.n), e.valeur)
  await attendre(() => db.prog && db.prog.reponses && db.prog.reponses.length === 3)
  await o.page.reload()
  await o.page.waitForSelector('.p2-enonce')
  const repris = await o.page.evaluate(() => ({ n: ExamenP2.liste().length, code: exercice.parties.map(p => p.id).join() }))
  check('reprise : 3 réponses retrouvées, même exercice', repris.n === 3 && repris.code === sujet.parties.map(p => p.id).join(), repris)
  check('reprise : chrono affiché', /⏱ \d\d:\d\d/.test(await o.page.locator('#chrono').innerText()))

  titre('Chrono : 35 minutes dépassées, pas de rendu automatique')
  await o.page.evaluate(() => { debutMs -= 35.5 * 60000; alertes = {}; tic() })
  const ch = await o.page.locator('#chrono').innerText()
  check('chrono « Temps dépassé : +1 min » en orange', ch.includes('Temps dépassé : +1 min') && await o.page.locator('#chrono.p2-depasse').count() === 1, ch)
  check('rappel au milieu de l\'écran', (await o.page.locator('#alerte-temps.show').innerText()).includes('35 minutes conseillées'))
  check('toujours en cours : rien n\'est rendu', (await o.page.locator('.p2-enonce').count()) === 1 && !(await o.page.locator('.p2-repere').count()))
  await capture(o.page, '7-temps-depasse')
  await o.ctx.close()

  titre('Ergonomie de la saisie, comme un élève (G4, F4)')
  {
    const x = await ouvrir(browser, handler, { exos: EXOS, prof: true, prog: null, blancs: [], vues: [] })
    const pg = x.page
    await pg.selectOption('#choix-code', 'G4')
    await pg.getByRole('button', { name: 'Commencer · le chrono démarre' }).click()
    await pg.waitForSelector('.p2-enonce')
    check('G4 : le trou ① ouvert affiche « propriété » et les morceaux de la propriété', (await pg.locator('#p2-trou-1-1').innerText()).includes('propriété') && (await pg.locator('#p2-panneau button.p2-morceau').count()) === 5)
    // Pythagore : titre sans modèle
    await pg.locator('#p2-trou-1-2').click()
    const tp = await pg.locator('#p2-panneau').innerText()
    check('Pythagore : « L\'égalité à construire » sans le modèle, aide « plus grand côté »', tp.includes('L\'égalité à construire') && !tp.includes('□²') && tp.includes('Commence par le plus grand côté'))
    // Nombre avec unité : refusé, message, le trou reste ouvert et vide
    await pg.locator('#p2-trou-1-4').click()
    check('nombre : aide sur l\'unité', (await pg.locator('#p2-panneau').innerText()).includes('l\'unité est déjà écrite après le trou'))
    await pg.locator('#p2-champ').fill('12 cm')
    await pg.locator('#p2-panneau .p2-ok').click()
    check('« 12 cm » + OK : refusé avec « « cm » est déjà écrit après le trou »', (await pg.locator('#p2-panneau .p2-non-reconnu').innerText()).includes('« cm » est déjà écrit après le trou'))
    check('« 12 cm » : le trou reste ouvert et vide, la saisie reste dans le champ', (await pg.locator('#p2-trou-1-4.p2-trou-ouvert').count()) === 1 && (await pg.evaluate(() => ExamenP2.liste().length)) === 0 && (await pg.locator('#p2-champ').inputValue()) === '12 cm')
    await pg.locator('#p2-champ').fill('= 12'); await pg.locator('#p2-panneau .p2-ok').click()
    check('« = 12 » : « sans « = » »', (await pg.locator('#p2-panneau .p2-non-reconnu').innerText()).includes('sans « = »'))
    await pg.locator('#p2-champ').fill('12'); await pg.locator('#p2-panneau .p2-ok').click()
    check('« 12 » : accepté, plus de message', (await pg.locator('#p2-trou-1-4').innerText()).includes('12') && (await pg.locator('.p2-non-reconnu').count()) === 0)
    await pg.locator('#p2-trou-1-4').scrollIntoViewIfNeeded(); await capture(pg, '8-nombre-ok')
    // Fraction : « 1/3 » tapé en haut se range ; case vide refusée
    await pg.locator('#p2-trou-4a-1').click()
    await pg.getByLabel('Numérateur').pressSequentially('1/')
    check('« 1/ » tapé en haut : le curseur passe dans le dénominateur', (await pg.evaluate(() => document.activeElement.getAttribute('aria-label'))) === 'Dénominateur' && (await pg.getByLabel('Numérateur').inputValue()) === '1')
    await pg.locator('#p2-panneau .p2-ok').click()
    check('OK sans dénominateur : « Écris aussi le dénominateur. »', (await pg.locator('#p2-panneau .p2-non-reconnu').innerText()).includes('Écris aussi le dénominateur.'))
    await pg.getByLabel('Numérateur').fill('1/3')
    check('« 1/3 » collé en haut : 1 en haut, 3 en bas', (await pg.getByLabel('Numérateur').inputValue()) === '1' && (await pg.getByLabel('Dénominateur').inputValue()) === '3')
    await pg.locator('#p2-trou-4a-1').scrollIntoViewIfNeeded(); await capture(pg, '9-fraction')
    await pg.getByLabel('Dénominateur').press('Enter')
    check('Entrée : fraction 1/3 enregistrée', JSON.stringify((await pg.evaluate(() => ExamenP2.liste())).find(e => e.partie === '4a')) === JSON.stringify({ partie: '4a', n: 1, valeur: { num: '1', den: '3' } }))
    await pg.locator('#p2-trou-4a-1').click()
    await pg.getByLabel('Numérateur').press('Enter')
    check('Entrée dans le numérateur : passe au dénominateur', (await pg.evaluate(() => document.activeElement.getAttribute('aria-label'))) === 'Dénominateur')
    // Expression : clavier en rangées et clavier physique
    await pg.goto(ORIGINE + '/partie2.html'); await pg.waitForSelector('.p2-enonce')
    await pg.evaluate(() => appelApi({ action: 'enregistrer', epreuve: 'partie2_exo', tentative_id: tentativeId, reponses: [], abandon: true }))
    await pg.goto(ORIGINE + '/partie2.html'); await pg.waitForSelector('#choix-code')
    await pg.selectOption('#choix-code', 'F4')
    await pg.getByRole('button', { name: 'Commencer · le chrono démarre' }).click()
    await pg.waitForSelector('.p2-enonce')
    const sf = await pg.evaluate(() => exercice)
    const pe = sf.parties.find(p => p.trous.some(t => t.saisie.type === 'expression' && t.saisie.exposant)), te = pe.trous.find(t => t.saisie.type === 'expression')
    await pg.locator(`#p2-trou-${pe.id}-${te.n}`).click()
    const rang = await pg.locator('#p2-panneau .p2-clavier > *').evaluateAll(l => l.map(e => e.textContent))
    check('clavier en rangées : x □² ⌫ / 7 8 9 ( ) / 4 5 6 + − / 1 2 3 0 ,', rang.join(' ') === 'x □² ⌫   7 8 9 ( ) 4 5 6 + − 1 2 3 0 ,', rang.join(' '))
    await pg.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {})
    await pg.locator(`#p2-trou-${pe.id}-${te.n}`).click()
    await pg.keyboard.type('-x^2+5x')
    check('clavier physique : « -x^2+5x » → −x² + 5x', (await pg.locator('#p2-panneau .p2-expr').innerText()).replace(/\s/g, '') === '−x²+5x', await pg.locator('#p2-panneau .p2-expr').innerText())
    await pg.keyboard.press('Backspace'); await pg.keyboard.type('x'); await pg.keyboard.press('Enter')
    check('Retour arrière puis Entrée : expression enregistrée', (await pg.evaluate(() => ExamenP2.liste())).some(e => e.valeur === '−x²+5x'))
    await capture(pg, '10-expression')
    // Retours du 24/12/2026 : fraction comme en Partie 1 (F4 Q1b)
    await pg.locator('#p2-trou-1b-2').click()
    const panF = await pg.locator('#p2-panneau').innerText()
    check('fraction : plus d\'exemple « 1/3 » dans l\'aide, le bouton ± expliqué', !panF.includes('1/3') && panF.includes('Le bouton ± met le signe « − » devant la fraction'), panF)
    check('fraction : pavé de chiffres pour les deux cases', (await pg.getByLabel('Numérateur').getAttribute('inputmode')) === 'numeric' && (await pg.getByLabel('Dénominateur').getAttribute('inputmode')) === 'numeric')
    await pg.getByLabel('Numérateur').fill('2'); await pg.getByLabel('Dénominateur').fill('3')
    await pg.locator('#p2-panneau').getByRole('button', { name: 'Changer le signe' }).click()
    check('± : « − » devant la barre, « 2 » seul dans la case', (await pg.locator('#p2-panneau .p2-frac-signe-saisie').innerText()) === '−' && (await pg.getByLabel('Numérateur').inputValue()) === '2')
    await pg.locator('#p2-trou-1b-2').scrollIntoViewIfNeeded(); await capture(pg, '11-fraction-signe')
    check('panneau de fraction avec ± et « − » : dans la largeur du téléphone', (await pg.evaluate(() => document.documentElement.scrollWidth)) <= 390, await pg.evaluate(() => document.documentElement.scrollWidth))
    await pg.locator('#p2-panneau .p2-ok').click()
    check('fraction −2/3 enregistrée', JSON.stringify((await pg.evaluate(() => ExamenP2.liste())).find(e => e.partie === '1b' && e.n === 2)) === JSON.stringify({ partie: '1b', n: 2, valeur: { num: '-2', den: '3' } }))
    check('trou rempli : fraction en hauteur, « − » devant la barre', (await pg.locator('#p2-trou-1b-2 .p2-frac .p2-frac-signe').count()) === 1 && (await pg.locator('#p2-trou-1b-2 .p2-frac-num').innerText()) === '2' && (await pg.locator('#p2-trou-1b-2 .p2-frac-den').innerText()) === '3')
    await pg.locator('#p2-trou-1b-2').click()
    await pg.getByLabel('Numérateur').fill('-5')
    check('« -5 » tapé au clavier : le signe passe devant la barre', (await pg.getByLabel('Numérateur').inputValue()) === '5' && (await pg.locator('#p2-panneau .p2-frac-signe-saisie').innerText()) === '−')
    // F4 Q3a : rappel de f ; F4 Q4 : l'équation-produit, puis « la propriété » + choix
    const q3a = (await pg.locator('#p2-partie-3a .p2-redaction').innerText()).replace(/\u00a0/g, ' ')
    check('F4 Q3a : « f(x) = (x + 3)² − 2x. » en première ligne', q3a.trim().startsWith('f(x) = (x + 3)² − 2x.'), q3a)
    const q4 = (await pg.locator('#p2-partie-4 .p2-redaction').innerText()).replace(/\u00a0/g, ' ')
    check('F4 Q4 : « L\'équation f(x) = g(x) s\'écrit donc ① = 0. » puis « D\'après la propriété ② »', q4.includes("L'équation f(x) = g(x) s'écrit donc ① = 0.") && q4.includes("D'après la propriété"), q4)
    await pg.locator('#p2-trou-4-2').click()
    const choixPN = await pg.locator('#p2-panneau button.p2-choix').evaluateAll(l => l.map(e => e.textContent).sort())
    check('F4 Q4 ② : un choix (du produit nul, de la somme nulle, de Pythagore)', JSON.stringify(choixPN) === JSON.stringify(['de Pythagore', 'de la somme nulle', 'du produit nul']), choixPN)
    check('aucune erreur JavaScript (ergonomie)', x.erreurs.length === 0, x.erreurs)
    await x.ctx.close()
  }

  titre('Retours du 24/12/2026 : crayon, arctan, Q5c, fractions et point dans la correction (G6, G1)')
  {
    const x = await ouvrir(browser, handler, { exos: EXOS, prof: true, prog: null, blancs: [], vues: [] })
    const pg = x.page
    check('intro : « Prends ton crayon, une feuille de brouillon et ta calculatrice. » mis en avant', (await pg.locator('.p2-crayon').innerText()).includes('Prends ton crayon, une feuille de brouillon et ta calculatrice.'))
    await capture(pg, '12-intro-crayon')
    await pg.selectOption('#choix-code', 'G6')
    await pg.getByRole('button', { name: 'Commencer · le chrono démarre' }).click()
    await pg.waitForSelector('.p2-enonce')
    check('sous l\'énoncé : « Crayon, brouillon et calculatrice »', (await pg.locator('.p2-enonce .p2-crayon-court').innerText()).includes('Crayon, brouillon et calculatrice'))
    const q1 = (await pg.locator('#p2-partie-1 .p2-redaction').innerText()).replace(/\s/g, '')
    check('G6 Q1 vide : « Avec la calculatrice : … = arc①(③). »', q1.includes('Aveclacalculatrice') && q1.includes('arc①(③).'), q1)
    const q5c = (await pg.locator('#p2-partie-5c').innerText()).replace(/\u00a0/g, ' ')
    check('G6 Q5c : « Combien coûte, au minimum, le sable nécessaire pour remplir le bac ? »', q5c.includes('Combien coûte, au minimum, le sable nécessaire pour remplir le bac ?') && !q5c.includes('Quel est le coût minimal'))
    const g6 = EXOS.find(e => e.code === 'G6'), sg6 = await pg.evaluate(() => exercice)
    for (const e of listeJuste(g6)) await saisirTrou(pg, e.partie, e.n, sg6.parties.find(p => p.id === e.partie).trous.find(t => t.n === e.n), e.valeur)
    const arc = pg.locator('#p2-partie-1 .p2-redaction .p2-ligne').filter({ hasText: 'Avec la calculatrice' })
    check('G6 Q1 remplie : « arctan » et la fraction 1,5 / 2,55 en hauteur', (await arc.innerText()).replace(/\s/g, '').includes('arctan') && (await arc.locator('.p2-frac').count()) === 1 && (await arc.locator('.p2-frac-num').innerText()) === '1,5')
    check('G6 Q4 : l\'égalité de Thalès en hauteur (5 fractions dans les trous)', (await pg.locator('#p2-partie-4 .p2-redaction .p2-trou .p2-frac').count()) === 5)
    await pg.locator('#p2-partie-1').scrollIntoViewIfNeeded(); await capture(pg, '13-g6-q1-rempli')
    await pg.locator('#p2-partie-4').scrollIntoViewIfNeeded(); await capture(pg, '14-g6-q4-thales')
    await pg.getByRole('button', { name: 'Rendre mon exercice', exact: true }).first().click()
    await pg.locator('.p2-boite').getByRole('button', { name: 'Rendre mon exercice', exact: true }).click()
    await pg.waitForSelector('.p2-score')
    await pg.getByRole('button', { name: 'Voir la correction' }).click()
    await pg.waitForSelector('.p2-cor')
    const colle3 = pg.locator('#p2-cor-3 .p2-redaction-cor .p2-colle').filter({ has: pg.locator('.p2-cor-flux') })
    check('correction G6 Q3 : le point final collé à la propriété', (await colle3.count()) === 1 && (await colle3.innerText()).trim().endsWith('.'))
    const lignes3 = await pg.locator('#p2-cor-3 .p2-redaction-cor .p2-ligne').evaluateAll(l => l.map(e => e.innerText.trim()))
    check('correction G6 Q3 : aucune ligne réduite à « . »', !lignes3.some(l => l === '.'), lignes3)
    check('correction G6 Q1 : « arctan » et les fractions en hauteur dans la rédaction attendue', (await pg.locator('#p2-cor-1 .p2-attendue').innerText()).includes('arctan') && (await pg.locator('#p2-cor-1 .p2-attendue .p2-frac').count()) >= 3)
    check('correction G6 Q1 : « DE / DF » en hauteur dans l\'explication', (await pg.locator('#p2-cor-1 .explication .p2-frac').count()) >= 1)
    check('correction G6 Q4 : calcul insécable « 0,9 × 0,8 ÷ 1,5 »', (await pg.locator('#p2-cor-4 .p2-attendue').innerText()).includes('0,9\u00a0×\u00a00,8\u00a0÷\u00a01,5'))
    await pg.locator('#p2-cor-1').scrollIntoViewIfNeeded(); await capture(pg, '15-correction-g6-q1')
    await pg.locator('#p2-cor-3').scrollIntoViewIfNeeded(); await capture(pg, '16-correction-g6-q3')
    // G1 Q4 : la ligne arc reprend le choix de l'élève (cos, sin ou tan)
    await pg.getByRole('button', { name: '← Retour au résultat' }).first().click()
    await pg.getByRole('button', { name: 'Un autre exercice' }).click()
    await pg.selectOption('#choix-code', 'G1')
    await pg.getByRole('button', { name: 'Commencer · le chrono démarre' }).click()
    await pg.waitForSelector('.p2-enonce')
    const g1 = EXOS.find(e => e.code === 'G1'), sg1 = await pg.evaluate(() => exercice)
    for (const e of listeJuste(g1).filter(e => e.partie === '4')) await saisirTrou(pg, e.partie, e.n, sg1.parties.find(p => p.id === '4').trous.find(t => t.n === e.n), e.valeur)
    const choix2 = sg1.parties.find(p => p.id === '4').trous.find(t => t.n === 2).saisie.choix
    const pris = (await pg.evaluate(() => ExamenP2.liste())).find(e => e.partie === '4' && e.n === 2).valeur
    const fct = choix2.find(c => c.id === pris).texte
    const arc1 = (await pg.locator('#p2-partie-4 .p2-redaction .p2-ligne').filter({ hasText: 'Avec la calculatrice' }).innerText()).replace(/\s/g, '')
    check(`G1 Q4 : « arc${fct}( … ) » d'après le choix de l'élève`, arc1.includes('arc' + fct), arc1)
    await pg.goto(ORIGINE + '/partie2.html'); await pg.waitForSelector('.p2-enonce')
    await pg.evaluate(() => appelApi({ action: 'enregistrer', epreuve: 'partie2_exo', tentative_id: tentativeId, reponses: [], abandon: true }))
    await pg.goto(ORIGINE + '/partie2.html'); await pg.waitForSelector('#choix-code')
    await pg.selectOption('#choix-code', 'G2')
    await pg.getByRole('button', { name: 'Commencer · le chrono démarre' }).click()
    await pg.waitForSelector('.p2-enonce')
    const g2 = (await pg.locator('#p2-partie-3 .p2-redaction').innerText()).replace(/\s/g, '')
    check('G2 Q3 : « Avec la calculatrice : … = arc①(③). » avant « Donc l\'angle … mesure ④ ° »', g2.includes('Aveclacalculatrice') && g2.includes('arc①(③).') && g2.indexOf('arc①') < g2.indexOf('mesure④'), g2)
    check('aucune erreur JavaScript (retours)', x.erreurs.length === 0, x.erreurs)
    await x.ctx.close()
  }

  titre('« Revoir l\'énoncé » et 2e lot de retours (24/12/2026)')
  {
    const x = await ouvrir(browser, handler, { exos: EXOS, prof: true, prog: null, blancs: [], vues: [] })
    const pg = x.page
    const lancer = async code => {
      if (!(await pg.locator('#choix-code').count())) {
        await pg.evaluate(() => appelApi({ action: 'enregistrer', epreuve: 'partie2_exo', tentative_id: tentativeId, reponses: [], abandon: true }))
        await pg.goto(ORIGINE + '/partie2.html'); await pg.waitForSelector('#choix-code')
      }
      await pg.selectOption('#choix-code', code)
      await pg.getByRole('button', { name: 'Commencer · le chrono démarre' }).click()
      await pg.waitForSelector('.p2-enonce')
      return pg.evaluate(() => exercice)
    }
    // Le bouton : à partir de la 2e question, jamais dans un exercice sans énoncé.
    const compte = {}
    for (const code of ['G6', 'G8', 'S4', 'F4']) {
      const sj = await lancer(code)
      const ids = await pg.locator('.p2-revoir').evaluateAll(l => l.map(e => e.id))
      compte[code] = ids.length
      const attendu = ['G8', 'S4'].includes(code) ? [] : sj.parties.slice(1).map(p => 'p2-revoir-' + p.id)
      check(`${code} : « Revoir l'énoncé » ${attendu.length ? 'sous les questions 2 à ' + sj.parties.length : 'absent (énoncé sans donnée)'}`, JSON.stringify(ids) === JSON.stringify(attendu), ids)
      if (code === 'F4') break
    }
    // F4 Q5 : la feuille par-dessus la question, trou ouvert et place gardés
    await pg.locator('#p2-trou-5-3').click()
    await pg.locator('#p2-revoir-5').scrollIntoViewIfNeeded()
    const avant = await pg.evaluate(() => ({ y: window.scrollY, ouvert: JSON.stringify(ExamenP2.etat().ouvert) }))
    const chrono1 = await pg.locator('#chrono').innerText().catch(() => '')
    await pg.locator('#p2-revoir-5').click()
    await pg.waitForSelector('#p2-feuille')
    const fe = await pg.evaluate(() => {
      const f = document.querySelector('#p2-feuille .p2-feuille'), r = f.getBoundingClientRect()
      const td = [...f.querySelectorAll('td')].find(t => t.textContent.trim() === '−3')
      return { titre: f.querySelector('.p2-feuille-titre').textContent, tableau: !!f.querySelector('table'), fx: f.textContent.includes('f(x) = (x + 3)² − 2x') || f.textContent.replace(/\s/g, '').includes('f(x)=(x+3)²−2x'),
        bas: Math.round(r.bottom) === window.innerHeight, haut: r.top > 0, w: document.documentElement.scrollWidth, focus: document.activeElement && document.activeElement.textContent,
        centre: td && getComputedStyle(td).textAlign, taille: td && getComputedStyle(td).fontSize, role: f.getAttribute('role') }
    })
    check('feuille : « Énoncé de l\'exercice », f et g et le tableau de Paul', fe.titre === 'Énoncé de l\'exercice' && fe.tableau && fe.fx, fe)
    check('feuille : posée en bas de l\'écran, sous la question, dans la largeur du téléphone', fe.bas && fe.haut && fe.w <= 390, fe)
    check('feuille : dialogue, le bouton « Revenir à la question » prend le focus', fe.role === 'dialog' && fe.focus === 'Revenir à la question', fe)
    check('F4 : cases du tableau réparées (centrées, 13 px)', fe.centre === 'center' && fe.taille === '13px', fe)
    await capture(pg, '17-revoir-enonce')
    if (captures) await pg.screenshot({ path: path.join(captures, '17b-revoir-enonce-ecran.png') })
    await pg.keyboard.type('7')
    check('feuille ouverte : le clavier n\'écrit rien dans le trou caché', JSON.stringify((await pg.evaluate(() => ExamenP2.liste())).filter(e => e.partie === '5')) === '[]')
    await pg.waitForTimeout(1200)
    const chrono2 = await pg.locator('#chrono').innerText().catch(() => '')
    check('feuille ouverte : le chrono continue', !chrono1 || chrono1 !== chrono2, [chrono1, chrono2])
    await pg.getByRole('button', { name: 'Revenir à la question' }).click()
    const apres = await pg.evaluate(() => ({ y: window.scrollY, ouvert: JSON.stringify(ExamenP2.etat().ouvert), feuille: !!document.getElementById('p2-feuille'), focus: document.activeElement && document.activeElement.id, defil: document.body.classList.contains('p2-sans-defil') }))
    check('« Revenir à la question » : feuille fermée, même place, même trou ouvert, focus sur le bouton', !apres.feuille && Math.abs(apres.y - avant.y) < 2 && apres.ouvert === avant.ouvert && apres.focus === 'p2-revoir-5' && !apres.defil, { avant, apres })
    await pg.locator('#p2-revoir-5').click(); await pg.waitForSelector('#p2-feuille')
    await pg.mouse.click(195, 40)
    check('toucher la zone grisée ferme la feuille', !(await pg.locator('#p2-feuille').count()))
    await pg.locator('#p2-revoir-5').click(); await pg.waitForSelector('#p2-feuille')
    await pg.keyboard.press('Escape')
    check('Échap ferme la feuille', !(await pg.locator('#p2-feuille').count()))
    // F4 Q5 réécrite
    const q5 = (await pg.locator('#p2-partie-5 .p2-redaction').innerText()).replace(/\u00a0/g, ' ')
    check('F4 Q5 : « Nombre de solutions trouvées par Paul avec son tableau » puis « par le calcul (question 4) »', q5.includes('Nombre de solutions trouvées par Paul avec son tableau : ①') && q5.includes('Nombre de solutions trouvées par le calcul (question 4) : ②') && q5.includes('Dans le tableau de Paul, x va de') && !q5.includes('solution(s)'), q5)
    // C1 Q3 : la méthode en choix
    await lancer('C1')
    await pg.locator('#p2-trou-3-2').click()
    const dd = await pg.locator('#p2-panneau button.p2-choix').evaluateAll(l => l.map(e => e.textContent).sort())
    check('C1 Q3 ② : choix « la simple / la double distributivité / une identité remarquable »', JSON.stringify(dd) === JSON.stringify(['la double distributivité', 'la simple distributivité', 'une identité remarquable']), dd)
    await pg.getByRole('button', { name: 'Rendre mon exercice', exact: true }).first().click()
    await pg.getByRole('button', { name: 'Rendre mon exercice quand même' }).click()
    await pg.waitForSelector('.p2-score')
    await pg.getByRole('button', { name: 'Voir la correction' }).click()
    await pg.waitForSelector('.p2-cor')
    check('correction : aucun bouton « Revoir l\'énoncé »', !(await pg.locator('.p2-revoir').count()))
    check('aucune erreur JavaScript (énoncé)', x.erreurs.length === 0, x.erreurs)
    await x.ctx.close()
  }

  titre('4. Rédaction guidée : exercice d\'essai')
  {
    const ESSAI = require('./examen-partie2-essai.fixture.js')
    const PROP = ['si deux droites', 'sont perpendiculaires', "à une même droite d'un plan,", 'alors elles', 'sont parallèles']
    const dbG = { exos: [ESSAI], prof: true, prog: null, blancs: [], vues: [] }
    const x = await ouvrir(browser, handler, dbG)
    const pg = x.page
    await pg.getByRole('button', { name: 'Commencer · le chrono démarre' }).click()
    await pg.waitForSelector('.p2-enonce')
    const sj = await pg.evaluate(() => exercice)
    const st = (pid, n) => sj.parties.find(p => p.id === pid).trous.find(t => t.n === n)
    check('essai : la page ne reçoit aucune réponse', !/"(bon|bons|acceptes|acceptes_si|valeurs|operations|termes|doit_contenir|egal_a|attendu)"/.test(JSON.stringify(sj)))
    check('essai : mots dans les trous vides (propriété, série, calcul)', (await pg.locator('#p2-trou-1-1').innerText()).includes('propriété') && (await pg.locator('#p2-trou-1-2').innerText()).includes('série') && (await pg.locator('#p2-trou-2-1').innerText()).includes('calcul'))
    // Propriété : morceaux posés un à un, morceau pris grisé
    const pan = pg.locator('#p2-panneau')
    check('propriété : aide « Un morceau ne sert qu\'une fois »', (await pan.innerText()).includes('Un morceau ne sert qu\'une fois'))
    await pan.locator('button.p2-morceau').filter({ hasText: /^si deux droites$/ }).click()
    check('morceau posé : grisé et désactivé', (await pan.locator('button.p2-morceau[disabled]').filter({ hasText: /^si deux droites$/ }).count()) === 1)
    await pan.locator('button.p2-morceau').filter({ hasText: /^sont sécantes$/ }).click()
    await pan.getByRole('button', { name: 'Retirer la dernière étiquette' }).click()
    check('⌫ : le dernier morceau revient', (await pan.locator('button.p2-morceau:enabled').filter({ hasText: /^sont sécantes$/ }).count()) === 1)
    await pan.getByRole('button', { name: 'Effacer tout' }).click()
    check('« Effacer tout » : zone vide', (await pg.evaluate(() => ExamenP2.liste().length)) === 0)
    await capture(pg, '11-propriete')
    const largeur = await pg.evaluate(() => { const p = document.getElementById('p2-panneau'); return [...p.querySelectorAll('button')].every(b => b.getBoundingClientRect().right <= p.getBoundingClientRect().right + 1) })
    check('propriété : aucun morceau ne dépasse du panneau à 390 px', largeur)
    await saisirTrou(pg, '1', 1, st('1', 1), PROP)
    await saisirTrou(pg, '1', 2, st('1', 2), ['10', '15', '16', '16', '20'])
    // Calcul : écriture mal formée signalée
    await pg.locator('#p2-trou-2-2').click()
    await pan.locator('.p2-choix-grille button').filter({ hasText: /^126$/ }).click()
    await pan.locator('.p2-choix-grille button').filter({ hasText: /^12$/ }).click()
    check('calcul : « 126 12 » → « Calcul non reconnu »', (await pan.innerText()).includes('Calcul non reconnu'))
    await pan.getByRole('button', { name: 'Effacer tout' }).click()
    await saisirTrou(pg, '2', 1, st('2', 1), ['0', '×', '2', '+', '1', '×', '6', '+', '2', '×', '8', '+', '3', '×', '5', '+', '4', '×', '4'])
    await saisirTrou(pg, '2', 2, st('2', 2), ['210', '÷', '12'])
    await saisirTrou(pg, '2', 3, st('2', 3), '17,5')
    await saisirTrou(pg, '3', 1, st('3', 1), 'c2')
    await saisirTrou(pg, '3', 2, st('3', 2), { num: 'AC', den: 'BC' })
    await saisirTrou(pg, '3', 3, st('3', 3), { num: '8', den: '10' })
    await saisirTrou(pg, '3', 4, st('3', 4), '53')
    await saisirTrou(pg, '4', 1, st('4', 1), { num: '6', den: '8' })
    await saisirTrou(pg, '4', 2, st('4', 2), { num: 'MN', den: '10' })
    await saisirTrou(pg, '4', 3, st('4', 3), '7,5')
    await saisirTrou(pg, '5', 1, st('5', 1), { hyp: '20', cotes: ['DE', '16'] })
    await saisirTrou(pg, '5', 2, st('5', 2), '3x − 3 + x² − x')
    const et = await pg.evaluate(() => ({ vides: ExamenP2.incomplets().length, illisibles: ExamenP2.nonReconnus().length, relire: [...document.querySelectorAll('.p2-relire')].map(e => e.innerText.replace(/\u00a0/g, ' ')).join(' | ') }))
    check('essai : tout rempli et lisible', et.vides === 0 && et.illisibles === 0, et)
    check('« Ta rédaction, à relire » : la propriété en phrase', et.relire.includes("si deux droites sont perpendiculaires à une même droite d'un plan, alors elles sont parallèles"), et.relire.slice(0, 300))
    check('« Ta rédaction, à relire » : le calcul en une ligne', et.relire.includes('210 ÷ 12 = 17,5'), et.relire.slice(0, 600))
    await capture(pg, '12-essai-rempli')
    await pg.getByRole('button', { name: 'Rendre mon exercice', exact: true }).first().click()
    await pg.locator('.p2-boite').getByRole('button', { name: 'Rendre mon exercice', exact: true }).click()
    await pg.waitForSelector('.p2-score')
    const tr = await pg.locator('#main-area').innerText()
    check('essai : 5 / 5, 5 questions justes (sin, 210 ÷ 12, Thalès 6 / 8, termes dans un autre ordre)', tr.includes('5 questions justes') && tr.includes('5 / 5'), tr.slice(0, 300))
    check('aucune erreur JavaScript (rédaction guidée)', x.erreurs.length === 0, x.erreurs)
    await x.ctx.close()
  }

  titre('Compte élève : refusé tant que la Partie 2 n\'est pas ouverte')
  const dbE = { exos: EXOS, prof: false, prog: null, blancs: [], vues: [] }
  const e = await ouvrir(browser, handler, dbE, { prof: false })
  check('élève : pas de cadre prof', (await e.page.locator('#choix-code').count()) === 0)
  await e.page.getByRole('button', { name: 'Commencer · le chrono démarre' }).click()
  await e.page.waitForSelector('text=Bientôt disponible')
  check('élève : « Bientôt disponible », aucune ligne de progression', dbE.prog === null)
  await e.ctx.close()

  titre('examen.html renvoie vers partie2.html quand un exercice est en cours')
  const dbR = { exos: EXOS, prof: true, prog: null, blancs: [], vues: [] }
  const r = await ouvrir(browser, handler, dbR)
  await r.page.selectOption('#choix-code', 'G1')
  await r.page.getByRole('button', { name: 'Commencer · le chrono démarre' }).click()
  await r.page.waitForSelector('.p2-enonce')
  await r.page.goto(ORIGINE + '/examen.html')
  await r.page.waitForURL('**/partie2.html')
  await r.page.waitForSelector('.p2-enonce')
  check('redirection depuis examen.html, exercice repris', true)
  await r.ctx.close()

  titre('quiz.html : entrée de menu réservée au compte prof')
  const quiz = fs.readFileSync(path.join(RACINE, 'quiz.html'), 'utf8')
  check('entrée « Partie 2 · Un exercice » masquée par défaut', /id="banniere-partie2" href="partie2.html" style="display:none"/.test(quiz))
  check('affichée seulement pour app_metadata.role === prof', /role==='prof'\)\{const b2=document\.getElementById\('banniere-partie2'\)/.test(quiz))

  await browser.close()
}

;(async () => {
  testsModule()
  testsLecture()
  if (!process.env.SANS_NAVIGATEUR) await testsPage()
  console.log(`\n${nb - ko} / ${nb} contrôles réussis`)
  process.exit(ko ? 1 : 0)
})()
