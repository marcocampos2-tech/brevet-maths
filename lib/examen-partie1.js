// /lib/examen-partie1.js
//
// Examen blanc type Brevet — Partie 1 (automatismes, 20 minutes, 6 points).
// Décisions de CM du 14 et du 15/12/2026 :
//   • questions dans la table examen_p1_questions (79 questions, 16 familles) ;
//   • 9 questions par examen, recette 4 calcul + 2 géométrie + 3 autres, une
//     question au plus par famille ;
//   • au plus 2 questions à 2 étapes, placées parmi les 3 dernières (lettre
//     académique de Bordeaux, session 2027) ;
//   • correction en TOUT OU RIEN par question, détail case par case renvoyé
//     pour l'affichage seulement ;
//   • note sur 6 = bonnes réponses × 6 ÷ nombre de questions (toutes les
//     questions ont le même poids : le barème officiel n'est pas publié).
//
// Fonctions pures, sans réseau ni secret : le tirage, la normalisation des
// nombres et la correction. Le dialogue avec Supabase reste dans
// api/examen.js. Tests : `node lib/examen-partie1.manual-test.js`.
//
// CommonJS (module.exports), comme lib/questions-vues.js : api/examen.js
// l'importe en ESM nommé, Vercel s'en accommode (cf. CLAUDE.md).

const { melanger } = require('./tirage-familles.js')

const DUREE_P1_S = 20 * 60
const DUREE_P1_MS = DUREE_P1_S * 1000
const RECETTE = { calcul: 4, geometrie: 2, autres: 3 }
const NB_QUESTIONS = RECETTE.calcul + RECETTE.geometrie + RECETTE.autres
const MAX_DEUX_ETAPES = 2
const FIN_DEUX_ETAPES = 3 // les questions à 2 étapes vont parmi les 3 dernières

// ── Tirage ─────────────────────────────────────────────────────────
//
// questions : lignes de examen_p1_questions (id, famille, bloc, etapes…)
// dejaVues  : Set des ids déjà servis à l'élève (source 'examen_p1')
//
// Renvoie { questions, idsAPurger, etatsFamilles } :
//   • questions : les questions tirées, dans l'ordre de l'examen ;
//   • idsAPurger : ids des familles « épuisées » (toutes vues), à retirer de
//     questions_vues AVANT le marquage (ordre purge → tirage → marquage) ;
//   • etatsFamilles : { FAMILLE: 'filtre' | 'reboucle' } pour le diagnostic.
//
// Une famille dont toutes les questions ont été vues repart de zéro (reboucle)
// pour elle seule ; les autres familles ne sont pas touchées.
function tirerPartie1(questions, dejaVues = new Set(), alea = Math.random) {
  const parFamille = {}
  for (const q of questions) {
    if (!parFamille[q.famille]) parFamille[q.famille] = { bloc: q.bloc, questions: [] }
    parFamille[q.famille].questions.push(q)
  }

  // 1. Familles : une recette par bloc, familles tirées au hasard.
  const famillesChoisies = []
  for (const bloc of Object.keys(RECETTE)) {
    const dispo = Object.keys(parFamille).filter(f => parFamille[f].bloc === bloc)
    famillesChoisies.push(...melanger(dispo, alea).slice(0, RECETTE[bloc]))
  }

  // 2. Pour chaque famille, les questions encore non vues (ou toutes, si la
  //    famille est épuisée : reboucle).
  const idsAPurger = []
  const etatsFamilles = {}
  const candidates = {}
  for (const f of famillesChoisies) {
    const toutes = parFamille[f].questions
    const nonVues = toutes.filter(q => !dejaVues.has(q.id))
    if (nonVues.length > 0) {
      etatsFamilles[f] = 'filtre'
      candidates[f] = nonVues
    } else {
      etatsFamilles[f] = 'reboucle'
      candidates[f] = toutes
      idsAPurger.push(...toutes.map(q => q.id))
    }
  }

  // 3. Jusqu'à 2 familles fournissent une question à 2 étapes ; toutes les
  //    autres une question à 1 étape.
  const avecDeuxEtapes = melanger(famillesChoisies.filter(f => candidates[f].some(q => q.etapes === 2)), alea)
  const famillesDeux = new Set(avecDeuxEtapes.slice(0, MAX_DEUX_ETAPES))
  const uneEtape = []
  const deuxEtapes = []
  for (const f of famillesChoisies) {
    const veutDeux = famillesDeux.has(f)
    let pool = candidates[f].filter(q => (q.etapes === 2) === veutDeux)
    if (pool.length === 0) pool = candidates[f] // famille sans question du bon type : on prend ce qui existe
    const q = melanger(pool, alea)[0]
    if (q.etapes === 2 && deuxEtapes.length < MAX_DEUX_ETAPES) deuxEtapes.push(q)
    else uneEtape.push(q)
  }

  // 4. Ordre : questions à 1 étape mélangées, puis les questions à 2 étapes
  //    réparties au hasard parmi les 3 dernières places.
  const ordre = melanger(uneEtape, alea)
  const total = ordre.length + deuxEtapes.length
  const places = melanger([...Array(Math.min(FIN_DEUX_ETAPES, total)).keys()].map(k => total - 1 - k), alea)
    .slice(0, deuxEtapes.length)
    .sort((a, b) => a - b)
  places.forEach((place, k) => { ordre.splice(place, 0, deuxEtapes[k]) })

  return { questions: ordre, idsAPurger, etatsFamilles }
}

// ── Nombres ────────────────────────────────────────────────────────
//
// Normalise une saisie en écriture décimale canonique, ou null si elle n'est
// pas un nombre : espaces (y compris insécables) ignorées, virgule ou point,
// signe moins du clavier ou typographique, zéros inutiles retirés.
// Comparaison EXACTE sur ces chaînes : jamais de nombre à virgule flottante.
//   « 2 500 » → « 2500 » · « 17,50 » → « 17.5 » · « −0,40 » → « -0.4 » · « 007 » → « 7 »
function normaliserNombre(saisie) {
  if (saisie === null || saisie === undefined) return null
  let s = String(saisie).replace(/[\s  ]/g, '').replace(/−/g, '-').replace(',', '.')
  if (!/^[-+]?\d+(\.\d+)?$/.test(s)) return null
  let negatif = false
  if (s[0] === '-' || s[0] === '+') { negatif = s[0] === '-'; s = s.slice(1) }
  let [entier, decimal = ''] = s.split('.')
  entier = entier.replace(/^0+(?=\d)/, '')
  decimal = decimal.replace(/0+$/, '')
  const corps = decimal ? entier + '.' + decimal : entier
  if (/^0(\.0*)?$/.test(corps)) return '0'
  return (negatif ? '-' : '') + corps
}

function nombresEgaux(saisie, attendu) {
  const a = normaliserNombre(saisie)
  return a !== null && a === normaliserNombre(attendu)
}

// Entier attendu (exposant, borne d'encadrement) : la saisie doit être un nombre
// entier égal (« 05 » vaut 5, « 5,0 » aussi, « 5,5 » non).
function entiersEgaux(saisie, attendu) {
  return nombresEgaux(saisie, String(attendu))
}

// ── Correction ─────────────────────────────────────────────────────
//
// reponse : la réponse de l'élève, forme selon le format :
//   nombre   { valeur }                 fraction { num, den }   (signe porté par num)
//   sci      { mantisse, exposant }     p10      { exposant }
//   ordre    { ordre: [indices] }       encadre  { bas, haut }
//   deux     { valeurs: [a, b] }        coord    { x, y }
//   trous    { indices: [i, j…] }       choix    { valeur }
//
// Renvoie { juste, cases } : juste = tout ou rien ; cases = une valeur par case
// (true/false) pour afficher où se trouve l'erreur. Une réponse absente ou mal
// formée est fausse, jamais une exception.
function corrigerReponse(question, reponse) {
  const att = question && question.reponse
  const r = reponse && typeof reponse === 'object' ? reponse : {}
  if (!att || typeof att !== 'object') return { juste: false, cases: [] }
  let cases
  switch (att.type) {
    case 'nombre':
      cases = [Array.isArray(att.valeurs) && att.valeurs.some(v => nombresEgaux(r.valeur, v))]
      break
    case 'fraction':
      cases = [entiersEgaux(r.num, att.num), entiersEgaux(r.den, att.den)]
      break
    case 'sci':
      cases = [nombresEgaux(r.mantisse, att.mantisse), entiersEgaux(r.exposant, att.exposant)]
      break
    case 'p10':
      cases = [entiersEgaux(r.exposant, att.exposant)]
      break
    case 'ordre':
      cases = (att.ordre || []).map((v, k) => Array.isArray(r.ordre) && r.ordre[k] === v)
      break
    case 'encadre':
      cases = [entiersEgaux(r.bas, att.bas), entiersEgaux(r.haut, att.haut)]
      break
    case 'ensemble': {
      // Deux solutions dans l'ordre que l'élève veut : chaque solution attendue
      // doit être trouvée une fois, sans réutiliser une même saisie.
      const saisies = Array.isArray(r.valeurs) ? r.valeurs.map(normaliserNombre) : []
      const restantes = [...saisies]
      cases = (att.valeurs || []).map(v => {
        const k = restantes.indexOf(normaliserNombre(v))
        if (k < 0) return false
        restantes.splice(k, 1)
        return true
      })
      break
    }
    case 'coord':
      cases = [nombresEgaux(r.x, att.x), nombresEgaux(r.y, att.y)]
      break
    case 'trous':
      cases = (att.indices || []).map((v, k) => Array.isArray(r.indices) && r.indices[k] === v)
      break
    case 'choix':
      cases = [typeof r.valeur === 'string' && r.valeur === att.valeur]
      break
    default:
      return { juste: false, cases: [] }
  }
  return { juste: cases.length > 0 && cases.every(Boolean), cases }
}

// Correction d'un examen : reponses = [{ id, reponse }], questions = lignes
// complètes de examen_p1_questions (avec reponse et explication).
function corrigerPartie1(reponses, questions) {
  const parId = {}
  questions.forEach(q => { parId[q.id] = q })
  let nbOk = 0
  const familles = {}
  const questionsRatees = []
  const correction = {}
  for (const rep of reponses) {
    const q = parId[rep.id]
    if (!q) continue
    const { juste, cases } = corrigerReponse(q, rep.reponse)
    if (juste) nbOk++
    if (!familles[q.famille]) familles[q.famille] = { ok: 0, total: 0 }
    familles[q.famille].total++
    if (juste) familles[q.famille].ok++
    if (!juste && rep.reponse) questionsRatees.push(q.famille + ' — ' + String(q.enonce || '').slice(0, 60))
    correction[q.id] = { juste, cases, reponse: q.reponse, explication: q.explication }
  }
  return { nbOk, familles, questionsRatees, correction }
}

// Note sur 6, au dixième : 6 × bonnes ÷ nombre de questions.
function noteSur6(nbOk, total) {
  if (!total) return 0
  return Math.round((nbOk * 6 / total) * 10) / 10
}

// Forme envoyée au client avant la fin : jamais reponse ni explication.
function questionPourClient(q) {
  return {
    id: q.id,
    famille: q.famille,
    bloc: q.bloc,
    format: q.format,
    enonce: q.enonce,
    consigne: q.consigne || null,
    donnees: q.donnees || {},
    figure: q.figure || null,
    figure_url: q.figure_url || null
  }
}

module.exports = {
  DUREE_P1_S, DUREE_P1_MS, RECETTE, NB_QUESTIONS, MAX_DEUX_ETAPES, FIN_DEUX_ETAPES,
  tirerPartie1, normaliserNombre, nombresEgaux, corrigerReponse, corrigerPartie1, noteSur6, questionPourClient
}
