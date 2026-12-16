// Test manuel : node lib/examen-repere.manual-test.js
// Couvre js/examen-repere.js (repère « réussi » de la Partie 1, 16/12/2026) et
// son câblage dans examen.html, js/examen-partie1.js, prof.html,
// suivi-parent.html et la carte « Examen blanc type Brevet » de la page parent
// (fonction chargerExamensBlancs exécutée avec un faux document).
// Aucune dépendance, aucun accès réseau.
'use strict'
const fs = require('fs')
const path = require('path')
const R = require('../js/examen-repere.js')

const RACINE = path.join(__dirname, '..')
let nb = 0, ko = 0
const check = (nom, ok, info) => { nb++; if (!ok) { ko++; console.log(' ÉCHEC ' + nom + (info !== undefined ? ' — ' + JSON.stringify(info) : '')) } else if (process.env.VERBEUX) console.log('  ok   ' + nom) }
const titre = t => console.log('\n── ' + t + ' ──')

;(async () => {
  titre('1. Règle : au moins 70 %, comme une session de quiz')
  check('seuil = 70 %', R.SEUIL_PCT === 70)
  for (let k = 0; k <= 9; k++) check(`${k}/9 ${k >= 7 ? 'réussi' : 'non réussi'}`, R.estReussi(k, 9) === (k >= 7))
  check('minimum sur 9 = 7', R.minimumReussi(9) === 7)
  check('même règle que le quiz : 4/5 réussi, 3/5 non', R.estReussi(4, 5) && !R.estReussi(3, 5))
  check('minimum sur 5 = 4 (cohérent avec « au moins 4 bonnes réponses sur 5 »)', R.minimumReussi(5) === 4)
  check('total nul ou absent : jamais réussi', !R.estReussi(0, 0) && !R.estReussi(5, null) && !R.estReussi(5, undefined))
  check('valeurs en chaînes acceptées', R.estReussi('7', '9') && !R.estReussi('6', '9'))
  check('valeurs absurdes : pas réussi, pas d\'exception', !R.estReussi('abc', 9) && !R.estReussi(NaN, 9))

  titre('2. Notions et blocs')
  check('16 familles', Object.keys(R.FAMILLES).length === 16)
  const parBloc = b => Object.values(R.FAMILLES).filter(f => f.bloc === b).length
  check('7 familles calcul, 5 géométrie, 4 autres', parBloc('calcul') === 7 && parBloc('geometrie') === 5 && parBloc('autres') === 4)
  // Les blocs doivent être ceux de la base (SQL d'insertion).
  const sql = fs.readFileSync(path.join(RACINE, 'db/examen-p1-insertion.sql'), 'utf8')
  const vus = {}
  for (const m of sql.matchAll(/"famille":"([A-Z]+)","bloc":"([a-z]+)"/g)) vus[m[1]] = m[2]
  check('les 16 familles de la base ont le même bloc ici', Object.keys(vus).length === 16 && Object.entries(vus).every(([f, b]) => R.FAMILLES[f] && R.FAMILLES[f].bloc === b), vus)
  const st = { FRAC: { ok: 1, total: 1 }, PUIS: { ok: 0, total: 1 }, DEC: { ok: 1, total: 1 }, EQ: { ok: 1, total: 1 }, LONG: { ok: 1, total: 1 }, ANGLE: { ok: 1, total: 1 }, PROP: { ok: 1, total: 1 }, FONC: { ok: 1, total: 1 }, ALGO: { ok: 0, total: 1 } }
  const b = R.blocs(st)
  check('blocs : calcul 3/4, géométrie 2/2, autres 2/3', b.length === 3 && b[0].ok === 3 && b[0].total === 4 && b[1].ok === 2 && b[1].total === 2 && b[2].ok === 2 && b[2].total === 3, b)
  check('texte des blocs', R.texteBlocs(st) === 'Calcul 3/4 · Géométrie 2/2 · Autres 2/3', R.texteBlocs(st))
  check('à revoir : Puissances puis Algorithmique (ordre calcul, géométrie, autres)', JSON.stringify(R.aRevoir(st)) === JSON.stringify(['Puissances', 'Algorithmique']))
  check('à revoir dans l\'ordre des questions : Algorithmique (Q2) avant Puissances (Q7)', JSON.stringify(R.aRevoir(st, ['FRAC', 'ALGO', 'DEC', 'EQ', 'LONG', 'ANGLE', 'PUIS', 'PROP', 'FONC'])) === JSON.stringify(['Algorithmique', 'Puissances']))
  check('ordre incomplet : la famille absente passe après, sans exception', JSON.stringify(R.aRevoir(st, ['ALGO'])) === JSON.stringify(['Algorithmique', 'Puissances']) && JSON.stringify(R.aRevoir(st, ['PUIS'])) === JSON.stringify(['Puissances', 'Algorithmique']))
  check('ordre vide ou invalide : ordre habituel', JSON.stringify(R.aRevoir(st, [])) === JSON.stringify(['Puissances', 'Algorithmique']) && JSON.stringify(R.aRevoir(st, 'x')) === JSON.stringify(['Puissances', 'Algorithmique']))
  check('9/9 : rien à revoir', R.aRevoir({ FRAC: { ok: 1, total: 1 } }).length === 0)
  check('scores_themes absent ou mal formé : listes vides, pas d\'exception', R.blocs(null).length === 0 && R.aRevoir('x').length === 0 && R.texteBlocs(undefined) === '' && R.aRevoir({ FRAC: null, PUIS: { ok: 'a', total: 0 } }).length === 0)
  check('famille inconnue ignorée', R.aRevoir({ ZZZ: { ok: 0, total: 1 } }).length === 0)
  check('ok borné au total', R.blocs({ FRAC: { ok: 5, total: 1 } })[0].ok === 1)
  check('ancien examen (thèmes en clair) : aucune notion Partie 1 lue', R.aRevoir({ 'Nombres et calculs': { ok: 2, total: 5 } }).length === 0)

  titre('3. Phrases d\'historique')
  let r = R.resume({ epreuve: 'partie1', score: 7, total: 9 })
  check('Partie 1, 7/9 : « 7 bonnes réponses sur 9 », réussi', r.partie1 && r.reussi && r.texte === '7 bonnes réponses sur 9', r)
  r = R.resume({ epreuve: 'partie1', score: 6, total: 9 })
  check('Partie 1, 6/9 : non réussi', r.partie1 && !r.reussi)
  r = R.resume({ epreuve: 'complet', score: 13, total: 20 })
  check('ancien : « 13 bonnes sur 20 », jamais réussi', r.ancien && !r.reussi && r.texte === '13 bonnes sur 20', r)
  r = R.resume({ score: 13, total: 20 })
  check('ligne sans épreuve (avant la colonne) = ancien format', r.ancien)

  titre('4. Câblage')
  const examen = fs.readFileSync(path.join(RACINE, 'examen.html'), 'utf8')
  const iR = examen.indexOf('/js/examen-repere.js'), iP = examen.indexOf('/js/examen-partie1.js')
  check('examen.html charge examen-repere.js AVANT examen-partie1.js', iR > 0 && iP > iR)
  const prof = fs.readFileSync(path.join(RACINE, 'prof.html'), 'utf8')
  const sp = fs.readFileSync(path.join(RACINE, 'suivi-parent.html'), 'utf8')
  check('prof.html charge examen-repere.js', prof.includes('<script src="/js/examen-repere.js'))
  check('suivi-parent.html charge examen-repere.js', sp.includes('<script src="/js/examen-repere.js'))
  check('prof.html : aucune copie du seuil (70) pour la Partie 1', !/estReussi\s*=|>=\s*7\b/.test(prof.slice(prof.indexOf('function estExamP1'), prof.indexOf('function scoreExamTxt') + 200)))
  const module = require('../js/examen-partie1.js')
  const sansNbsp = h => h.replace(/\u00a0/g, ' ')
  check('js/examen-partie1.js reprend les noms de notions du repère', Object.keys(module.FAMILLES).length === 16 && module.FAMILLES.ALGO === R.FAMILLES.ALGO.nom)
  check('écran de résultat : « Examen réussi ! » à 7/9', module.repereHtml(7, 9).includes('Examen réussi !') && sansNbsp(module.repereHtml(7, 9)).includes('Au moins 7 bonnes réponses sur 9.') && module.repereHtml(7, 9).includes('sur\u00a09'))
  check('écran de résultat : « Score insuffisant cette fois. » à 6/9', module.repereHtml(6, 9).includes('Score insuffisant cette fois.') && sansNbsp(module.repereHtml(6, 9)).includes('Objectif : au moins 7 bonnes réponses sur 9.'))

  // prof.html : les trois fonctions d'affichage, exécutées.
  const fonctionsProf = ['estExamP1', 'badgeRepereP1', 'scoreExamTxt'].map(n => {
    const i = prof.indexOf('function ' + n + '(')
    return prof.slice(i, prof.indexOf('\n', prof.indexOf('}', i)) + 1)
  }).join('\n')
  const P = new Function('window', fonctionsProf + '\nreturn { estExamP1, badgeRepereP1, scoreExamTxt }')({ ExamenRepere: R })
  check('prof : Partie 1 7/9 → « 7/9 » + Réussi', P.scoreExamTxt({ epreuve: 'partie1', score: 7, total: 9 }) === '7/9' && P.badgeRepereP1({ score: 7, total: 9 }).includes('Réussi'))
  check('prof : Partie 1 5/9 → Insuffisant', P.badgeRepereP1({ score: 5, total: 9 }).includes('Insuffisant'))
  check('prof : ancien → « 13/20 »', P.scoreExamTxt({ epreuve: 'complet', score: 13, total: 20 }) === '13/20')
  check('prof : « Tout est à revoir » seulement quand aucune réponse n\'est bonne', /toutFaux=revoir\.length>0&&window\.ExamenRepere\.blocs\(e\.scores_themes\)\.every\(b=>b\.ok===0\)/.test(prof) && prof.includes("toutFaux?'Tout est à revoir'"))
  { const st0 = { FRAC: { ok: 0, total: 1 }, LONG: { ok: 0, total: 1 } }, st1 = { FRAC: { ok: 1, total: 1 }, LONG: { ok: 0, total: 1 } }
    check('règle « tout faux » : 0 bonne → vrai, 1 bonne → faux', R.blocs(st0).every(b => b.ok === 0) && !R.blocs(st1).every(b => b.ok === 0)) }
  check('prof : plus aucun « /20 » codé en dur appliqué à une ligne Partie 1', (prof.match(/estExamP1\(/g) || []).length >= 6)

  titre('5. Page parent : carte « Examen blanc type Brevet »')
  const i = sp.indexOf('async function chargerExamensBlancs(uid)')
  const fin = sp.indexOf('\n}\n', i) + 3
  const src = sp.slice(i, fin)
  async function carte(lignes, verrou = false) {
    const zone = { innerHTML: '', querySelector: () => ({ textContent: '' }) }
    const document = { getElementById: () => zone }
    const sb = { from: () => { const c = { select: () => c, eq: () => c, order: async () => ({ data: lignes, error: null }) }; return c } }
    const f = new Function('document', 'sb', 'eleveVerrouille', 'ExamenRepere', 'SVG_CADENAS', 'MENTION_ACCOMPAGNE', src + '\nreturn chargerExamensBlancs')
    await f(document, sb, () => verrou, R, '', '')('u1')
    return zone.innerHTML
  }
  let h = await carte([
    { created_at: '2026-12-16T10:00:00Z', score: 7, total: 9, abandonne: false, epreuve: 'partie1' },
    { created_at: '2026-12-14T10:00:00Z', score: 5, total: 9, abandonne: false, epreuve: 'partie1' },
    { created_at: '2026-12-10T10:00:00Z', score: 0, total: 9, abandonne: true, epreuve: 'partie1' },
    { created_at: '2026-12-02T10:00:00Z', score: 13, total: 20, abandonne: false, epreuve: 'complet' }
  ])
  check('7/9 : « 7 bonnes réponses sur 9 » avec ✓', /7 bonnes réponses sur 9 <span class="examen-coche">✓<\/span>/.test(h))
  check('5/9 : sans ✓', /5 bonnes réponses sur 9<\/span>/.test(h))
  check('abandon : « Abandonné »', h.includes('Abandonné'))
  check('ancien : « 13 bonnes sur 20 · ancien format »', h.includes('13 bonnes sur 20 <span class="examen-ancien">· ancien format</span>'))
  check('légende du ✓ affichée (au moins 7 sur 9)', h.includes('objectif atteint : au moins 7 bonnes réponses sur 9'))
  check('aucun pourcentage ni mention', !/%|Excellent|Très bon|acquis/i.test(h))
  h = await carte([{ created_at: '2026-12-02T10:00:00Z', score: 13, total: 20, abandonne: false, epreuve: 'complet' }])
  check('sans Partie 1 : pas de légende', !h.includes('objectif atteint'))
  h = await carte([], false)
  check('aucun examen : carte vide', h === '')
  h = await carte([{ created_at: '2026-12-16T10:00:00Z', score: 7, total: 9, abandonne: false, epreuve: 'partie1' }], true)
  check('élève verrouillé : résultats non affichés', !h.includes('bonnes réponses'))

  console.log(`\n${nb - ko}/${nb} contrôles réussis`)
  process.exit(ko ? 1 : 0)
})()
