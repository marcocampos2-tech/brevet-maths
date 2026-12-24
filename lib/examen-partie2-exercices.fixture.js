// lib/examen-partie2-exercices.fixture.js — les 28 exercices de la Partie 2 tels qu'en base
//
// Utilisé seulement par les tests. Les lignes viennent de db/examen-p2-insertion.sql
// (exécuté le 23/12/2026 : code, thème, modèle, statut), puis sujet, reponses,
// corrections et nb_trous sont remplacés par ceux de db/examen-p2-contenu.sql
// (rédaction guidée, fiche validée le 24/12/2026), puis par ceux de
// db/examen-p2-retours.sql puis db/examen-p2-retours-2.sql pour les exercices qu'ils
// modifient (retours du 24/12/2026), dans l'ordre où ces fichiers s'exécutent en base.

'use strict'

const fs = require('fs')
const path = require('path')

function jsonDe(fichier) {
  return JSON.parse(fs.readFileSync(fichier, 'utf8').split('$json$')[1])
}

module.exports = function lireExercices(racine = path.join(__dirname, '..')) {
  const base = jsonDe(path.join(racine, 'db', 'examen-p2-insertion.sql'))
  const contenu = Object.fromEntries(jsonDe(path.join(racine, 'db', 'examen-p2-contenu.sql')).map(e => [e.code, e]))
  for (const f of ['examen-p2-retours.sql', 'examen-p2-retours-2.sql']) {
    for (const e of jsonDe(path.join(racine, 'db', f))) {
      if (!contenu[e.code]) throw new Error('exercice inconnu dans ' + f + ' : ' + e.code)
      contenu[e.code] = e
    }
  }
  return base.map((e, i) => {
    const c = contenu[e.code]
    if (!c) throw new Error('exercice absent de examen-p2-contenu.sql : ' + e.code)
    return { id: i + 1, statut: 'brouillon', ...e, sujet: c.sujet, reponses: c.reponses, corrections: c.corrections, nb_trous: c.nb_trous }
  })
}
