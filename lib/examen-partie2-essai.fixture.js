// lib/examen-partie2-essai.fixture.js — exercice d'essai de la rédaction guidée
//
// Utilisé seulement par les tests (lib/examen-partie2.manual-test.js et
// lib/examen-partie2-page.manual-test.js) : il n'est jamais écrit en base.
// Une partie par nouveauté de la conception validée le 24/12/2026 :
//   1. étiquettes, mode « suite » : propriété (dont un morceau avec apostrophe)
//      et série à ranger ;
//   2. étiquettes, mode « calcul » (opérations demandées) et nombre égal au
//      calcul (egal_a, C4 Q1 : 126 ÷ 12 ou 210 ÷ 12) ;
//   3. choix à plusieurs bonnes réponses (cos, sin, tan) et réponses qui en
//      dépendent (acceptes_si sur une fraction de côtés et une fraction de valeurs) ;
//   4. Thalès avec valeurs (doit_contenir) ;
//   5. égalité de Pythagore avec valeurs et développement non réduit.

'use strict'

const PROPRIETE = ['si deux droites', 'sont perpendiculaires', "à une même droite d'un plan,", 'alors elles', 'sont parallèles']

module.exports = {
  id: 9001,
  code: 'ESSAI',
  theme: 'Essai',
  statut: 'brouillon',
  sujet: {
    version: 1,
    enonce_html: '<p>Exercice d\'essai de la rédaction guidée.</p>',
    parties: [
      {
        id: '1', consigne: '1. Propriété et série.', consigne2: null, langue: true, blocs_html: '',
        lignes: ["D'après ①, les droites sont parallèles.", 'Série rangée : ②'],
        trous: [
          { n: 1, titre: 'La propriété', saisie: { type: 'etiquettes', mode: 'suite', etiquettes: PROPRIETE.concat(['sont sécantes', 'à deux droites']) } },
          { n: 2, titre: 'La série rangée', saisie: { type: 'etiquettes', mode: 'suite', mot: 'série', etiquettes: ['20', '10', '16', '15', '16'] } }
        ]
      },
      {
        id: '2', consigne: '2. Calculs construits.', consigne2: null, langue: false, blocs_html: '',
        lignes: ['Moyenne = (①) ÷ 25', 'Avec 12 sachets : ② = ③.'],
        trous: [
          { n: 1, titre: 'Le calcul', saisie: { type: 'etiquettes', mode: 'calcul', etiquettes: ['0', '1', '2', '3', '4', '5', '6', '8', '×', '+'] } },
          { n: 2, titre: 'Le calcul', saisie: { type: 'etiquettes', mode: 'calcul', etiquettes: ['126', '210', '12', '÷', '×'] } },
          { n: 3, titre: 'Nombre', saisie: { type: 'nombre', signe: false } }
        ]
      },
      {
        id: '3', consigne: "3. Mesure de l'angle ∠ABC.", consigne2: null, langue: false, blocs_html: '',
        lignes: ['On utilise ① de l\'angle ∠ABC.', '①(∠ABC) = ②.', 'On remplace : ①(∠ABC) = ③.', 'Donc ∠ABC ≈ ④ °.'],
        trous: [
          { n: 1, titre: 'Le rapport utilisé', saisie: { type: 'choix', ordre_naturel: true, choix: [{ id: 'c1', texte: 'cos' }, { id: 'c2', texte: 'sin' }, { id: 'c3', texte: 'tan' }] } },
          { n: 2, titre: 'Fraction à construire : □ / □', saisie: { type: 'rapport', etiquettes: ['AB', 'AC', 'BC'] } },
          { n: 3, titre: 'Fraction à construire : □ / □', saisie: { type: 'rapport', etiquettes: ['6', '8', '10'] } },
          { n: 4, titre: 'Nombre', saisie: { type: 'nombre', signe: false } }
        ]
      },
      {
        id: '4', consigne: '4. Calculer MN.', consigne2: null, langue: false, blocs_html: '',
        lignes: ['On remplace par les longueurs connues : ① = ②.', 'Donc MN = ③ cm.'],
        trous: [
          { n: 1, titre: 'Fraction à construire : □ / □', saisie: { type: 'rapport', etiquettes: ['4,5', '6', '8', '10', 'MN'] } },
          { n: 2, titre: 'Fraction à construire : □ / □', saisie: { type: 'rapport', etiquettes: ['4,5', '6', '8', '10', 'MN'] } },
          { n: 3, titre: 'Nombre', saisie: { type: 'nombre', signe: false } }
        ]
      },
      {
        id: '5', consigne: '5. Pythagore et développement.', consigne2: null, langue: false, blocs_html: '',
        lignes: ['On remplace par les longueurs connues : ①.', '(x + 3)(x − 1) = ②'],
        trous: [
          { n: 1, titre: "L'égalité à construire : □² = □² + □²", saisie: { type: 'pythagore', etiquettes: ['20', '16', '12', 'DE'] } },
          { n: 2, titre: 'Expression', saisie: { type: 'expression', exposant: true } }
        ]
      }
    ]
  },
  reponses: {
    version: 1,
    parties: [
      {
        id: '1', bareme: 'mixte', arrondi: false, groupes: [],
        trous: [
          { n: 1, role: 'raisonnement', type: 'etiquettes', mode: 'suite', acceptes: [PROPRIETE] },
          { n: 2, role: 'resultat', type: 'etiquettes', mode: 'suite', acceptes: [['10', '15', '16', '16', '20']] }
        ]
      },
      {
        id: '2', bareme: 'mixte', arrondi: false, groupes: [],
        trous: [
          { n: 1, role: 'raisonnement', type: 'etiquettes', mode: 'calcul', valeurs: ['53'], operations: ['×'] },
          { n: 2, role: 'raisonnement', type: 'etiquettes', mode: 'calcul', valeurs: ['10,5', '17,5'], operations: ['÷'] },
          { n: 3, role: 'resultat', type: 'nombre', acceptes: ['10,5', '17,5'], egal_a: 2 }
        ]
      },
      {
        id: '3', bareme: 'mixte', arrondi: true, groupes: [],
        trous: [
          { n: 1, role: 'raisonnement', type: 'choix', bons: ['c1', 'c2', 'c3'] },
          {
            n: 2, role: 'raisonnement', type: 'rapport', attendu: null,
            acceptes_si: [
              { si: { trou: 1, valeur: 'c1' }, attendu: ['AB', 'BC'] },
              { si: { trou: 1, valeur: 'c2' }, attendu: ['AC', 'BC'] },
              { si: { trou: 1, valeur: 'c3' }, attendu: ['AC', 'AB'] }
            ]
          },
          {
            n: 3, role: 'raisonnement', type: 'rapport', attendu: null,
            acceptes_si: [
              { si: { trou: 1, valeur: 'c1' }, attendu: ['6', '10'] },
              { si: { trou: 1, valeur: 'c2' }, attendu: ['8', '10'] },
              { si: { trou: 1, valeur: 'c3' }, attendu: ['8', '6'] }
            ]
          },
          { n: 4, role: 'resultat', type: 'nombre', acceptes: ['53'] }
        ]
      },
      {
        id: '4', bareme: 'mixte', arrondi: false,
        trous: [
          { n: 1, role: 'raisonnement', type: 'rapport', attendu: ['4,5', '6'] },
          { n: 2, role: 'raisonnement', type: 'rapport', attendu: ['MN', '10'] },
          { n: 3, role: 'resultat', type: 'nombre', acceptes: ['7,5', '15/2'] }
        ],
        groupes: [{ type: 'thales', trous: [1, 2], couples: [['4,5', '6'], ['6', '8'], ['MN', '10']], doit_contenir: ['MN'] }]
      },
      {
        id: '5', bareme: 'resultat', arrondi: false, groupes: [],
        trous: [
          { n: 1, role: 'resultat', type: 'pythagore', hyp: '20', cotes: ['16', 'DE'] },
          { n: 2, role: 'resultat', type: 'expression', forme: 'developpee_non_reduite', acceptes: ['x² − x + 3x − 3'], termes: ['x²', '−x', '3x', '−3'] }
        ]
      }
    ]
  },
  corrections: {
    version: 1,
    parties: ['1', '2', '3', '4', '5'].map(id => ({ id, notion: 'Essai ' + id, attendue: 'Rédaction attendue ' + id + '.', explication: 'Explication ' + id + '.', trous: [] }))
  }
}
