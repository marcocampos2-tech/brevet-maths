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
  //   ancien   : « 13 bonnes sur 20 » + ancien: true
  function resume(e) {
    var p1 = estPartie1(e)
    return {
      partie1: p1,
      ancien: !p1,
      reussi: p1 && estReussi(e.score, e.total),
      texte: p1 ? entier(e.score) + ' bonnes réponses sur ' + entier(e.total) : entier(e.score) + ' bonnes sur ' + entier(e.total)
    }
  }

  var api = {
    SEUIL_PCT: SEUIL_PCT, FAMILLES: FAMILLES, BLOCS: BLOCS,
    estReussi: estReussi, minimumReussi: minimumReussi, estPartie1: estPartie1, nomFamille: nomFamille,
    lignesFamilles: lignesFamilles, blocs: blocs, aRevoir: aRevoir, texteBlocs: texteBlocs, resume: resume
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  if (typeof window !== 'undefined') window.ExamenRepere = api
})()
