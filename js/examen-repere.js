// /js/examen-repere.js
//
// Examen blanc type Brevet, Partie 1 : repère « réussi » et lecture des
// résultats enregistrés (décisions de CM du 16/12/2026). Source unique pour
// examen.html (via js/examen-partie1.js), prof.html, suivi-parent.html et
// l'email au parent (lib/email-examen-p1.js).
//
// Règle : un examen est « réussi » à partir de 70 % de bonnes réponses, la
// même règle qu'une session de quiz (au moins 4 sur 5). Sur 9 questions :
// au moins 7. Aucune note, aucun pourcentage affiché, jamais le mot « acquis »
// (réservé aux 5 sessions réussies d'un niveau du quiz).
//
// Un SEUL nom global : window.ExamenRepere (dans un navigateur). Sous Node,
// le même objet est exporté par module.exports.
// Partie 2, un exercice (epreuve 'partie2_exo', 24/12/2026) : score en
// points, au demi-point (« 2,5 points sur 4 »), total = nombre de questions ;
// réussi à partir de 70 % des points, même calcul que le serveur
// (lib/examen-partie2.js : points × 10 >= max × 7). scores_themes =
// { code, theme, parties } ; questions_ratees = « Q3a — notion ».
// Tests : node lib/examen-repere.manual-test.js

(function () {
  'use strict'

  var SEUIL_PCT = 70

  // Ordre d'affichage des notions « À revoir » : calcul, géométrie, autres.
  var FAMILLES = {
    FRAC: { nom: 'Fractions', bloc: 'calcul' },
    PUIS: { nom: 'Puissances', bloc: 'calcul' },
    DEC: { nom: 'Nombres relatifs et décimaux', bloc: 'calcul' },
    ARITH: { nom: 'Arithmétique', bloc: 'calcul' },
    RAC: { nom: 'Racines carrées', bloc: 'calcul' },
    LITT: { nom: 'Calcul littéral', bloc: 'calcul' },
    EQ: { nom: 'Équations', bloc: 'calcul' },
    LONG: { nom: 'Longueurs', bloc: 'geometrie' },
    TRANSF: { nom: 'Transformations', bloc: 'geometrie' },
    MESURE: { nom: 'Grandeurs et mesures', bloc: 'geometrie' },
    ANGLE: { nom: 'Angles', bloc: 'geometrie' },
    TRIGO: { nom: 'Trigonométrie', bloc: 'geometrie' },
    PROP: { nom: 'Proportionnalité', bloc: 'autres' },
    DONN: { nom: 'Statistiques', bloc: 'autres' },
    FONC: { nom: 'Fonctions', bloc: 'autres' },
    ALGO: { nom: 'Algorithmique', bloc: 'autres' }
  }
  var BLOCS = [
    { cle: 'calcul', nom: 'Nombres et calculs', court: 'Calcul' },
    { cle: 'geometrie', nom: 'Géométrie', court: 'Géométrie' },
    { cle: 'autres', nom: 'Données, fonctions, algo', court: 'Autres', long: 'Données, fonctions, algorithmique' }
  ]

  function entier(v) {
    var n = Number(v)
    return Number.isFinite(n) ? Math.round(n) : 0
  }

  // Même calcul que la vue niveaux_sous_theme : round(score/total*100) >= 70.
  function estReussi(score, total) {
    var t = entier(total)
    if (t <= 0) return false
    return Math.round(entier(score) / t * 100) >= SEUIL_PCT
  }

  // Plus petit nombre de bonnes réponses qui atteint le seuil (7 sur 9).
  function minimumReussi(total) {
    var t = entier(total)
    for (var k = 0; k <= t; k++) if (estReussi(k, t)) return k
    return t
  }

  function estPartie1(e) { return !!e && e.epreuve === 'partie1' }
  function estPartie2(e) { return !!e && e.epreuve === 'partie2_exo' }

  // Points de la Partie 2 : nombre arrondi au demi-point, écrit à la française
  // (« 2,5 », « 3 »). Valeur illisible : 0.
  function demiPoints(v) {
    var n = Number(v)
    return Number.isFinite(n) && n > 0 ? Math.round(n * 2) / 2 : 0
  }
  function points(v) { return String(demiPoints(v)).replace('.', ',') }

  // Réussi : au moins 70 % des points (comparaison en dixièmes, sans flottant).
  function estReussiPoints(score, total) {
    var t = entier(total)
    return t > 0 && Math.round(demiPoints(score) * 10) >= t * 7
  }
  // Objectif en points : 70 % arrondi au demi-point supérieur (3 sur 4, 3,5 sur 5).
  function minimumPoints(total) { return Math.ceil(entier(total) * 1.4 - 1e-9) / 2 }

  function themeP2(e) {
    var st = e && e.scores_themes
    return st && typeof st === 'object' && typeof st.theme === 'string' ? st.theme : ''
  }
  function codeP2(e) {
    var st = e && e.scores_themes
    return st && typeof st === 'object' && typeof st.code === 'string' ? st.code : ''
  }
  // Questions incomplètes de la Partie 2, telles qu'enregistrées (« Q3a — notion »).
  function aRevoirP2(e) {
    var q = e && e.questions_ratees
    return Array.isArray(q) ? q.filter(function (x) { return typeof x === 'string' && x.trim() }) : []
  }

  function nomFamille(code) { return FAMILLES[code] ? FAMILLES[code].nom : String(code || '') }

  // scores_themes de la Partie 1 : { FAMILLE: { ok, total } }. Valeurs mal
  // formées ignorées (la colonne vient d'une écriture serveur, mais une ligne
  // ancienne ou corrompue ne doit jamais casser une page).
  function lignesFamilles(scoresThemes) {
    var st = scoresThemes && typeof scoresThemes === 'object' ? scoresThemes : {}
    return Object.keys(FAMILLES).filter(function (code) {
      var v = st[code]
      return v && typeof v === 'object' && entier(v.total) > 0
    }).map(function (code) {
      var v = st[code]
      return { code: code, nom: FAMILLES[code].nom, bloc: FAMILLES[code].bloc, ok: Math.max(0, Math.min(entier(v.ok), entier(v.total))), total: entier(v.total) }
    })
  }

  // Résultats par bloc, dans l'ordre de BLOCS ; un bloc sans question est omis.
  function blocs(scoresThemes) {
    var lignes = lignesFamilles(scoresThemes)
    return BLOCS.map(function (b) {
      var l = lignes.filter(function (x) { return x.bloc === b.cle })
      return { cle: b.cle, nom: b.nom, court: b.court, long: b.long || b.nom, ok: l.reduce(function (n, x) { return n + x.ok }, 0), total: l.reduce(function (n, x) { return n + x.total }, 0) }
    }).filter(function (b) { return b.total > 0 })
  }

  // Noms des notions dont au moins une question est fausse.
  // ordreFamilles (facultatif) : codes de famille dans l'ordre des questions de
  // l'examen (Q1 à Q9), pour lister les notions comme l'écran de résultat de
  // l'élève (16/12/2026). Une famille absente de l'ordre garde sa place
  // habituelle, après les autres ; sans ordre : calcul, géométrie, autres.
  function aRevoir(scoresThemes, ordreFamilles) {
    var lignes = lignesFamilles(scoresThemes).filter(function (x) { return x.ok < x.total })
    if (Array.isArray(ordreFamilles) && ordreFamilles.length) {
      var rang = function (code) { var i = ordreFamilles.indexOf(code); return i < 0 ? ordreFamilles.length : i }
      lignes = lignes.map(function (x, i) { return { x: x, i: i } })
        .sort(function (a, b) { return rang(a.x.code) - rang(b.x.code) || a.i - b.i })
        .map(function (o) { return o.x })
    }
    return lignes.map(function (x) { return x.nom })
  }

  // « Calcul 3/4 · Géométrie 2/2 · Autres 2/3 »
  function texteBlocs(scoresThemes) {
    return blocs(scoresThemes).map(function (b) { return b.court + ' ' + b.ok + '/' + b.total }).join(' · ')
  }

  // Phrase d'historique (élève et parent), sans HTML :
  //   Partie 1 : « 7 bonnes réponses sur 9 » (reussi vrai ou faux)
  //   Partie 2 : « 2,5 points sur 4 » + theme (« Géométrie »)
  //   ancien   : « 13 bonnes sur 20 » + ancien: true
  function resume(e) {
    var p1 = estPartie1(e), p2 = estPartie2(e)
    if (p2) {
      return {
        partie1: false, partie2: true, ancien: false,
        reussi: estReussiPoints(e.score, e.total),
        texte: points(e.score) + ' points sur ' + entier(e.total),
        theme: themeP2(e)
      }
    }
    return {
      partie1: p1,
      partie2: false,
      ancien: !p1,
      reussi: p1 && estReussi(e.score, e.total),
      texte: p1 ? entier(e.score) + ' bonnes réponses sur ' + entier(e.total) : entier(e.score) + ' bonnes sur ' + entier(e.total)
    }
  }

  // Repère d'une ligne d'examens_blancs, quelle que soit l'épreuve
  // (l'ancien examen n'a pas de repère : false).
  function reussiExamen(e) {
    if (estPartie2(e)) return estReussiPoints(e.score, e.total)
    if (estPartie1(e)) return estReussi(e.score, e.total)
    return false
  }

  var api = {
    SEUIL_PCT: SEUIL_PCT, FAMILLES: FAMILLES, BLOCS: BLOCS,
    estReussi: estReussi, minimumReussi: minimumReussi, estPartie1: estPartie1, nomFamille: nomFamille,
    lignesFamilles: lignesFamilles, blocs: blocs, aRevoir: aRevoir, texteBlocs: texteBlocs, resume: resume,
    estPartie2: estPartie2, points: points, estReussiPoints: estReussiPoints, minimumPoints: minimumPoints,
    themeP2: themeP2, codeP2: codeP2, aRevoirP2: aRevoirP2, reussiExamen: reussiExamen
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  if (typeof window !== 'undefined') window.ExamenRepere = api
})()
