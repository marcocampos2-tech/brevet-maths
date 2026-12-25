// /lib/examen-partie1-page.manual-test.js
//
// Test manuel — `NODE_PATH=/opt/node-tools/node_modules node lib/examen-partie1-page.manual-test.js`
// (environ 1 min) — à relancer après toute modification de js/examen-partie1.js,
// css/examen-partie1.css, de la partie « Partie 1 » de examen.html ou de
// api/examen.js.
//
// 1. Module (Node, sans navigateur) : pour chacune des 79 questions, la bonne
//    réponse saisie dans l'état du module, envoyée au serveur, est corrigée
//    juste par lib/examen-partie1.js ; aller-retour état → réponse → état ;
//    l'aperçu « Ta réponse » est lisible ; la phrase « en partie bonne ».
// 2. Page (Chromium piloté par Playwright) : le VRAI examen.html et le VRAI
//    api/examen.js, avec un faux Supabase en mémoire (les 79 questions lues
//    dans db/examen-p1-insertion.sql, en brouillon). Les réponses sont saisies
//    par les vrais champs et boutons (± compris), puis la page est corrigée :
//    résultat, pastilles, correction. Compte élève : ancien examen intact.
//
// Avec CAPTURES=<dossier>, enregistre des captures d'écran à 390 px.

const fs = require('fs')
const os = require('os')
const path = require('path')
const { pathToFileURL } = require('url')

const RACINE = path.join(__dirname, '..')
const ORIGINE = 'http://localhost:4174'
const P1 = require('./examen-partie1.js')
const PAGE = require('../js/examen-partie1.js')

let ko = 0, nb = 0
const check = (nom, ok, info) => { nb++; if (!ok) { ko++; console.log(' ÉCHEC ' + nom + (info !== undefined ? ' — ' + JSON.stringify(info) : '')) } else if (process.env.VERBEUX) console.log('  ok   ' + nom) }
const titre = t => console.log('\n── ' + t + ' ──')
const window_FAMILLES = Object.fromEntries(Object.entries(require('../js/examen-repere.js').FAMILLES).map(([k, v]) => [k, v.nom]))

function lireQuestions() {
  const sql = fs.readFileSync(path.join(RACINE, 'db/examen-p1-insertion.sql'), 'utf8')
  return JSON.parse(sql.match(/\$json\$([\s\S]*?)\$json\$/)[1]).map((q, i) => ({ id: 1000 + i, statut: 'brouillon', ...q }))
}
const QUESTIONS = lireQuestions()

// Bonne réponse au format du serveur → état du module (comme l'aurait saisi l'élève).
function etatJuste(q) {
  const r = q.reponse, fr = v => String(v).replace('.', ',')
  switch (r.type) {
    case 'nombre': return PAGE.depuisReponse(q, { valeur: fr(r.valeurs[0]) })
    case 'fraction': return PAGE.depuisReponse(q, { num: String(r.num), den: String(r.den) })
    case 'sci': return PAGE.depuisReponse(q, { mantisse: fr(r.mantisse), exposant: String(r.exposant) })
    case 'p10': return PAGE.depuisReponse(q, { exposant: String(r.exposant) })
    case 'ordre': return PAGE.depuisReponse(q, { ordre: r.ordre })
    case 'encadre': return PAGE.depuisReponse(q, { bas: String(r.bas), haut: String(r.haut) })
    case 'ensemble': return PAGE.depuisReponse(q, { valeurs: [...r.valeurs].reverse() })
    case 'coord': return PAGE.depuisReponse(q, { x: r.x, y: r.y })
    case 'trous': return PAGE.depuisReponse(q, { indices: r.indices })
    case 'choix': return PAGE.depuisReponse(q, { valeur: r.valeur })
  }
}

function testsModule() {
  titre('1. Module : les 79 bonnes réponses, saisies puis corrigées par le serveur')
  const formats = new Set()
  for (const q of QUESTIONS) {
    formats.add(q.format)
    const e = etatJuste(q)
    const rep = PAGE.versReponse(q, e)
    const c = P1.corrigerReponse(q, rep)
    check(`#${q.id} ${q.famille} (${q.format}) : bonne réponse corrigée juste`, c.juste, { rep, c })
    check(`#${q.id} aller-retour état → réponse → état`, JSON.stringify(PAGE.depuisReponse(q, rep)) === JSON.stringify(e), { e, rep })
    const a = PAGE.apercu(q, e)
    check(`#${q.id} aperçu lisible`, a && a !== PAGE.MAUVAIS, a)
    check(`#${q.id} état vide : pas répondue, réponse null, pas d'aperçu`, !PAGE.estRepondue(q, PAGE.etatVide(q)) && PAGE.versReponse(q, PAGE.etatVide(q)) === null && PAGE.apercu(q, PAGE.etatVide(q)) === '')
    const z = PAGE.zoneSaisie(q, e, 0, true)
    const avecPm = q.donnees.signe && ['nombre', 'fraction', 'deux', 'coord'].includes(q.format)
    check(`#${q.id} zone de saisie : ± à gauche de la case seulement si donnees.signe`, avecPm ? /p1-pm/.test(z) && z.indexOf('p1-pm') < z.indexOf('p1-case') : !/class="p1-pm[ "]/.test(z), q.famille + ' ' + q.format)
    check(`#${q.id} bonne réponse affichable`, PAGE.bonneReponseHtml(q, q.reponse).length > 0)
  }
  check('les 10 formats de saisie sont couverts', formats.size === 10, [...formats])

  titre('Aperçu « Ta réponse »')
  const qN = QUESTIONS.find(q => q.famille === 'DEC' && q.format === 'nombre')
  check('nombre négatif : signe dans l\'aperçu', PAGE.apercu(qN, { v: '2,5', neg: true }) === '−2,5')
  check('milliers séparés, point → virgule', PAGE.apercu(QUESTIONS.find(q => q.reponse.type === 'nombre' && q.reponse.valeurs[0] === '2500'), { v: '2500', neg: false }).includes('2 500'))
  check('saisie illisible : message', PAGE.apercu(qN, { v: '2,5,3', neg: false }) === PAGE.MAUVAIS)
  const qS = QUESTIONS.find(q => q.format === 'sci')
  check('notation scientifique : exposant négatif en hauteur', PAGE.apercu(qS, { m: '3,6', e: '4', neg: true }).includes('<sup class="p1-sup">−4</sup>'))
  const qF = QUESTIONS.find(q => q.format === 'fraction' && q.donnees.signe)
  check('fraction négative : « − » devant la barre', /^<span class="p1-frac-signe">−<\/span><span class="p1-frac/.test(PAGE.apercu(qF, { num: '1', den: '12', neg: true })))
  check('unité collée pour °', PAGE.apercu(QUESTIONS.find(q => q.donnees.suf === '°'), { v: '65', neg: false }) === '65°')
  check('saisie : un « < » de l\'élève est échappé', !PAGE.apercu(QUESTIONS.find(q => q.format === 'coord'), { a: '<b>', b: '1', na: false, nb: false }).includes('<b>'))

  titre('Phrase « en partie bonne »')
  const dec = h => h.replace(/&#39;/g, "'")
  check('sci, exposant faux', dec(PAGE.phrasePartielle(qS, [true, false])).includes('Le nombre décimal est bon, l\'exposant ne l\'est pas.'))
  check('fraction, numérateur faux', dec(PAGE.phrasePartielle(qF, [false, true])).includes('Le dénominateur est bon, le numérateur ne l\'est pas.'))
  check('tout faux : pas de phrase', PAGE.phrasePartielle(qF, [false, false]) === '')
  check('format sans détail (nombre) : pas de phrase', PAGE.phrasePartielle(qN, [false]) === '')

  titre('Diagramme en barres')
  const qD = QUESTIONS.find(q => q.donnees.affichage === 'barres')
  const svg = PAGE.svgBarres(qD.donnees.tableau)
  check('4 barres, une par jour', (svg.match(/<rect /g) || []).length === 4)
  check('les jours sont écrits', ['Lun', 'Mar', 'Mer', 'Jeu'].every(j => svg.includes('>' + j + '<')))
  check('tableau mal formé : rien', PAGE.svgBarres({ headers: ['a', 'b'], rows: [['x', 'z']] }) === '')
}

// ═════════════════ 2. Page ═════════════════
function preparerHandler() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'examen-p1-page-'))
  fs.mkdirSync(path.join(tmp, 'api')); fs.mkdirSync(path.join(tmp, 'lib'))
  for (const f of ['questions-vues.js', 'tirage-familles.js', 'examen-score.js', 'auth-eleve.js', 'auth-token.js', 'gating.js', 'examen-partie1.js', 'examen-partie2.js']) fs.copyFileSync(path.join(RACINE, 'lib', f), path.join(tmp, 'lib', f))
  fs.copyFileSync(path.join(RACINE, 'api/examen.js'), path.join(tmp, 'api/examen.mjs'))
  return tmp
}

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url')
const SUB = '11111111-2222-3333-4444-555555555555'
const JETON = `x.${b64({ sub: SUB })}.y`

// Faux Supabase côté serveur (fetch de Node), même logique que lib/examen-partie1.manual-test.js.
function installerFetchServeur(db) {
  const filtrer = (url, lignes) => {
    const st = url.match(/statut=(eq|in)\.\(?([a-z,]+)\)?/)
    if (st) { const ok = st[2].split(','); lignes = lignes.filter(q => ok.includes(q.statut)) }
    const ids = url.match(/id=in\.\(([^)]*)\)/)
    if (ids) { const l = ids[1].split(',').map(Number); lignes = lignes.filter(q => l.includes(q.id)) }
    const sel = (url.match(/select=([^&]*)/) || [])[1]
    if (sel && sel !== '*') { const c = decodeURIComponent(sel).split(','); lignes = lignes.map(q => Object.fromEntries(c.filter(k => k in q).map(k => [k, q[k]]))) }
    return lignes
  }
  global.fetch = async (url, opts = {}) => {
    const method = opts.method || 'GET'
    if (url.includes('/auth/v1/user') || url.includes('/auth/v1/admin/users')) return { ok: true, json: async () => ({ id: SUB, email: 'eleve@test.fr', app_metadata: db.prof ? { role: 'prof' } : {} }) }
    if (url.includes('questions_vues')) {
      if (method === 'GET') return { ok: true, json: async () => [] }
      return { ok: true, text: async () => '' }
    }
    if (url.includes('/rest/v1/profils')) return { ok: true, json: async () => (db.prof ? [] : [{ email_parent: 'parent@test.fr', plan_actif: false }]) }
    if (url.includes('examen_p1_questions')) return { ok: true, json: async () => filtrer(url, db.p1) }
    if (url.includes('examen_questions')) {
      const p = Number((url.match(/partie=eq\.(\d)/) || [])[1] || 1)
      const l = []
      for (let i = 0; i < 45; i++) l.push({ id: p * 10000 + i, question: 'Ancienne question ' + i, opts: ['a', 'b', 'c', 'd'], theme: 'T', chapitre: 'C', partie: p, figure: null, answer: 0, explication: 'x' })
      const ids = url.match(/id=in\.\(([^)]*)\)/)
      if (ids) { const want = ids[1].split(',').map(Number); return { ok: true, json: async () => [1, 2, 3, 4].flatMap(pp => Array.from({ length: 45 }, (_, i) => ({ id: pp * 10000 + i, question: 'Q', opts: ['a', 'b', 'c', 'd'], theme: 'T', chapitre: 'C', partie: pp, figure: null, answer: 0, explication: 'x' }))).filter(q => want.includes(q.id)) } }
      return { ok: true, json: async () => l }
    }
    if (url.includes('examens_progression')) {
      const tent = (url.match(/tentative_id=eq\.([^&]+)/) || [])[1]
      if (method === 'POST') { db.prog = JSON.parse(opts.body); return { ok: true, text: async () => '' } }
      if (method === 'GET') return { ok: true, json: async () => (db.prog && (!tent || db.prog.tentative_id === tent) ? [db.prog] : []) }
      if (method === 'PATCH') {
        const ok = db.prog && (!tent || db.prog.tentative_id === tent)
        if (ok) db.prog = { ...db.prog, ...JSON.parse(opts.body) }
        return { ok: true, json: async () => (ok ? [{ tentative_id: db.prog.tentative_id }] : []), text: async () => '' }
      }
      if (method === 'DELETE') { db.prog = null; return { ok: true, text: async () => '' } }
    }
    if (url.includes('examens_blancs')) {
      if (method === 'PATCH') return { ok: true, json: async () => [] }
      const corps = JSON.parse(opts.body)
      const ex = db.blancs.find(b => b.tentative_id === corps.tentative_id)
      if (ex) Object.assign(ex, corps); else db.blancs.push({ created_at: new Date().toISOString(), ...corps })
      return { ok: true, text: async () => '' }
    }
    return { ok: true, json: async () => [] }
  }
}

function supabaseStub(prof, emailProf) {
  return `
window.__appels = []
window.supabase = { createClient: function () {
  function chaine(table) {
    const c = {}
    ;['select', 'eq', 'in', 'limit', 'order'].forEach(function (m) { c[m] = function () { return c } })
    c.then = function (ok, ko) { return res().then(ok, ko) }
    async function res() {
      if (table === 'profils') return { data: ${prof && !emailProf ? '[]' : "[{ prenom_affiche: 'Lea', email_parent: 'p@x.fr', plan_actif: false }]"}, error: null }
      if (table === 'examens_blancs') return { data: window.__historique || [], error: null }
      return { data: [], error: null }
    }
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

async function ouvrir(browser, handler, db, { prof = true, historique = [], emailProf = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  const appels = []
  const erreurs = []
  page.on('pageerror', e => erreurs.push(e.message))
  await page.route('**/*', async route => {
    const req = route.request(), url = req.url()
    if (url.includes('supabase-js')) return route.fulfill({ status: 200, contentType: 'application/javascript', body: supabaseStub(prof, emailProf) })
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
    if (url.endsWith('/api/email')) { appels.push({ __email: true, corps: JSON.parse(req.postData() || '{}') }); return route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true}' }) }
    if (url.startsWith(ORIGINE + '/')) {
      const chemin = decodeURIComponent(new URL(url).pathname).slice(1)
      const fichier = path.join(RACINE, chemin)
      if (fs.existsSync(fichier) && fs.statSync(fichier).isFile()) {
        const type = { html: 'text/html', js: 'application/javascript', css: 'text/css', svg: 'image/svg+xml' }[path.extname(fichier).slice(1)] || 'application/octet-stream'
        return route.fulfill({ status: 200, contentType: type, body: fs.readFileSync(fichier) })
      }
      return route.fulfill({ status: 404, body: '' })
    }
    return route.fulfill({ status: 200, contentType: 'text/plain', body: '' })
  })
  await page.addInitScript(h => { window.__historique = h }, historique)
  await page.goto(ORIGINE + '/examen.html')
  await page.waitForSelector('.intro-card')
  return { page, ctx, appels, erreurs }
}

// Saisie d'une réponse par les vrais éléments de la carte i. mode : 'juste' |
// 'clavier' (le « - » tapé au lieu du bouton ±) ; reponse : réponse attendue.
async function saisir(page, i, q, mode) {
  const z = `#p1-zone-${i}`
  const r = q.reponse
  const fr = v => String(v).replace('.', ',')
  const remplirSigne = async (sel, valeur, pmIndex) => {
    const neg = String(valeur).startsWith('-'), abs = String(valeur).replace(/^-/, '')
    if (neg && mode === 'clavier') { await page.locator(sel).fill('-' + fr(abs)); return }
    await page.locator(sel).fill(fr(abs))
    if (neg) await page.locator(`${z} .p1-pm`).nth(pmIndex).click()
  }
  switch (r.type) {
    case 'nombre': await remplirSigne(`${z} input[aria-label="Réponse"]`, r.valeurs[r.valeurs.length - 1], 0); break
    case 'fraction':
      await page.locator(`${z} input[aria-label="Numérateur"]`).fill(String(Math.abs(r.num)))
      await page.locator(`${z} input[aria-label="Dénominateur"]`).fill(String(r.den))
      if (r.num < 0) await page.locator(`${z} .p1-pm`).click()
      break
    case 'sci': case 'p10':
      if (r.type === 'sci') await page.locator(`${z} input[aria-label="Nombre décimal"]`).fill(fr(r.mantisse))
      if (r.exposant < 0 && mode === 'clavier') await page.locator(`${z} input[aria-label="Exposant"]`).fill('-' + Math.abs(r.exposant))
      else { await page.locator(`${z} input[aria-label="Exposant"]`).fill(String(Math.abs(r.exposant))); if (r.exposant < 0) await page.locator(`${z} .p1-pm-exposant`).click() }
      break
    case 'ordre': for (const j of r.ordre) await page.locator(`${z} .p1-puces .p1-puce`).nth(j).click(); break
    case 'encadre':
      await page.locator(`${z} input[aria-label="Entier inférieur"]`).fill(String(r.bas))
      await page.locator(`${z} input[aria-label="Entier supérieur"]`).fill(String(r.haut))
      break
    case 'ensemble':
      await remplirSigne(`${z} input[aria-label="Première solution"]`, r.valeurs[1], 0)
      await remplirSigne(`${z} input[aria-label="Deuxième solution"]`, r.valeurs[0], 1)
      break
    case 'coord':
      await remplirSigne(`${z} input[aria-label="Abscisse"]`, r.x, 0)
      await remplirSigne(`${z} input[aria-label="Ordonnée"]`, r.y, 1)
      break
    case 'trous': for (let k = 0; k < r.indices.length; k++) await page.locator(`${z} .p1-rang`).nth(k).locator('.p1-puce').nth(r.indices[k]).click(); break
    case 'choix': await page.locator(`${z} .p1-puce`, { hasText: r.valeur }).first().click(); break
  }
}

async function testsPage() {
  let chromium
  try { ({ chromium } = require('playwright')) } catch (e) { console.log('playwright introuvable (NODE_PATH=/opt/node-tools/node_modules ?)'); process.exit(2) }
  const tmp = preparerHandler()
  process.env.SUPABASE_SERVICE_KEY = 'service-test'
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-test'
  const { default: handler } = await import(pathToFileURL(path.join(tmp, 'api/examen.mjs')).href)
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  const captures = process.env.CAPTURES
  const parId = {}
  QUESTIONS.forEach(q => { parId[q.id] = q })

  titre('2. Page, compte prof : intro de la Partie 1')
  let db = { p1: QUESTIONS, prof: true, prog: null, blancs: [] }
  let o = await ouvrir(browser, handler, db, { historique: [{ created_at: '2026-12-14T10:00:00Z', score: 7, total: 9, epreuve: 'partie1' }, { created_at: '2026-12-02T10:00:00Z', score: 13, total: 20, epreuve: 'complet' }] })
  let txt = await o.page.locator('#main-area').innerText()
  check('intro : Partie 1 · Automatismes, 20 minutes, 5 et 1 minute', txt.includes('Partie 1 · Automatismes') && txt.includes('20 minutes') && txt.includes('5 et 1 minute'))
  check('intro : aucune note sur 6', !/\/\s*6\b|sur 6/.test(txt))
  check('historique : « 7 bonnes sur 9 » et « ancien format »', txt.includes('7 bonnes sur 9') && txt.includes('13 bonnes sur 20 · ancien format'), txt)
  if (captures) await o.page.screenshot({ path: path.join(captures, '1-intro.png'), fullPage: true })

  titre('Examens complets, toutes les réponses bonnes (saisies par les champs et les boutons)')
  const formatsVus = new Set()
  // Après 10 examens tirés au hasard, un format encore jamais sorti est forcé :
  // la banque est réduite pour que sa famille soit tirée à coup sûr (le hasard
  // laissait parfois de côté la seule question « deux solutions »).
  const RECETTE = { calcul: 4, geometrie: 2, autres: 3 }
  const poolPour = f => {
    const q0 = QUESTIONS.find(q => q.format === f)
    const autres = [...new Set(QUESTIONS.filter(q => q.bloc === q0.bloc && q.famille !== q0.famille).map(q => q.famille))].slice(0, RECETTE[q0.bloc] - 1)
    return QUESTIONS.filter(q => q.bloc !== q0.bloc || autres.includes(q.famille)).concat([q0])
  }
  const TOUS_FORMATS = [...new Set(QUESTIONS.map(q => q.format))]
  for (let essai = 0; essai < 10 || (formatsVus.size < 10 && essai < 20); essai++) {
    const manquant = essai >= 10 && TOUS_FORMATS.find(f => !formatsVus.has(f))
    db.p1 = manquant ? poolPour(manquant) : QUESTIONS
    await o.page.evaluate(() => demarrerExamen())
    await o.page.waitForSelector('#p1-q-0')
    const qs = await o.page.evaluate(() => questions.map(q => q.id))
    check(`examen ${essai + 1} : 9 questions`, qs.length === 9)
    const dem = o.appels.filter(a => a.action === 'demarrer').pop()
    check(`examen ${essai + 1} : demarrer avec epreuve partie1`, dem && dem.epreuve === 'partie1')
    for (let i = 0; i < qs.length; i++) {
      const q = parId[qs[i]]
      formatsVus.add(q.format)
      await saisir(o.page, i, q, essai % 2 ? 'clavier' : 'juste')
      const ap = await o.page.locator(`#p1-apercu-${i}`).innerText()
      check(`examen ${essai + 1}, Q${i + 1} (${q.famille}, ${q.format}) : aperçu affiché et lisible`, ap.startsWith('Ta réponse') && !ap.includes('non reconnue'), ap)
    }
    if (captures && essai === 0) await o.page.screenshot({ path: path.join(captures, '2-examen.png'), fullPage: true })
    const bouton = await o.page.locator('#btn-terminer').innerText()
    check(`examen ${essai + 1} : bouton « 9/9 répondues »`, bouton.includes('9/9 répondues'), bouton)
    // délai de sauvegarde de la progression (700 ms de calme), attendu jusqu'à 3 s
    for (let t = 0; t < 30 && !(db.prog && Array.isArray(db.prog.reponses) && db.prog.reponses.filter(r => r.reponse).length === 9); t++) await o.page.waitForTimeout(100)
    check(`examen ${essai + 1} : progression envoyée avec les réponses saisies`, db.prog && Array.isArray(db.prog.reponses) && db.prog.reponses.filter(r => r.reponse).length === 9)
    await o.page.evaluate(() => terminerExamen())
    await o.page.waitForSelector('.results-screen')
    txt = await o.page.locator('#main-area').innerText()
    check(`examen ${essai + 1} : 9 / 9 bonnes réponses`, /9\s*\/\s*9/.test(txt) && txt.includes('bonnes réponses'), txt.slice(0, 120))
    check(`examen ${essai + 1} : aucune note sur 6 affichée`, !/sur 6|\/\s*6\b/.test(txt.replace('6 points sur 20', '')))
    const ligne = db.blancs[db.blancs.length - 1]
    check(`examen ${essai + 1} : examens_blancs, epreuve partie1, 9/9`, ligne && ligne.epreuve === 'partie1' && ligne.score === 9 && ligne.total === 9)
    check(`examen ${essai + 1} : compte prof sans profil élève : aucun email envoyé`, !o.appels.some(a => a.__email))
    const hautsBlocs = await o.page.locator('.p1-blocs .theme-score').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().top)))
    check(`examen ${essai + 1} : les 3 domaines sur une seule ligne`, hautsBlocs.length === 3 && new Set(hautsBlocs).size === 1, hautsBlocs)
    check(`examen ${essai + 1} : 9/9 → « Examen réussi ! », sans rubrique « À revoir »`, txt.includes('Examen réussi !') && txt.replace(/\u00a0/g, ' ').includes('Au moins 7 bonnes réponses sur 9') && !txt.includes('À revoir') && (await o.page.locator('.p1-revoir').count()) === 0)
    if (captures && essai === 0) await o.page.screenshot({ path: path.join(captures, '3-resultat.png'), fullPage: true })
    await o.page.evaluate(() => voirCorrection())
    const badges = await o.page.locator('.p1-badge').allInnerTexts()
    check(`examen ${essai + 1} : correction, 9 « Bravo ! »`, badges.length === 9 && badges.every(b => b.includes('Bravo')), badges)
  }
  db.p1 = QUESTIONS
  check('les 10 formats ont été saisis dans la page', formatsVus.size === 10, [...formatsVus])
  if (captures) {
    // Galerie : les 79 questions telles qu'un élève les voit (relecture visuelle).
    await o.page.evaluate(() => demarrerExamen())
    await o.page.waitForSelector('#p1-q-0')
    const toutes = QUESTIONS.map(q => ({ id: q.id, famille: q.famille, bloc: q.bloc, format: q.format, enonce: q.enonce, consigne: q.consigne, donnees: q.donnees, figure: q.figure, figure_url: q.figure_url }))
    await o.page.evaluate(qs => { questions = qs; p1Init(questions, []); renderExamenP1() }, toutes)
    await o.page.waitForTimeout(300)
    await o.page.screenshot({ path: path.join(captures, '0-galerie-79.png'), fullPage: true })
  }
  check('aucune erreur JavaScript dans la page', o.erreurs.length === 0, o.erreurs)
  await o.ctx.close()

  titre('Réponses fausses, en partie bonnes et absentes')
  db = { p1: QUESTIONS, prof: true, prog: null, blancs: [] }
  o = await ouvrir(browser, handler, db, { emailProf: true })
  let vu = { partiel: false }
  for (let essai = 0; essai < 8 && !vu.partiel; essai++) {
    await o.page.evaluate(() => demarrerExamen())
    await o.page.waitForSelector('#p1-q-0')
    const qs = (await o.page.evaluate(() => questions.map(q => q.id))).map(id => parId[id])
    let attendu = 0
    for (let i = 0; i < qs.length; i++) {
      const q = qs[i]
      if (i === 0) continue // sans réponse
      if (q.format === 'sci') { // nombre décimal bon, exposant faux
        await o.page.locator(`#p1-zone-${i} input[aria-label="Nombre décimal"]`).fill(String(q.reponse.mantisse).replace('.', ','))
        await o.page.locator(`#p1-zone-${i} input[aria-label="Exposant"]`).fill(String(Math.abs(q.reponse.exposant) + 1))
        vu.partiel = true
        continue
      }
      if (q.format === 'nombre' && i % 2) { await o.page.locator(`#p1-zone-${i} input[aria-label="Réponse"]`).fill('999'); continue }
      await saisir(o.page, i, q, 'juste'); attendu++
    }
    await o.page.evaluate(() => terminerExamen())
    await o.page.waitForSelector('.results-screen')
    txt = await o.page.locator('.results-score-big').innerText()
    check(`essai ${essai + 1} : ${attendu} / 9`, txt.replace(/\s+/g, ' ').trim() === attendu + ' / 9', txt)
    const pastilles = await o.page.locator('.p1-pastille').evaluateAll(els => els.map(e => e.className.includes('p1-ok')))
    check(`essai ${essai + 1} : 9 pastilles, la 1re rouge (sans réponse)`, pastilles.length === 9 && pastilles[0] === false && pastilles.filter(Boolean).length === attendu)
    // Repère (16/12/2026) : au moins 7 sur 9 = réussi, sinon « Score insuffisant cette fois ».
    const ecran = (await o.page.locator('#main-area').innerText()).replace(/\u00a0/g, ' ')
    if (attendu >= 7) check(`essai ${essai + 1} : ${attendu}/9 → « Examen réussi ! »`, ecran.includes('Examen réussi !') && !ecran.includes('insuffisant'))
    else check(`essai ${essai + 1} : ${attendu}/9 → « Score insuffisant cette fois. »`, ecran.includes('Score insuffisant cette fois.') && ecran.includes('Objectif : au moins 7 bonnes réponses sur 9.') && !ecran.includes('Examen réussi'))
    check(`essai ${essai + 1} : aucun pourcentage, aucune mention, jamais « acquis »`, !/%|Excellent|Très bon|À retravailler|acquis/i.test(ecran))
    const etiquettes = await o.page.locator('.p1-revoir').allInnerTexts()
    const fausses = pastilles.map((ok, i) => ok ? null : i).filter(i => i !== null)
    check(`essai ${essai + 1} : « À revoir » = une étiquette par question fausse, dans l'ordre`, etiquettes.length === fausses.length && etiquettes.every((t, k) => t.startsWith('Q' + (fausses[k] + 1)) && t.includes(window_FAMILLES[qs[fausses[k]].famille])), etiquettes)
    const email = o.appels.filter(a => a.__email).pop()
    check(`essai ${essai + 1} : email Partie 1 : identifiant de la tentative seulement, aucun score venu du navigateur`,
      email && email.corps.type === 'brevet-blanc' && email.corps.epreuve === 'partie1' && /^[0-9a-f-]{36}$/.test(email.corps.tentative_id || '') && email.corps.tentative_id === db.blancs[db.blancs.length - 1].tentative_id &&
      !('score' in email.corps) && !('total' in email.corps) && !('scoresThemes' in email.corps) && !('tempsSecondes' in email.corps), email && email.corps)
    if (captures && vu.partiel) await o.page.screenshot({ path: path.join(captures, '4-resultat-partiel.png'), fullPage: true })
    if (fausses.length > 1) {
      await o.page.locator('.p1-revoir').nth(1).click()
      const corr2 = await o.page.locator('#main-area').innerText()
      check(`essai ${essai + 1} : une étiquette « À revoir » ouvre la correction`, corr2.includes('La bonne réponse'))
      await o.page.evaluate(() => renderResultats())
    }
    await o.page.locator('.p1-pastille').nth(0).click()
    const corr = await o.page.locator('#main-area').innerText()
    check(`essai ${essai + 1} : « Pas de réponse » et « La bonne réponse » pour la question vide`, corr.includes('Pas de réponse') && corr.includes('La bonne réponse'))
    if (vu.partiel) {
      check('notation scientifique : « Le nombre décimal est bon, l\'exposant ne l\'est pas. »', corr.includes('Le nombre décimal est bon, l\'exposant ne l\'est pas.'))
      if (captures) await o.page.screenshot({ path: path.join(captures, '5-correction.png'), fullPage: true })
    }
  }
  check('une question de notation scientifique est sortie', vu.partiel)
  check('aucune erreur JavaScript', o.erreurs.length === 0, o.erreurs)
  await o.ctx.close()

  titre('Rappels de 5 et 1 minute : au milieu de l\'écran, jamais sur le bouton « Terminer »')
  db = { p1: QUESTIONS, prof: true, prog: null, blancs: [] }
  o = await ouvrir(browser, handler, db)
  await o.page.evaluate(() => demarrerExamen())
  await o.page.waitForSelector('#p1-q-0')
  await o.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  for (const [nom, reste, titreAttendu] of [['5 minutes', 290000, 'Plus que 5 minutes'], ['1 minute', 50000, 'Dernière minute']]) {
    await o.page.evaluate(r => { heureFin = maintenant() + r }, reste)
    await o.page.waitForSelector('#alerte-temps.show', { timeout: 3000 }).catch(() => null)
    await o.page.waitForTimeout(300)
    const g = await o.page.evaluate(() => {
      const a = document.getElementById('alerte-temps'), b = document.getElementById('btn-terminer')
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect()
      return { visible: a.classList.contains('show') && getComputedStyle(a).opacity === '1', texte: a.innerText, a: { top: ra.top, bottom: ra.bottom, cy: (ra.top + ra.bottom) / 2 }, b: { top: rb.top, bottom: rb.bottom }, h: innerHeight, toast: document.getElementById('toast').classList.contains('show') }
    })
    check(`${nom} : rappel affiché`, g.visible && g.texte.includes(titreAttendu), g)
    check(`${nom} : au milieu de l'écran`, Math.abs(g.a.cy - g.h / 2) < 2, g)
    check(`${nom} : ne recouvre pas le bouton « Terminer »`, g.a.bottom <= g.b.top || g.a.top >= g.b.bottom, g)
    check(`${nom} : plus de rappel en bas à droite`, !g.toast)
    if (captures) await o.page.screenshot({ path: path.join(captures, '6-rappel-' + reste + '.png') })
    await o.page.locator('#alerte-temps').click()
    await o.page.waitForTimeout(300)
    check(`${nom} : un toucher ferme le rappel`, !(await o.page.evaluate(() => document.getElementById('alerte-temps').classList.contains('show'))))
  }
  check('aucune erreur JavaScript', o.erreurs.length === 0, o.erreurs)
  await o.ctx.close()

  titre('Reprise après rechargement')
  db = { p1: QUESTIONS, prof: true, prog: null, blancs: [] }
  o = await ouvrir(browser, handler, db)
  await o.page.evaluate(() => demarrerExamen())
  await o.page.waitForSelector('#p1-q-0')
  const ids = await o.page.evaluate(() => questions.map(q => q.id))
  await saisir(o.page, 0, parId[ids[0]], 'juste')
  await saisir(o.page, 1, parId[ids[1]], 'juste')
  for (let t = 0; t < 30 && !(db.prog && db.prog.reponses.filter(r => r.reponse).length === 2); t++) await o.page.waitForTimeout(100)
  const apercu0 = await o.page.locator('#p1-apercu-0').innerText()
  await o.page.reload()
  await o.page.waitForSelector('#p1-q-0')
  const ids2 = await o.page.evaluate(() => questions.map(q => q.id))
  check('mêmes questions, même ordre', ids.join() === ids2.join())
  check('réponses rétablies (aperçu identique)', (await o.page.locator('#p1-apercu-0').innerText()) === apercu0, apercu0)
  check('compteur 2/9', (await o.page.locator('#btn-terminer').innerText()).includes('2/9'))
  await o.page.waitForTimeout(700)
  check('chrono sur 20 minutes', /^(19|20):/.test(await o.page.locator('#chrono-text').innerText()))
  await o.ctx.close()

  titre('Compte élève, après la bascule : la Partie 1 pour tous')
  db = { p1: QUESTIONS.map(q => ({ ...q, statut: 'actif' })), prof: false, prog: null, blancs: [] }
  o = await ouvrir(browser, handler, db, { prof: false })
  txt = await o.page.locator('#main-area').innerText()
  check('élève : intro de la Partie 1 (9 questions, 20 minutes), plus l\'ancien examen', txt.includes('Partie 1') && txt.includes('20 minutes') && !txt.includes('20 questions QCM'))
  await o.page.evaluate(() => demarrerExamen())
  await o.page.waitForSelector('#p1-q-0')
  const dem = o.appels.filter(a => a.action === 'demarrer').pop()
  check('élève : demarrer avec epreuve partie1', dem && dem.epreuve === 'partie1')
  check('élève : 9 questions saisies, aucune question à choix', (await o.page.evaluate(() => questions.length)) === 9 && (await o.page.locator('.option').count()) === 0)
  check('aucune erreur JavaScript', o.erreurs.length === 0, o.erreurs)
  await o.ctx.close()

  titre('Compte élève, questions encore en brouillon (SQL d\'activation oublié)')
  db = { p1: QUESTIONS.map(q => ({ ...q, statut: 'brouillon' })), prof: false, prog: null, blancs: [] }
  o = await ouvrir(browser, handler, db, { prof: false })
  await o.page.evaluate(() => demarrerExamen().catch(() => null))
  await o.page.waitForTimeout(800)
  const dem2 = o.appels.filter(a => a.action === 'demarrer').pop()
  check('élève : aucune question en brouillon servie (banque insuffisante)', dem2 && (await o.page.locator('#p1-q-0').count()) === 0)
  await o.ctx.close()

  await browser.close()
}

;(async () => {
  testsModule()
  await testsPage()
  console.log(`\n${nb - ko}/${nb} contrôles réussis${ko ? ` — ${ko} ÉCHEC(S)` : ''}`)
  process.exit(ko ? 1 : 0)
})().catch(e => { console.error(e); process.exit(1) })
