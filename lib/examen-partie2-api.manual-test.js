// /lib/examen-partie2-api.manual-test.js
//
// Test manuel isolé — `node lib/examen-partie2-api.manual-test.js` — à relancer
// après toute modification de la partie « Partie 2 » de api/examen.js ou de
// lib/examen-partie2.js. Aucune dépendance, aucun accès réseau.
//
// Le vrai api/examen.js est exécuté contre un faux Supabase en mémoire, avec
// une horloge simulée et les 28 exercices tels qu'en base (lib/examen-partie2-exercices.fixture.js) :
// - « Un exercice » (epreuve partie2_exo) réservé au compte prof ; 'partie2'
//   (Partie 2 complète) pas encore disponible ;
// - aucune réponse dans ce qui part avant la remise ;
// - exercices vus (source examen_p2), reboucle, choix d'un exercice par code ;
// - progression, reprise (même sujet, même ordre des choix), remise corrigée
//   par le serveur (demi-points), temps réel, plafond de 1 h, abandon ;
// - la Partie 1 n'est pas touchée (démarrage rapide).
//
// Même modèle que lib/examen-partie1.manual-test.js (copie des sources en .mjs
// dans un répertoire temporaire : ne pas ajouter "type": "module").

const fs = require('fs')
const os = require('os')
const path = require('path')
const { pathToFileURL } = require('url')

const RACINE = path.join(__dirname, '..')
let ko = 0, nbCas = 0
const vraiLog = console.log, vraiError = console.error
const check = (nom, cond, info = '') => {
  nbCas++
  if (!cond || process.env.VERBEUX) vraiLog(`${cond ? '  ok  ' : ' ÉCHEC'} ${nom}${info ? ' — ' + info : ''}`)
  if (!cond) ko++
}
const titre = t => { if (process.env.VERBEUX) vraiLog('\n── ' + t) }

const EXOS = require(path.join(RACINE, 'lib', 'examen-partie2-exercices.fixture.js'))(RACINE).map((e, i) => ({ ...e, id: 100 + i }))
const parCode = Object.fromEntries(EXOS.map(e => [e.code, e]))

const RealDate = Date
let horloge = RealDate.parse('2026-12-23T14:00:00.000Z')
class FakeDate extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(horloge) }
  static now() { return horloge }
}

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url')
const SUB = '11111111-2222-3333-4444-555555555555'
const JETON = `x.${b64({ sub: SUB })}.y`

function preparerCopies() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'examen-p2-'))
  fs.mkdirSync(path.join(tmp, 'api'))
  fs.mkdirSync(path.join(tmp, 'lib'))
  for (const f of ['questions-vues.js', 'tirage-familles.js', 'examen-score.js', 'auth-eleve.js', 'auth-token.js', 'gating.js', 'examen-partie1.js', 'examen-partie2.js']) {
    fs.copyFileSync(path.join(RACINE, 'lib', f), path.join(tmp, 'lib', f))
  }
  fs.copyFileSync(path.join(RACINE, 'api/examen.js'), path.join(tmp, 'api/examen.mjs'))
  return tmp
}

function makeDB({ prof = true, exos = EXOS } = {}) {
  return { exos, prof, prog: null, blancs: [], vues: [], urls: [], p1: [] }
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

function installFetch(db) {
  global.fetch = async (url, opts = {}) => {
    const method = opts.method || 'GET'
    db.urls.push(method + ' ' + url)
    if (url.includes('/auth/v1/admin/users/')) return { ok: true, json: async () => ({ id: SUB, app_metadata: db.prof ? { role: 'prof' } : {} }) }
    if (url.includes('/auth/v1/user')) return { ok: true, json: async () => ({ id: SUB, email: 'prof@test.fr', app_metadata: db.prof ? { role: 'prof' } : {} }) }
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
    if (url.includes('/rest/v1/profils')) return { ok: true, json: async () => [] } // compte prof : pas de ligne profils
    if (url.includes('examen_p2_exercices')) return { ok: true, json: async () => filtrer(url, db.exos) }
    if (url.includes('examen_p1_questions')) return { ok: true, json: async () => [] }
    if (url.includes('examens_progression')) {
      const tent = (url.match(/tentative_id=eq\.([^&]+)/) || [])[1]
      if (method === 'POST') { db.prog = { ...JSON.parse(opts.body) }; return { ok: !db.progEchoue, status: db.progEchoue ? 500 : 201, text: async () => '' } }
      if (method === 'GET') return { ok: true, json: async () => (db.prog && (!tent || db.prog.tentative_id === tent) ? [JSON.parse(JSON.stringify(db.prog))] : []) }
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
  if (!process.env.DEBUG) console.error = () => {}
  let out = null
  const res = { setHeader() {}, status(c) { this.code = c; return this }, json(b) { out = { statut: this.code, ...b }; return this }, end() {} }
  try { await handler({ method: 'POST', body: { access_token: JETON, ...corps } }, res) } finally { console.log = vraiLog; console.error = vraiError }
  return out
}

// Réponses justes au format envoyé par le navigateur : [{ partie, n, valeur }]
// Calcul construit : la bonne réponse affichée (« 4² × 0,8 ») découpée en étiquettes.
function enEtiquettes(exo, pid, n) {
  const et = exo.sujet.parties.find(p => p.id === pid).trous.find(t => t.n === n).saisie.etiquettes.slice().sort((a, b) => b.length - a.length)
  let s = exo.corrections.parties.find(p => p.id === pid).trous.find(t => t.n === n).reponse.replace(/\s/g, '')
  const out = []
  while (s.length) { const e = et.find(x => s.startsWith(x)); if (!e) throw new Error('étiquette introuvable : ' + s); out.push(e); s = s.slice(e.length) }
  return out
}
function listeJuste(exo) {
  const out = []
  for (const p of exo.reponses.parties) {
    const vals = {}
    for (const g of p.groupes) if (g.type === 'interchangeables') g.trous.forEach((n, i) => { vals[n] = i })
    for (const t of p.trous) {
      let v
      if (t.type === 'choix') v = t.bon || t.bons[0]
      else if (t.type === 'etiquettes' && t.mode === 'suite') v = t.acceptes[0]
      else if (t.type === 'etiquettes') v = enEtiquettes(exo, p.id, t.n)
      else if (t.type === 'nombre' || t.type === 'expression') v = t.acceptes[vals[t.n] || 0]
      else if (t.type === 'lecture') v = t.attendu
      else if (t.type === 'fraction') { const [a, b] = t.attendu.split('/'); v = { num: a.trim(), den: b.trim() } }
      else if (t.type === 'pythagore') v = { hyp: t.hyp, cotes: t.cotes }
      else if (t.type === 'rapport' && t.attendu) v = { num: t.attendu[0], den: t.attendu[1] }
      else continue // formule, décomposition : non utilisées dans ces tests
      out.push({ partie: p.id, n: t.n, valeur: v })
    }
  }
  return out
}

;(async () => {
  global.Date = FakeDate
  const tmp = preparerCopies()
  process.env.SUPABASE_SERVICE_KEY = 'service-test'
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-test'
  const { default: handler } = await import(pathToFileURL(path.join(tmp, 'api/examen.mjs')).href)
  const debut = horloge

  titre('Accès')
  let db = makeDB({ prof: false })
  let r = await appeler(handler, db, { action: 'demarrer', epreuve: 'partie2_exo' })
  check('élève : 403 reserve_prof, aucune progression', r.statut === 403 && r.code === 'reserve_prof' && db.prog === null)
  check('élève : aucun exercice lu', !db.urls.some(u => u.includes('examen_p2_exercices')))
  db = makeDB()
  r = await appeler(handler, db, { action: 'demarrer', epreuve: 'partie2' })
  check("'partie2' (complète) : pas encore disponible", r.statut === 400 && r.code === 'epreuve_indisponible' && db.prog === null)

  titre('Démarrer (prof)')
  db = makeDB()
  const d = await appeler(handler, db, { action: 'demarrer', epreuve: 'partie2_exo' })
  check('prof : exercice servi', d.statut === 200 && d.success && d.exercice && Array.isArray(d.exercice.parties), JSON.stringify({ s: d.statut, e: d.error }))
  const exo = EXOS.find(e => e.id === d.exercice.id)
  check('aucune donnée de réponse ni de correction envoyée', !/"(bon|acceptes|attendu|hyp|cotes|facteurs|resultats|min|max|explication|attendue)"/.test(JSON.stringify(d)))
  check('durée conseillée 35 min, plafond 1 h', d.duree_conseillee_s === 2100 && d.plafond_s === 3600 && RealDate.parse(d.heure_fin) === debut + 3600000 && RealDate.parse(d.heure_debut) === debut)
  check('progression : partie2_exo, id de l\'exercice, heure_fin = départ + 1 h', db.prog && db.prog.epreuve === 'partie2_exo' && db.prog.question_ids[0] === exo.id && db.prog.heure_fin === d.heure_fin)
  check('exercice marqué vu (source examen_p2)', db.vues.length === 1 && db.vues[0].source === 'examen_p2' && db.vues[0].question_id === exo.id)
  check('prof : exercices actif et brouillon lus', db.urls.some(u => u.includes('examen_p2_exercices?statut=in.(actif,brouillon)')))

  titre('Tirage sans répétition puis reboucle')
  db = makeDB()
  const servis = []
  for (let k = 0; k < 28; k++) {
    const x = await appeler(handler, db, { action: 'demarrer', epreuve: 'partie2_exo' })
    servis.push(x.exercice.id)
  }
  check('28 démarrages : les 28 exercices, sans répétition', new Set(servis).size === 28)
  const x29 = await appeler(handler, db, { action: 'demarrer', epreuve: 'partie2_exo' })
  check('29e : reboucle (liste effacée puis exercice marqué)', x29.vues.reboucle === true && db.vues.length === 1)

  titre('Choix par code (prof)')
  db = makeDB()
  r = await appeler(handler, db, { action: 'demarrer', epreuve: 'partie2_exo', code: 'G7' })
  check('code G7 : G7 servi, non marqué vu', r.exercice.id === parCode.G7.id && db.vues.length === 0 && r.vues.raison === 'choix_prof')
  r = await appeler(handler, db, { action: 'demarrer', epreuve: 'partie2_exo', code: 'Z9' })
  check('code invalide ignoré : tirage normal', r.statut === 200 && r.exercice)
  r = await appeler(handler, makeDB({ exos: EXOS.filter(e => e.code !== 'G7') }), { action: 'demarrer', epreuve: 'partie2_exo', code: 'G7' })
  check('code absent de la banque : 404', r.statut === 404 && r.code === 'exercice_introuvable')
  r = await appeler(handler, makeDB({ exos: [] }), { action: 'demarrer', epreuve: 'partie2_exo' })
  check('banque vide : 503', r.statut === 503 && r.code === 'banque_insuffisante')
  const dbE = makeDB(); dbE.progEchoue = true
  r = await appeler(handler, dbE, { action: 'demarrer', epreuve: 'partie2_exo' })
  check('écriture de la progression refusée : pas de démarrage (500)', r.statut === 500)

  titre('Progression, reprise, remise')
  horloge = debut
  db = makeDB()
  const g7 = parCode.G7
  const dg = await appeler(handler, db, { action: 'demarrer', epreuve: 'partie2_exo', code: 'G7' })
  const juste = listeJuste(g7)
  horloge = debut + 10 * 60000
  r = await appeler(handler, db, { action: 'progression', tentative_id: dg.tentative_id, reponses: juste.slice(0, 3) })
  check('progression acceptée', r.statut === 200 && db.prog.reponses.length === 3)
  horloge = debut + 20 * 60000
  const rep = await appeler(handler, db, { action: 'reprise' })
  check('reprise : même sujet, même ordre des choix', rep.encours && JSON.stringify(rep.exercice) === JSON.stringify(dg.exercice))
  check('reprise : saisies stockées et heure de départ', rep.reponses.length === 3 && RealDate.parse(rep.heure_debut) === debut && rep.duree_conseillee_s === 2100)
  check('reprise : aucune donnée de réponse', !/"(bon|acceptes|attendu|explication|attendue)"/.test(JSON.stringify(rep)))
  horloge = debut + 41 * 60000 // après les 35 min conseillées : pas de rendu automatique, remise acceptée
  const fausse = juste.map(e => e.partie === '3a' && e.n === 3 ? { ...e, valeur: '40,3' } : e)
  const e = await appeler(handler, db, { action: 'enregistrer', tentative_id: dg.tentative_id, reponses: fausse, score: 999, points: 999 })
  check('remise : corrigée par le serveur (3,5 / 4), score du client ignoré', e.statut === 200 && e.correction.points === 3.5 && e.correction.max === 4, JSON.stringify({ s: e.statut, p: e.correction && e.correction.points, err: e.error }))
  check('temps réel : 41 min (au-delà des 35 min conseillées)', e.temps_secondes === 41 * 60)
  const q3a = e.correction.parties.find(p => p.id === '3a')
  check('correction : trou ③ faux avec sa bonne réponse, rédaction et explication', q3a.trous.find(t => t.n === 3).etat === 'faux' && q3a.trous.find(t => t.n === 3).reponse === '40,2' && q3a.attendue && q3a.explication && q3a.raisonnement === true && q3a.resultat === false)
  check('correction : rôle de chaque trou (conclusion de Q3b)', e.correction.parties.find(p => p.id === '3b').trous.find(t => t.n === 3).role === 'conclusion')
  const ligne = db.blancs[0]
  check('examens_blancs : partie2_exo, score 3,5, total 4, exercice posé', ligne && ligne.epreuve === 'partie2_exo' && ligne.score === 3.5 && ligne.total === 4 && ligne.abandonne === false && ligne.questions_posees[0] === g7.id)
  check('examens_blancs : détail par partie et partie incomplète', ligne.scores_themes.code === 'G7' && ligne.scores_themes.parties.length === 4 && ligne.questions_ratees.length === 1 && ligne.questions_ratees[0].startsWith('Q3a — '))
  check('progression supprimée', db.prog === null)
  r = await appeler(handler, db, { action: 'enregistrer', epreuve: 'partie2_exo', tentative_id: dg.tentative_id, reponses: juste })
  check('deuxième remise : 409 tentative_introuvable, rien écrit', r.statut === 409 && r.code === 'tentative_introuvable' && db.blancs.length === 1)

  { // ordre des choix stable entre démarrage et reprise (G1 : choix mélangés)
    horloge = debut
    const dbo = makeDB()
    const d1 = await appeler(handler, dbo, { action: 'demarrer', epreuve: 'partie2_exo', code: 'G1' })
    const r1 = await appeler(handler, dbo, { action: 'reprise' })
    const melanges = d1.exercice.parties.flatMap(p => p.trous).filter(t => t.saisie.type === 'choix' && !t.saisie.ordre_naturel).length
    check(`G1 : reprise avec le même ordre des ${melanges} choix mélangés`, melanges > 0 && JSON.stringify(r1.exercice) === JSON.stringify(d1.exercice))
    const d2 = await appeler(handler, dbo, { action: 'demarrer', epreuve: 'partie2_exo', code: 'G1' })
    check('G1 : une autre tentative donne un autre ordre', JSON.stringify(d2.exercice) !== JSON.stringify(d1.exercice))
  }

  titre('Saisies étrangères ignorées')
  horloge = debut
  db = makeDB()
  const dj = await appeler(handler, db, { action: 'demarrer', epreuve: 'partie2_exo', code: 'G7' })
  const triche = [...listeJuste(g7), { partie: '9z', n: 1, valeur: 'x' }, { partie: '1', n: 99, valeur: 'x' }, { partie: '1', n: 1, valeur: 'a'.repeat(5000) }, null, 42]
  r = await appeler(handler, db, { action: 'enregistrer', tentative_id: dj.tentative_id, reponses: triche })
  check('trous inexistants et valeur trop longue ignorés, aucune exception (4 / 4)', r.statut === 200 && r.correction.points === 4, String(r.correction && r.correction.points))

  titre('Plafond de 1 h')
  horloge = debut
  db = makeDB()
  const dp = await appeler(handler, db, { action: 'demarrer', epreuve: 'partie2_exo', code: 'G7' })
  horloge = debut + 30 * 60000
  await appeler(handler, db, { action: 'progression', tentative_id: dp.tentative_id, reponses: listeJuste(g7).filter(x => x.partie === '1') })
  horloge = debut + 62 * 60000
  r = await appeler(handler, db, { action: 'progression', tentative_id: dp.tentative_id, reponses: listeJuste(g7) })
  check('progression après plafond + marge : 409 echeance_depassee', r.statut === 409 && r.code === 'echeance_depassee')
  r = await appeler(handler, db, { action: 'enregistrer', tentative_id: dp.tentative_id, reponses: listeJuste(g7) })
  check('remise après le plafond : seules les réponses stockées comptent (1 / 4), hors_delai', r.statut === 200 && r.hors_delai === true && r.correction.points === 1, String(r.correction && r.correction.points))
  check('temps borné à 1 h', r.temps_secondes === 3600)

  titre('Reprise après le plafond : rendu automatique')
  horloge = debut
  db = makeDB()
  const da = await appeler(handler, db, { action: 'demarrer', epreuve: 'partie2_exo', code: 'G7' })
  horloge = debut + 5 * 60000
  await appeler(handler, db, { action: 'progression', tentative_id: da.tentative_id, reponses: listeJuste(g7) })
  horloge = debut + 3 * 3600000
  r = await appeler(handler, db, { action: 'reprise' })
  check('reprise : soumission automatique avec les réponses stockées (4 / 4)', r.soumisAuto === true && r.correction.points === 4 && db.blancs.length === 1 && db.blancs[0].score === 4 && db.prog === null, JSON.stringify({ s: r.statut, e: r.error }))

  titre('Abandon')
  horloge = debut
  db = makeDB()
  const dab = await appeler(handler, db, { action: 'demarrer', epreuve: 'partie2_exo', code: 'C1' })
  horloge = debut + 7 * 60000
  r = await appeler(handler, db, { action: 'enregistrer', tentative_id: dab.tentative_id, abandonne: true, definitif: true })
  check('abandon : 0 point, total = nombre de parties, progression supprimée', r.statut === 200 && db.blancs[0].abandonne === true && db.blancs[0].score === 0 && db.blancs[0].total === parCode.C1.reponses.parties.length && db.blancs[0].epreuve === 'partie2_exo' && db.prog === null)

  titre('Autres épreuves inchangées')
  db = makeDB()
  r = await appeler(handler, db, { action: 'demarrer', epreuve: 'partie1' })
  check('partie1 : toujours routée vers la Partie 1 (banque vide → 503)', r.statut === 503 && r.code === 'banque_insuffisante' && !db.urls.some(u => u.includes('examen_p2_exercices')))

  global.Date = RealDate
  vraiLog(`\n${nbCas} contrôles — ${ko ? ko + ' ÉCHEC(S)' : 'tout est bon'}`)
  process.exit(ko ? 1 : 0)
})().catch(e => { console.log = vraiLog; console.error = vraiError; console.error(e); process.exit(1) })
