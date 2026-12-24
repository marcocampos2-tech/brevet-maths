// /lib/examen-partie1.manual-test.js
//
// Test manuel isolé — `node lib/examen-partie1.manual-test.js` — à relancer
// après toute modification de lib/examen-partie1.js, de la partie « Partie 1 »
// de api/examen.js ou des questions (db/examen-p1-insertion.sql).
//
// Les 79 questions sont lues dans db/examen-p1-insertion.sql, le fichier même
// qui a rempli la base : le test porte sur les réponses réellement en
// production, jamais sur une copie.
//
// 1. Correction : pour chaque question, la bonne réponse est acceptée, ses
//    variantes d'écriture aussi (virgule, espaces, moins typographique, zéros),
//    et chaque case fausse fait échouer la question (tout ou rien).
// 2. Tirage : 9 questions, recette 4 / 2 / 3, une par famille, au plus 2 à
//    deux étapes, placées parmi les 3 dernières ; mémoire des questions vues et
//    reboucle par famille.
// 3. Handler de bout en bout (faux Supabase en mémoire, horloge simulée) :
//    démarrage, aucune fuite de réponse, statut brouillon réservé au prof,
//    progression, enregistrement, aucune note sur 6, hors délai, reprise automatique,
//    abandon, et l'examen complet qui écrit toujours epreuve = 'complet'.
//
// Même modèle que lib/examen-temps.manual-test.js (copie des sources en .mjs
// dans un répertoire temporaire : ne pas ajouter "type": "module").

const fs = require('fs')
const os = require('os')
const path = require('path')
const { pathToFileURL } = require('url')

const RACINE = path.join(__dirname, '..')
const P1 = require('./examen-partie1.js')

let ko = 0
let nbCas = 0
const vraiLog = console.log
const vraiError = console.error
const check = (nom, cond, info = '') => {
  nbCas++
  if (!cond || process.env.VERBEUX) vraiLog(`${cond ? '  ok  ' : ' ÉCHEC'} ${nom}${info ? ' — ' + info : ''}`)
  if (!cond) ko++
}
const titre = t => vraiLog('\n── ' + t + ' ──')

// ── Les 79 questions, depuis le SQL d'insertion ────────────────────
function lireQuestions() {
  const sql = fs.readFileSync(path.join(RACINE, 'db/examen-p1-insertion.sql'), 'utf8')
  const m = sql.match(/\$json\$([\s\S]*?)\$json\$/)
  if (!m) throw new Error('JSON introuvable dans db/examen-p1-insertion.sql')
  return JSON.parse(m[1]).map((q, i) => ({ id: 1000 + i, statut: 'actif', ...q }))
}

// Bonne réponse au format envoyé par le client.
function bonneReponse(att, donnees) {
  switch (att.type) {
    case 'nombre': return { valeur: att.valeurs[0] }
    case 'fraction': return { num: String(att.num), den: String(att.den) }
    case 'sci': return { mantisse: att.mantisse, exposant: String(att.exposant) }
    case 'p10': return { exposant: String(att.exposant) }
    case 'ordre': return { ordre: [...att.ordre] }
    case 'encadre': return { bas: String(att.bas), haut: String(att.haut) }
    case 'ensemble': return { valeurs: [...att.valeurs] }
    case 'coord': return { x: att.x, y: att.y }
    case 'trous': return { indices: [...att.indices] }
    case 'choix': return { valeur: att.valeur }
  }
  throw new Error('type inconnu ' + att.type)
}

// Écriture « à la française » d'un nombre : virgule, moins typographique,
// espaces de milliers.
function aLaFrancaise(v) {
  let s = String(v)
  const neg = s.startsWith('-')
  if (neg) s = s.slice(1)
  let [e, d] = s.split('.')
  e = e.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
  return (neg ? '−' : '') + e + (d ? ',' + d : '')
}

// Variantes acceptées de la bonne réponse (mêmes valeurs, autres écritures).
function variantes(att) {
  const out = []
  const v = x => [aLaFrancaise(x), ' ' + String(x) + ' ', String(x).includes('.') ? String(x) + '0' : String(x) + ',0', String(x).replace('-', '−')]
  switch (att.type) {
    case 'nombre':
      for (const val of att.valeurs) for (const w of v(val)) out.push({ valeur: w })
      break
    case 'fraction':
      out.push({ num: aLaFrancaise(att.num), den: ' ' + att.den })
      break
    case 'sci':
      for (const w of v(att.mantisse)) out.push({ mantisse: w, exposant: aLaFrancaise(att.exposant) })
      break
    case 'p10': out.push({ exposant: aLaFrancaise(att.exposant) }); break
    case 'encadre': out.push({ bas: ' ' + att.bas, haut: att.haut + ',0' }); break
    case 'ensemble': out.push({ valeurs: [...att.valeurs].reverse().map(aLaFrancaise) }); break
    case 'coord': out.push({ x: aLaFrancaise(att.x), y: aLaFrancaise(att.y) }); break
  }
  return out
}

// Réponses fausses, une case altérée à la fois : chacune doit échouer, et la
// case altérée doit être signalée fausse.
function fausses(att, donnees) {
  const plus1 = x => String(Number(String(x).replace(',', '.')) + 1)
  const out = []
  switch (att.type) {
    case 'nombre': out.push([{ valeur: '999999' }, 0], [{ valeur: '' }, 0], [{ valeur: 'abc' }, 0])
      if (att.valeurs.length === 1 && Number(att.valeurs[0]) !== 0) out.push([{ valeur: String(-Number(att.valeurs[0])) }, 0])
      break
    case 'fraction':
      out.push([{ num: plus1(att.num), den: String(att.den) }, 0], [{ num: String(att.num), den: plus1(att.den) }, 1])
      out.push([{ num: String(att.num * 2), den: String(att.den * 2) }, 0]) // non irréductible
      out.push([{ num: String(-att.num), den: String(att.den) }, 0]) // signe
      break
    case 'sci':
      out.push([{ mantisse: plus1(att.mantisse), exposant: String(att.exposant) }, 0], [{ mantisse: att.mantisse, exposant: String(-att.exposant) }, 1])
      out.push([{ mantisse: String(Number(att.mantisse) * 10), exposant: String(att.exposant - 1) }, 0]) // même valeur, forme non scientifique
      break
    case 'p10': out.push([{ exposant: String(-att.exposant) }, 0], [{ exposant: plus1(att.exposant) }, 0]); break
    case 'ordre': {
      const o = [...att.ordre]; [o[0], o[1]] = [o[1], o[0]]
      out.push([{ ordre: o }, 0])
      break
    }
    case 'encadre': out.push([{ bas: plus1(att.bas), haut: String(att.haut) }, 0], [{ bas: String(att.bas), haut: plus1(att.haut) }, 1]); break
    case 'ensemble':
      out.push([{ valeurs: [att.valeurs[0], att.valeurs[0]] }, 1])
      out.push([{ valeurs: att.valeurs.map(x => String(-Number(x))) }, 0])
      break
    case 'coord': out.push([{ x: plus1(att.x), y: att.y }, 0], [{ x: att.x, y: plus1(att.y) }, 1], [{ x: att.y, y: att.x }, 0]); break
    case 'trous':
      att.indices.forEach((v, k) => {
        const nb = donnees.choix[k].length
        const r = [...att.indices]; r[k] = (v + 1) % nb
        out.push([{ indices: r }, k])
      })
      break
    case 'choix': {
      const autre = donnees.options.find(o => o !== att.valeur)
      out.push([{ valeur: autre }, 0], [{ valeur: att.valeur.toLowerCase() }, 0])
      break
    }
  }
  return out
}

// ═════════════════ 1. Correction ═════════════════
function testsCorrection(questions) {
  titre('1. Correction des 79 réponses (tout ou rien)')
  let justes = 0, varOk = 0, varTot = 0, fauxOk = 0, fauxTot = 0
  for (const q of questions) {
    const att = q.reponse
    const r = P1.corrigerReponse(q, bonneReponse(att, q.donnees))
    check(`#${q.id} ${q.famille} bonne réponse acceptée`, r.juste, JSON.stringify(r))
    if (r.juste) justes++
    for (const w of variantes(att)) {
      varTot++
      const rv = P1.corrigerReponse(q, w)
      check(`#${q.id} ${q.famille} variante acceptée ${JSON.stringify(w)}`, rv.juste)
      if (rv.juste) varOk++
    }
    for (const [f, k] of fausses(att, q.donnees)) {
      fauxTot++
      const rf = P1.corrigerReponse(q, f)
      check(`#${q.id} ${q.famille} réponse fausse refusée ${JSON.stringify(f)}`, !rf.juste && rf.cases[k] === false, JSON.stringify(rf))
      if (!rf.juste) fauxOk++
    }
    // Réponse absente ou mal formée : fausse, jamais d'exception.
    for (const vide of [null, undefined, {}, 'texte', []]) {
      const rn = P1.corrigerReponse(q, vide)
      check(`#${q.id} réponse vide (${JSON.stringify(vide)}) fausse`, rn.juste === false)
    }
  }
  vraiLog(`  ${justes}/79 bonnes réponses acceptées, ${varOk}/${varTot} variantes acceptées, ${fauxOk}/${fauxTot} réponses fausses refusées`)

  // Réponses à plusieurs valeurs : chacune est acceptée.
  const multi = questions.filter(q => q.reponse.type === 'nombre' && q.reponse.valeurs.length > 1)
  for (const q of multi) for (const v of q.reponse.valeurs) check(`#${q.id} valeur ${v} acceptée`, P1.corrigerReponse(q, { valeur: v }).juste)

  titre('Normalisation des nombres')
  const N = P1.normaliserNombre
  const cas = [['2 500', '2500'], ['2 500', '2500'], ['17,50', '17.5'], ['−0,40', '-0.4'], ['-0.4', '-0.4'], ['007', '7'], ['0,0', '0'], ['-0', '0'], ['+3', '3'], ['3,', null], [',5', null], ['1,2,3', null], ['1e3', null], ['', null], ['3/4', null], ['--2', null]]
  for (const [e, a] of cas) check(`normaliser ${JSON.stringify(e)} → ${a}`, N(e) === a, String(N(e)))
  check('aucun nombre flottant : 0,1 + 0,2 comparé exactement', P1.nombresEgaux('0,30', '0.3') && !P1.nombresEgaux('0,300001', '0.3'))

  titre('Correction d\'un examen')
  const neuf = questions.slice(0, 9)
  const toutJuste = neuf.map(q => ({ id: q.id, reponse: bonneReponse(q.reponse, q.donnees) }))
  let c = P1.corrigerPartie1(toutJuste, neuf)
  check('9 bonnes réponses → 9', c.nbOk === 9)
  const sixJustes = toutJuste.map((r, k) => (k < 6 ? r : { id: r.id, reponse: null }))
  c = P1.corrigerPartie1(sixJustes, neuf)
  check('6 bonnes réponses → 6', c.nbOk === 6)
  check('aucune note sur 6 exportée', P1.noteSur6 === undefined)
  check('correction : reponse et explication présentes pour chaque question', neuf.every(q => c.correction[q.id] && c.correction[q.id].explication && c.correction[q.id].reponse))
  check('questions sans réponse : pas dans questionsRatees, fausses quand même', c.questionsRatees.length === 0 && Object.values(c.correction).filter(x => !x.juste).length === 3)
  check('questionPourClient : ni reponse ni explication', neuf.every(q => { const o = P1.questionPourClient(q); return !('reponse' in o) && !('explication' in o) && !('etapes' in o) }))
}

// ═════════════════ 2. Tirage ═════════════════
function aleaGraine(graine) {
  let s = graine >>> 0
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
}

function testsTirage(questions) {
  titre('2. Tirage (3 000 examens)')
  let erreurs = { taille: 0, recette: 0, famille: 0, deux: 0, place: 0, deuxManquant: 0 }
  const familleVue = {}
  for (let k = 0; k < 3000; k++) {
    const { questions: t } = P1.tirerPartie1(questions, new Set(), aleaGraine(k + 1))
    if (t.length !== 9) erreurs.taille++
    const blocs = { calcul: 0, geometrie: 0, autres: 0 }
    t.forEach(q => { blocs[q.bloc]++; familleVue[q.famille] = (familleVue[q.famille] || 0) + 1 })
    if (blocs.calcul !== 4 || blocs.geometrie !== 2 || blocs.autres !== 3) erreurs.recette++
    if (new Set(t.map(q => q.famille)).size !== 9) erreurs.famille++
    const deux = t.map((q, i) => (q.etapes === 2 ? i : -1)).filter(i => i >= 0)
    if (deux.length > 2) erreurs.deux++
    if (deux.some(i => i < 6)) erreurs.place++
    if (deux.length < 2) erreurs.deuxManquant++
  }
  check('toujours 9 questions', erreurs.taille === 0, JSON.stringify(erreurs))
  check('toujours 4 calcul, 2 géométrie, 3 autres', erreurs.recette === 0)
  check('toujours 9 familles différentes', erreurs.famille === 0)
  check('jamais plus de 2 questions à deux étapes', erreurs.deux === 0)
  check('questions à deux étapes toujours parmi les 3 dernières', erreurs.place === 0)
  check('toujours 2 questions à deux étapes (chaque famille en a une)', erreurs.deuxManquant === 0, String(erreurs.deuxManquant))
  check('les 16 familles sortent', Object.keys(familleVue).length === 16, Object.keys(familleVue).join(','))

  titre('Mémoire des questions vues')
  // Un élève enchaîne des examens : aucune question ne revient tant que sa
  // famille n'est pas épuisée ; une famille épuisée repart (reboucle) seule.
  const vues = new Set()
  let repetitions = 0
  let reboucles = 0
  let premiereReboucle = null
  for (let k = 0; k < 20; k++) {
    const { questions: t, idsAPurger, etatsFamilles } = P1.tirerPartie1(questions, vues, aleaGraine(500 + k))
    for (const f in etatsFamilles) if (etatsFamilles[f] === 'reboucle') { reboucles++; if (premiereReboucle === null) premiereReboucle = k + 1 }
    const famillesPurgees = new Set(questions.filter(q => idsAPurger.includes(q.id)).map(q => q.famille))
    check(`examen ${k + 1} : purge limitée aux familles en reboucle`, [...famillesPurgees].every(f => etatsFamilles[f] === 'reboucle'))
    idsAPurger.forEach(id => vues.delete(id))
    for (const q of t) { if (vues.has(q.id)) repetitions++; vues.add(q.id) }
    check(`examen ${k + 1} : 9 questions, recette respectée`, t.length === 9)
  }
  check('aucune question revue avant l\'épuisement de sa famille', repetitions === 0, String(repetitions))
  check('la reboucle finit par arriver', reboucles > 0, 'premier examen en reboucle : ' + premiereReboucle)
  check('pas de reboucle avant le 3e examen', premiereReboucle === null || premiereReboucle >= 3, String(premiereReboucle))

  titre('Pool réduit (banque incomplète)')
  const sansGeo = questions.filter(q => q.bloc !== 'geometrie')
  check('sans géométrie : moins de 9 questions (le serveur répond 503)', P1.tirerPartie1(sansGeo).questions.length === 7)
  check('pool vide : 0 question, aucune exception', P1.tirerPartie1([]).questions.length === 0)
}

// ═════════════════ 3. Handler ═════════════════
const RealDate = Date
let horloge = RealDate.parse('2026-12-20T14:00:00.000Z')
class FakeDate extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(horloge) }
  static now() { return horloge }
}

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url')
const SUB = '11111111-2222-3333-4444-555555555555'
const JETON = `x.${b64({ sub: SUB })}.y`

function preparerCopies() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'examen-p1-'))
  fs.mkdirSync(path.join(tmp, 'api'))
  fs.mkdirSync(path.join(tmp, 'lib'))
  for (const f of ['questions-vues.js', 'tirage-familles.js', 'examen-score.js', 'auth-eleve.js', 'auth-token.js', 'gating.js', 'examen-partie1.js', 'examen-partie2.js']) {
    fs.copyFileSync(path.join(RACINE, 'lib', f), path.join(tmp, 'lib', f))
  }
  fs.copyFileSync(path.join(RACINE, 'api/examen.js'), path.join(tmp, 'api/examen.mjs'))
  return tmp
}

function makeDB(questions, { prof = false } = {}) {
  return { p1: questions, prof, prog: null, blancs: [], vues: [], urls: [] }
}

function filtrerParUrl(url, lignes) {
  const st = url.match(/statut=(eq|in)\.\(?([a-z,]+)\)?/)
  if (st) { const ok = st[2].split(','); lignes = lignes.filter(q => ok.includes(q.statut)) }
  const ids = url.match(/id=in\.\(([^)]*)\)/)
  if (ids) { const l = ids[1].split(',').map(Number); lignes = lignes.filter(q => l.includes(q.id)) }
  const sel = (url.match(/select=([^&]*)/) || [])[1]
  if (sel && sel !== '*') { const c = decodeURIComponent(sel).split(','); lignes = lignes.map(q => Object.fromEntries(c.filter(k => k in q).map(k => [k, q[k]]))) }
  return lignes
}

function installFetch(db) {
  global.fetch = async (url, opts = {}) => {
    const method = opts.method || 'GET'
    db.urls.push(method + ' ' + url)
    if (url.includes('/auth/v1/user')) {
      return { ok: true, json: async () => ({ id: SUB, email: 'eleve@test.fr', app_metadata: db.prof ? { role: 'prof' } : {} }) }
    }
    if (url.includes('questions_vues')) {
      const src = (url.match(/source=eq\.([a-z_0-9]+)/) || [])[1]
      if (method === 'GET') return { ok: true, json: async () => db.vues.filter(v => v.source === src).map(v => ({ question_id: v.question_id })) }
      if (method === 'DELETE') {
        const l = ((url.match(/question_id=in\.\(([^)]*)\)/) || [])[1] || '').split(',').map(Number)
        db.vues = db.vues.filter(v => !(v.source === src && l.includes(v.question_id)))
        return { ok: true, text: async () => '' }
      }
      JSON.parse(opts.body).forEach(v => { if (!db.vues.some(w => w.source === v.source && w.question_id === v.question_id)) db.vues.push(v) })
      return { ok: true, text: async () => '' }
    }
    if (url.includes('/rest/v1/profils')) return { ok: true, json: async () => [{ email_parent: 'parent@test.fr' }] }
    if (url.includes('examen_p1_questions')) return { ok: true, json: async () => filtrerParUrl(url, db.p1) }
    if (url.includes('examen_questions')) {
      const p = (url.match(/partie=eq\.(\d)/) || [])[1]
      const lignes = []
      for (let i = 0; i < 45; i++) lignes.push({ id: Number(p || 1) * 1000 + i, question: 'Q', opts: ['a', 'b'], theme: 'T', chapitre: 'C', partie: Number(p || 1), figure: null })
      return { ok: true, json: async () => lignes }
    }
    if (url.includes('examens_progression')) {
      const tent = (url.match(/tentative_id=eq\.([^&]+)/) || [])[1]
      if (method === 'POST') { db.prog = { ...JSON.parse(opts.body) }; return { ok: true, text: async () => '' } }
      if (method === 'GET') return { ok: true, json: async () => (db.prog && (!tent || db.prog.tentative_id === tent) ? [db.prog] : []) }
      if (method === 'PATCH') {
        const gte = (url.match(/heure_fin=gte\.([^&]+)/) || [])[1]
        const ok = db.prog && (!tent || db.prog.tentative_id === tent) && (!gte || RealDate.parse(db.prog.heure_fin) >= RealDate.parse(decodeURIComponent(gte)))
        if (ok) db.prog = { ...db.prog, ...JSON.parse(opts.body) }
        return { ok: true, json: async () => (ok ? [{ tentative_id: db.prog.tentative_id }] : []), text: async () => '' }
      }
      if (method === 'DELETE') { db.prog = null; return { ok: true, text: async () => '' } }
    }
    if (url.includes('examens_blancs')) {
      const corps = JSON.parse(opts.body)
      const tent = (url.match(/tentative_id=eq\.([^&]+)/) || [])[1]
      if (method === 'PATCH') {
        const l = db.blancs.find(b => b.tentative_id === tent && b.abandonne === true)
        if (l) Object.assign(l, corps)
        return { ok: true, json: async () => (l ? [l] : []) }
      }
      const exist = db.blancs.find(b => b.tentative_id === corps.tentative_id)
      const prefer = (opts.headers && opts.headers['Prefer']) || ''
      if (!exist) db.blancs.push(corps)
      else if (prefer.includes('merge-duplicates')) Object.assign(exist, corps)
      return { ok: true, text: async () => '' }
    }
    return { ok: true, json: async () => [] }
  }
}

async function appeler(handler, db, corps) {
  installFetch(db)
  console.log = () => {}
  console.error = () => {}
  let out = null
  const res = { setHeader() {}, status(c) { this.code = c; return this }, json(b) { out = { statut: this.code, ...b }; return this }, end() {} }
  try { await handler({ method: 'POST', body: { access_token: JETON, ...corps } }, res) } finally { console.log = vraiLog; console.error = vraiError }
  return out
}

async function testsHandler(questions) {
  global.Date = FakeDate
  const tmp = preparerCopies()
  process.env.SUPABASE_SERVICE_KEY = 'service-test'
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-test'
  const { default: handler } = await import(pathToFileURL(path.join(tmp, 'api/examen.mjs')).href)
  const parId = {}
  questions.forEach(q => { parId[q.id] = q })
  const justes = ids => ids.map(id => ({ id, reponse: bonneReponse(parId[id].reponse, parId[id].donnees) }))

  titre('3. demarrer (épreuve partie1)')
  let db = makeDB(questions)
  horloge = RealDate.parse('2026-12-20T14:00:00.000Z')
  const debut = horloge
  const d = await appeler(handler, db, { action: 'demarrer', epreuve: 'partie1' })
  check('demarrer réussit, 9 questions', d.statut === 200 && d.success && d.questions.length === 9 && d.total === 9, JSON.stringify({ s: d.statut, e: d.error }))
  check('duree_s = 1200 (20 min), heure_fin = maintenant + 20 min', d.duree_s === 1200 && RealDate.parse(d.heure_fin) === debut + 1200000)
  // Contrôle exact, indépendant du tirage : seules les colonnes prévues, des
  // données identiques à celles de la base (rien d'ajouté) et aucune trace de la
  // réponse. L'ancienne recherche du texte « "valeurs":[" » échouait à tort
  // (environ 1 fois sur 10) quand le tirage contenait « Range ces nombres… »,
  // dont les nombres à ranger s'appellent légitimement « valeurs ».
  const CLES_CLIENT = ['id', 'famille', 'bloc', 'format', 'enonce', 'consigne', 'donnees', 'figure', 'figure_url']
  const fuites = d.questions.filter(q => {
    const src = parId[q.id]
    return !src || Object.keys(q).some(k => !CLES_CLIENT.includes(k)) ||
      JSON.stringify(q.donnees) !== JSON.stringify(src.donnees || {}) ||
      JSON.stringify(q).includes(JSON.stringify(src.reponse)) || JSON.stringify(q).includes(JSON.stringify(src.explication))
  })
  check('aucune réponse ni explication envoyée', fuites.length === 0, fuites.map(q => q.id))
  // Le même contrôle sur les 79 questions, sans dépendre du tirage.
  check('questionPourClient : aucune réponse ni explication, données inchangées, sur les ' + questions.length + ' questions',
    questions.every(src => { const q = P1.questionPourClient(src); return Object.keys(q).every(k => CLES_CLIENT.includes(k)) && JSON.stringify(q.donnees) === JSON.stringify(src.donnees || {}) && !JSON.stringify(q).includes(JSON.stringify(src.reponse)) }))
  check('aucune colonne reponse ni explication demandée à la lecture élève', db.urls.filter(u => u.includes('examen_p1_questions')).every(u => !/select=\*|reponse|explication/.test(u)))
  check('progression écrite avec epreuve = partie1 et les 9 ids', db.prog && db.prog.epreuve === 'partie1' && db.prog.question_ids.length === 9 && db.prog.heure_fin === d.heure_fin)
  check('questions marquées vues (source examen_p1)', db.vues.length === 9 && db.vues.every(v => v.source === 'examen_p1'))
  check('diagnostic vues : appliqué', d.vues && d.vues.raison === 'applique' && d.vues.marquees === 9)
  check('élève : statut actif seulement', db.urls.some(u => u.includes('examen_p1_questions?statut=eq.actif')))
  const ids = d.questions.map(q => q.id)

  titre('Statut brouillon : prof seulement')
  const brouillons = questions.map(q => ({ ...q, statut: 'brouillon' }))
  let dbB = makeDB(brouillons)
  let r = await appeler(handler, dbB, { action: 'demarrer', epreuve: 'partie1' })
  check('élève + banque en brouillon : 503 banque_insuffisante, sans progression', r.statut === 503 && r.code === 'banque_insuffisante' && dbB.prog === null)
  dbB = makeDB(brouillons, { prof: true })
  r = await appeler(handler, dbB, { action: 'demarrer', epreuve: 'partie1' })
  check('prof + banque en brouillon : examen servi', r.statut === 200 && r.questions.length === 9)

  titre('progression puis enregistrer (tout juste)')
  horloge = debut + 8 * 60 * 1000
  r = await appeler(handler, db, { action: 'progression', tentative_id: d.tentative_id, reponses: justes(ids).slice(0, 4) })
  check('progression acceptée', r.statut === 200 && db.prog.reponses.length === 4)
  horloge = debut + 12 * 60 * 1000 + 30000
  const e = await appeler(handler, db, { action: 'enregistrer', epreuve: 'partie1', tentative_id: d.tentative_id, reponses: justes(ids), temps_secondes: 9999 })
  check('enregistrer : 9/9, aucune note sur 6 renvoyée', e.statut === 200 && e.score === 9 && e.total === 9 && !('note_sur_6' in e), JSON.stringify({ s: e.statut, sc: e.score, err: e.error }))
  check('temps calculé par le serveur (12 min 30), pas celui du client', e.temps_secondes === 750, String(e.temps_secondes))
  check('correction complète renvoyée après la remise', ids.every(id => e.correction[id] && e.correction[id].juste && e.correction[id].explication))
  const ligne = db.blancs[0]
  check('examens_blancs : epreuve partie1, total 9, score 9', ligne && ligne.epreuve === 'partie1' && ligne.total === 9 && ligne.score === 9 && ligne.abandonne === false)
  check('progression supprimée', db.prog === null)

  titre('Réponses partielles, doublons et ids étrangers')
  db = makeDB(questions)
  horloge = debut
  let d2 = await appeler(handler, db, { action: 'demarrer', epreuve: 'partie1' })
  const ids2 = d2.questions.map(q => q.id)
  const triche = [...justes(ids2.slice(0, 5)), ...justes(ids2.slice(0, 5)), { id: 999999, reponse: { valeur: '1' } }]
  horloge = debut + 5 * 60 * 1000
  r = await appeler(handler, db, { action: 'enregistrer', epreuve: 'partie1', tentative_id: d2.tentative_id, reponses: triche })
  check('5 justes, doublons et id étranger ignorés → 5/9', r.score === 5 && r.total === 9, JSON.stringify({ sc: r.score }))
  check('les 4 questions sans réponse ont leur correction', ids2.slice(5).every(id => r.correction[id] && r.correction[id].juste === false))

  titre('Hors délai : seules les réponses stockées comptent')
  db = makeDB(questions)
  horloge = debut
  d2 = await appeler(handler, db, { action: 'demarrer', epreuve: 'partie1' })
  const ids3 = d2.questions.map(q => q.id)
  const fin = RealDate.parse(d2.heure_fin)
  horloge = fin - 10000
  await appeler(handler, db, { action: 'progression', tentative_id: d2.tentative_id, reponses: justes(ids3).slice(0, 3) })
  horloge = fin + 61000
  r = await appeler(handler, db, { action: 'progression', tentative_id: d2.tentative_id, reponses: justes(ids3) })
  check('progression après heure_fin + 60 s : 409', r.statut === 409 && r.code === 'echeance_depassee')
  r = await appeler(handler, db, { action: 'enregistrer', epreuve: 'partie1', tentative_id: d2.tentative_id, reponses: justes(ids3) })
  check('enregistrer hors délai : 3/9, hors_delai', r.score === 3 && r.hors_delai === true)
  check('temps borné à 20:00', r.temps_secondes === 1200)

  titre('Reprise : en cours, puis soumission automatique')
  db = makeDB(questions)
  horloge = debut
  d2 = await appeler(handler, db, { action: 'demarrer', epreuve: 'partie1' })
  const ids4 = d2.questions.map(q => q.id)
  horloge = debut + 6 * 60 * 1000
  await appeler(handler, db, { action: 'progression', tentative_id: d2.tentative_id, reponses: justes(ids4).slice(0, 2) })
  horloge = debut + 7 * 60 * 1000
  r = await appeler(handler, db, { action: 'reprise' })
  check('reprise en cours : mêmes questions, même ordre, sans réponse', r.encours && !r.soumisAuto && r.epreuve === 'partie1' && r.questions.map(q => q.id).join() === ids4.join() && r.questions.every(q => !('reponse' in q)))
  check('reprise : duree_s = 1200, heure_fin inchangée, 2 réponses stockées', r.duree_s === 1200 && r.heure_fin === d2.heure_fin && r.reponses.length === 2)
  horloge = debut + 25 * 60 * 1000
  r = await appeler(handler, db, { action: 'reprise' })
  check('reprise après l\'échéance : soumission automatique, 2/9', r.soumisAuto === true && r.score === 2 && r.total === 9, JSON.stringify({ s: r.statut, e: r.error }))
  check('durée = jusqu\'à la dernière réponse (6 min)', r.temps_secondes === 360, String(r.temps_secondes))
  check('ligne examens_blancs partie1 écrite, progression supprimée', db.blancs.length === 1 && db.blancs[0].epreuve === 'partie1' && db.prog === null)

  titre('Abandon puis remise : la remise l\'emporte, jamais l\'inverse')
  db = makeDB(questions)
  horloge = debut
  d2 = await appeler(handler, db, { action: 'demarrer', epreuve: 'partie1' })
  const ids5 = d2.questions.map(q => q.id)
  r = await appeler(handler, db, { action: 'enregistrer', epreuve: 'partie1', tentative_id: d2.tentative_id, abandonne: true, reponses: [] })
  check('abandon : total 9, ligne abandonnée, progression gardée', r.statut === 200 && r.total === 9 && db.blancs[0].abandonne === true && db.blancs[0].epreuve === 'partie1' && db.prog !== null)
  r = await appeler(handler, db, { action: 'enregistrer', epreuve: 'partie1', tentative_id: d2.tentative_id, reponses: justes(ids5) })
  check('remise après abandon : 9/9, ligne terminée', r.score === 9 && db.blancs.length === 1 && db.blancs[0].abandonne === false && db.blancs[0].score === 9)
  r = await appeler(handler, db, { action: 'enregistrer', epreuve: 'partie1', tentative_id: d2.tentative_id, abandonne: true, reponses: [] })
  check('abandon tardif : le résultat reste 9/9', db.blancs[0].abandonne === false && db.blancs[0].score === 9)

  titre('L\'épreuve vient de la progression, pas du client')
  db = makeDB(questions)
  horloge = debut
  d2 = await appeler(handler, db, { action: 'demarrer', epreuve: 'partie1' })
  r = await appeler(handler, db, { action: 'enregistrer', tentative_id: d2.tentative_id, reponses: justes(d2.questions.map(q => q.id)) })
  check('enregistrer sans epreuve dans le corps : traité en partie1', r.score === 9 && r.total === 9 && db.blancs[0].epreuve === 'partie1')

  titre('Examen complet inchangé, épreuve écrite explicitement')
  db = makeDB(questions)
  db.prog = { user_id: SUB, tentative_id: 'ancienne', epreuve: 'partie1', question_ids: [1], reponses: [], heure_fin: new RealDate(debut + 60000).toISOString() }
  horloge = debut
  r = await appeler(handler, db, { action: 'demarrer' })
  check('demarrer sans epreuve : 20 questions de l\'examen complet', r.statut === 200 && r.questions.length === 20 && r.duree_s === 2400)
  check('progression réécrite avec epreuve = complet', db.prog.epreuve === 'complet')
  check('aucune lecture de examen_p1_questions', !db.urls.some(u => u.includes('examen_p1_questions')))
  check('questions vues marquées en source examen (pas examen_p1)', db.vues.length > 0 && db.vues.every(v => v.source === 'examen'))
  r = await appeler(handler, db, { action: 'enregistrer', tentative_id: r.tentative_id, abandonne: true, reponses: [] })
  check('abandon de l\'examen complet : total 20, epreuve complet', r.total === 20 && db.blancs[0].epreuve === 'complet')

  global.Date = RealDate
}

async function main() {
  const questions = lireQuestions()
  check('79 questions lues dans db/examen-p1-insertion.sql', questions.length === 79)
  testsCorrection(questions)
  testsTirage(questions)
  await testsHandler(questions)
  vraiLog(`\n${nbCas - ko}/${nbCas} contrôles réussis${ko ? ` — ${ko} ÉCHEC(S)` : ''}`)
  process.exit(ko ? 1 : 0)
}

main().catch(e => { console.error(e); process.exit(1) })
