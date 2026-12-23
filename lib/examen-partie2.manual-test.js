// /lib/examen-partie2.manual-test.js
//
// Test manuel isolé — `node lib/examen-partie2.manual-test.js` — à relancer
// après toute modification de lib/examen-partie2.js ou des exercices
// (db/examen-p2-insertion.sql). Aucune dépendance, aucun accès réseau.
//
// Les 28 exercices sont lus dans db/examen-p2-insertion.sql, le fichier même
// qui a rempli la base : le test porte sur les réponses réellement en base.
//
// 1. Les réponses justes (construites depuis `reponses`) donnent tous les points.
// 2. Chaque trou rendu faux, vide ou illisible enlève exactement les points
//    prévus par le barème B (½ raisonnement / ½ résultat, conclusion liée,
//    résultat seul, démonstration).
// 3. Thalès : les 12 écritures justes, les égalités qui mélangent les sens,
//    les couples répétés ; valeurs liées au sens (G1 Q2).
// 4. Expressions (décision 1A), formes, saisies non reconnues, F4 Q3b → Q4.
// 5. Nombres, fractions, lectures, arrondis, formules, décomposition, doublons.
// 6. Tirage et sujet : reboucle, choix mélangés stables, bonne réponse jamais
//    en premier, aucune donnée de réponse dans le sujet.

const fs = require('fs')
const path = require('path')
const P2 = require('./examen-partie2.js')

let ko = 0, nbCas = 0
const check = (nom, cond, info = '') => {
  nbCas++
  if (!cond || process.env.VERBEUX) console.log(`${cond ? '  ok  ' : ' ÉCHEC'} ${nom}${info ? ' — ' + info : ''}`)
  if (!cond) ko++
}

const sql = fs.readFileSync(path.join(__dirname, '..', 'db', 'examen-p2-insertion.sql'), 'utf8')
const EXOS = JSON.parse(sql.split('$json$')[1]).map((e, i) => ({ id: i + 1, ...e }))
const parCode = Object.fromEntries(EXOS.map(e => [e.code, e]))
check('28 exercices lus', EXOS.length === 28)

// ── Réponses justes construites depuis `reponses` ───────────────────
function etiquettesDe(exo, pid, n) {
  const p = exo.sujet.parties.find(x => x.id === pid)
  return p.trous.find(t => t.n === n).saisie.etiquettes
}
// Découpe une formule ou une décomposition attendue en étiquettes ; un nombre
// absent des étiquettes est composé chiffre par chiffre.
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
function bonneSaisie(exo, partie, trou, indexDansGroupe = 0) {
  switch (trou.type) {
    case 'choix': return trou.bon
    case 'nombre': return trou.acceptes[indexDansGroupe] ?? trou.acceptes[0]
    case 'lecture': return trou.attendu
    case 'fraction': { const [n, d] = trou.attendu.split('/'); return { num: n.trim(), den: d.trim() } }
    case 'expression': return trou.acceptes[indexDansGroupe] ?? trou.acceptes[0]
    case 'pythagore': return { hyp: trou.hyp, cotes: trou.cotes.slice() }
    case 'rapport': return { num: trou.attendu[0], den: trou.attendu[1] }
    case 'formule': return enEtiquettes(trou.attendu, etiquettesDe(exo, partie.id, trou.n))
    case 'decomposition': return enEtiquettes(trou.facteurs.join('×'), etiquettesDe(exo, partie.id, trou.n))
  }
}
function saisiesJustes(exo) {
  const S = {}
  for (const p of exo.reponses.parties) {
    S[p.id] = {}
    const rang = {}
    for (const g of p.groupes) if (g.type === 'interchangeables') g.trous.forEach((n, i) => { rang[n] = i })
    // Pour un groupe interchangeable, chaque trou reçoit une valeur DIFFÉRENTE
    for (const t of p.trous) S[p.id][t.n] = bonneSaisie(exo, p, t, rang[t.n] ?? 0)
    for (const g of p.groupes) {
      if (g.type !== 'interchangeables') continue
      const t0 = p.trous.find(t => t.n === g.trous[0])
      // valeurs distinctes en valeur : on prend la 1re écriture de chaque valeur
      const vals = []
      for (const a of t0.acceptes) {
        const k = t0.type === 'expression' ? P2.polynome(P2.analyserExpression(a)).map(r => r.n + '/' + r.d).join() : String(P2.lireNombre(a).valeur.n) + '/' + P2.lireNombre(a).valeur.d
        if (!vals.some(v => v.k === k)) vals.push({ k, a })
      }
      g.trous.forEach((n, i) => { S[p.id][n] = vals[i].a })
    }
  }
  return S
}
const copie = o => JSON.parse(JSON.stringify(o))

// ── 1. Tout juste ───────────────────────────────────────────────────
let totalParties = 0
for (const exo of EXOS) {
  const r = P2.corrigerExercice(exo, saisiesJustes(exo))
  totalParties += r.max
  const fautifs = r.parties.flatMap(p => p.trous.filter(t => t.etat !== 'juste').map(t => p.id + '·' + t.n + ':' + t.etat + (t.motif ? '/' + t.motif : '')))
  check(`${exo.code} : réponses justes → ${r.max} / ${r.max}`, r.points === r.max && r.reussi, fautifs.join(' '))
}
check('139 parties au total', totalParties === 139, String(totalParties))

// ── 2. Un trou faux, vide ou illisible à la fois ────────────────────
function saisieFausse(exo, partie, trou, juste) {
  switch (trou.type) {
    case 'choix': return exo.sujet.parties.find(p => p.id === partie.id).trous.find(t => t.n === trou.n).saisie.choix.find(c => c.id !== trou.bon).id
    case 'nombre': case 'lecture': return '987654'
    case 'fraction': return { num: '97', den: '89' }
    case 'expression': return '7x² + 3'
    case 'pythagore': return { hyp: juste.cotes[0], cotes: [juste.hyp, juste.cotes[1]] }
    case 'rapport': return { num: juste.den, den: juste.num } // sens inversé sur une seule fraction
    case 'formule': return juste.slice(0, -1).concat(juste[juste.length - 1] === '6' ? '5' : '6')
    case 'decomposition': return ['6', '×', '5', '×', '7']
  }
}
function pointsAttendus(partie, cassé) {
  // cassé : le trou qui n'est plus juste
  const role = partie.trous.find(t => t.n === cassé).role
  if (partie.bareme !== 'mixte') return 0
  const aConclusion = partie.trous.some(t => t.role === 'conclusion')
  if (role === 'raisonnement') return aConclusion ? 0 : 0.5
  return 0.5
}
let casMutes = 0
for (const exo of EXOS) {
  const justes = saisiesJustes(exo)
  for (const partie of exo.reponses.parties) {
    for (const trou of partie.trous) {
      const juste = justes[partie.id][trou.n]
      const thalesUnique = partie.groupes.some(g => g.type === 'thales' && g.trous.includes(trou.n)) && trou.type === 'rapport'
      for (const [nom, valeur] of [['faux', saisieFausse(exo, partie, trou, juste)], ['vide', ''], ['illisible', trou.type === 'choix' ? 'zz' : trou.type === 'fraction' ? { num: 'a', den: '3' } : trou.type === 'pythagore' ? { hyp: 'AB', cotes: ['AC'] } : trou.type === 'formule' || trou.type === 'decomposition' ? ['?'] : trou.type === 'rapport' ? { num: 'XY', den: 'ZT' } : ',']]) {
        const S = copie(justes)
        S[partie.id][trou.n] = valeur
        const r = P2.corrigerExercice(exo, S)
        const rp = r.parties.find(p => p.id === partie.id)
        const attendu = pointsAttendus(partie, trou.n)
        const autres = r.parties.filter(p => p.id !== partie.id).every(p => p.points === 1)
        // Un trou de raisonnement d'une partie dont une valeur dépend (G1 Q2) peut aussi casser la valeur liée : même barème.
        check(`${exo.code} Q${partie.id} ${trou.n} ${trou.type} ${nom} → ${attendu}`, rp.points === attendu && autres && r.points === r.max - 1 + attendu,
          `obtenu ${rp.points} ; ${JSON.stringify(rp.trous.filter(t => t.etat !== 'juste'))}`)
        if (nom === 'vide') check(`${exo.code} Q${partie.id} ${trou.n} vide → état vide`, rp.trous.find(t => t.n === trou.n).etat === 'vide')
        if (nom === 'illisible' && trou.type !== 'choix' && !thalesUnique && trou.type !== 'pythagore') {
          check(`${exo.code} Q${partie.id} ${trou.n} illisible → non reconnu`, rp.trous.find(t => t.n === trou.n).etat === 'non_reconnu', rp.trous.find(t => t.n === trou.n).etat)
        }
        casMutes++
      }
    }
  }
}

// ── 3. Thalès ───────────────────────────────────────────────────────
function permutations(a) { return a.length <= 1 ? [a] : a.flatMap((x, i) => permutations(a.slice(0, i).concat(a.slice(i + 1))).map(r => [x, ...r])) }
for (const exo of EXOS) {
  for (const partie of exo.reponses.parties) {
    const g = partie.groupes.find(x => x.type === 'thales')
    if (!g || g.couples.length !== 3) continue
    let justes = 0, refusees = 0
    for (const perm of permutations(g.couples)) {
      for (const sens of ['d', 'i']) {
        const S = saisiesJustes(exo)
        g.trous.forEach((n, i) => { const c = perm[i]; S[partie.id][n] = sens === 'd' ? { num: c[0], den: c[1] } : { num: c[1], den: c[0] } })
        const rp = P2.corrigerExercice(exo, S).parties.find(p => p.id === partie.id)
        if (g.trous.every(n => rp.trous.find(t => t.n === n).etat === 'juste')) justes++
      }
      // mélange : la 2e fraction dans l'autre sens
      const S = saisiesJustes(exo)
      g.trous.forEach((n, i) => { const c = perm[i]; S[partie.id][n] = i === 1 ? { num: c[1], den: c[0] } : { num: c[0], den: c[1] } })
      const rp = P2.corrigerExercice(exo, S).parties.find(p => p.id === partie.id)
      if (g.trous.every(n => rp.trous.find(t => t.n === n).etat === 'faux' && rp.trous.find(t => t.n === n).motif === 'sens')) refusees++
    }
    check(`${exo.code} Q${partie.id} : les 12 écritures de Thalès acceptées`, justes === 12, String(justes))
    check(`${exo.code} Q${partie.id} : les 6 égalités mélangées refusées (sens)`, refusees === 6, String(refusees))
    // couple répété
    const S = saisiesJustes(exo)
    S[partie.id][g.trous[1]] = { ...S[partie.id][g.trous[0]] }
    const rp = P2.corrigerExercice(exo, S).parties.find(p => p.id === partie.id)
    check(`${exo.code} Q${partie.id} : couple répété refusé (doublon)`, rp.trous.find(t => t.n === g.trous[1]).motif === 'doublon' && rp.raisonnement === false)
    // égalité vraie en nombres mais pas de Thalès : un côté d'un autre couple
    const S2 = saisiesJustes(exo)
    S2[partie.id][g.trous[0]] = { num: g.couples[0][0], den: g.couples[1][0] }
    const rp2 = P2.corrigerExercice(exo, S2).parties.find(p => p.id === partie.id)
    check(`${exo.code} Q${partie.id} : fraction hors couples refusée`, rp2.trous.find(t => t.n === g.trous[0]).etat === 'faux')
  }
}
{ // G1 Q2 : valeurs liées au sens des fractions
  const exo = parCode.G1
  const S = saisiesJustes(exo)
  S['2'][1] = { num: 'AB', den: 'AM' }; S['2'][3] = { num: 'AC', den: 'AN' }; S['2'][2] = '4/3'; S['2'][4] = '4/3'
  check('G1 Q2 : fractions inversées + 4/3 → juste', P2.corrigerExercice(exo, S).parties[1].points === 1)
  S['2'][2] = '0,75'
  check('G1 Q2 : fractions inversées + 0,75 → faux', P2.corrigerExercice(exo, S).parties[1].points === 0)
  const S2 = saisiesJustes(exo)
  S2['2'][1] = { num: 'AN', den: 'AC' }; S2['2'][3] = { num: 'AM', den: 'AB' }
  check('G1 Q2 : les deux fractions échangées → juste', P2.corrigerExercice(exo, S2).parties[1].points === 1)
  S2['2'][2] = '3/4'; S2['2'][4] = '0,75'
  check('G1 Q2 : 3/4 et 0,75 acceptés', P2.corrigerExercice(exo, S2).parties[1].points === 1)
  S2['2'][2] = '6/8'
  const t = P2.corrigerExercice(exo, S2).parties[1].trous.find(x => x.n === 2)
  check('G1 Q2 : 6/8 refusé (pas irréductible)', t.etat === 'faux' && t.motif === 'pas_irreductible')
}

// ── 4. Expressions ──────────────────────────────────────────────────
{
  const exo = parCode.F4
  const cas = (q3b, q4, attendu, nom) => {
    const S = saisiesJustes(exo)
    S['3b'][1] = q3b; S['4'][1] = q4
    const r = P2.corrigerExercice(exo, S)
    const t4 = r.parties.find(p => p.id === '4').trous.find(t => t.n === 1)
    check(`F4 ${nom}`, t4.etat === attendu, `Q3b ${q3b} · Q4 ${q4} → ${t4.etat}${t4.motif ? '/' + t4.motif : ''}`)
  }
  cas('x² − 5x', 'x(x − 5)', 'juste', 'x² − 5x puis x(x − 5)')
  cas('x² − 5x', '(x−5)x', 'juste', 'x² − 5x puis (x−5)x')
  cas('−5x + x²', 'x(x − 5)', 'juste', 'ordre libre en Q3b')
  cas('x² − 5x', '−x(5 − x)', 'juste', 'toute factorisation juste (1A)')
  cas('x² − 5x', 'x(5 − x)', 'faux', 'x² − 5x puis x(5 − x) refusé')
  cas('−x² + 5x', 'x(5 − x)', 'juste', '−x² + 5x puis x(5 − x)')
  cas('5x − x²', '(5 − x)x', 'juste', '5x − x² puis (5 − x)x')
  cas('−x² + 5x', 'x(x − 5)', 'juste', '−x² + 5x puis x(x − 5) (valeur de base)')
  cas('x² + 5x', 'x(5 − x)', 'faux', 'Q3b fausse : x(5 − x) refusé')
  cas('x² − 5x', 'x² − 5x', 'faux', 'forme développée en Q4 refusée')
  const S = saisiesJustes(exo); S['4'][1] = 'x² − 5x'
  check('F4 Q4 développée → motif forme', P2.corrigerExercice(exo, S).parties.find(p => p.id === '4').trous[0].motif === 'forme')
  const ok = (texte, forme, attendu) => {
    const ast = P2.analyserExpression(texte)
    const r = !ast ? 'non_reconnu' : (forme === 'factorisée' ? P2.estFactorisee(ast) : P2.estReduite(ast)) ? 'oui' : 'non'
    check(`expression « ${texte} » ${forme} → ${attendu}`, r === attendu, r)
  }
  ok('x4', 'réduite', 'non_reconnu'); ok('1x', 'réduite', 'non_reconnu'); ok('x + −5', 'réduite', 'non_reconnu')
  ok(',', 'réduite', 'non_reconnu'); ok('3 x', 'réduite', 'oui'); ok('x^2 + 1', 'réduite', 'oui')
  ok('4x + 20 + 8', 'réduite', 'non'); ok('4(x + 7)', 'réduite', 'non'); ok('2x + 3x', 'réduite', 'non')
  ok('x(x − 5)', 'factorisée', 'oui'); ok('x² − 5x', 'factorisée', 'non'); ok('(x² − 5x)', 'factorisée', 'non')
  ok('(x − 5)(x + 5)', 'factorisée', 'oui'); ok('−0,15x + 33,9', 'réduite', 'oui'); ok('(4x + 28) ÷ 4', 'réduite', 'non_reconnu')
  const c2 = parCode.C2, Sc = saisiesJustes(c2)
  Sc['2'][1] = '4(x + 7)'
  check('C2 Q2 ① « 4(x + 7) » : forme développée exigée', P2.corrigerExercice(c2, Sc).parties.find(p => p.id === '2').trous[0].motif === 'forme')
  Sc['2'][1] = '28+4x'
  check('C2 Q2 ① « 28+4x » accepté', P2.corrigerExercice(c2, Sc).parties.find(p => p.id === '2').trous[0].etat === 'juste')
  Sc['2'][1] = 'x4'
  check('C2 Q2 ① « x4 » non reconnu', P2.corrigerExercice(c2, Sc).parties.find(p => p.id === '2').trous[0].etat === 'non_reconnu')
  const c5 = parCode.C5, S5 = saisiesJustes(c5)
  ;[S5['5'][1], S5['5'][2]] = [S5['5'][2], S5['5'][1]]
  check('C5 Q5 ①② échangés acceptés', P2.corrigerExercice(c5, S5).parties.find(p => p.id === '5').raisonnement === true)
  S5['5'][2] = S5['5'][1]
  const t = P2.corrigerExercice(c5, S5).parties.find(p => p.id === '5').trous.find(x => x.n === 2)
  check('C5 Q5 même expression deux fois → doublon', t.motif === 'doublon')
}

// ── 5. Nombres, fractions, lectures, arrondis, formules, décomposition ─
{
  const g7 = parCode.G7, S = saisiesJustes(g7)
  for (const [v, att, motif] of [['40,2', 'juste'], ['40.2', 'juste'], ['40,20', 'juste'], ['40,21', 'faux', 'arrondi'], ['40,19', 'faux', 'arrondi'], ['40', 'faux'], ['40,3', 'faux'], ['12,8π', 'non_reconnu']]) {
    S['3a'][2] = v
    const t = P2.corrigerExercice(g7, S).parties.find(p => p.id === '3a').trous.find(x => x.n === 2)
    check(`G7 Q3a ② « ${v} » → ${att}${motif ? '/' + motif : ''}`, t.etat === att && (t.motif || undefined) === motif, `${t.etat}/${t.motif}`)
  }
  const S1 = saisiesJustes(g7)
  for (const [v, att] of [['145', 'juste'], ['155', 'juste'], ['150,5', 'juste'], ['144', 'faux'], ['156', 'faux']]) {
    S1['1'][1] = v
    const t = P2.corrigerExercice(g7, S1).parties.find(p => p.id === '1').trous[0]
    check(`G7 Q1 lecture « ${v} » → ${att}`, t.etat === att && (att === 'juste' || t.motif === 'plage'))
  }
  const f4 = parCode.F4, S4 = saisiesJustes(f4)
  for (const [num, den, att, motif] of [['−2', '3', 'juste'], ['-2', '3', 'juste'], ['−4', '6', 'faux', 'pas_irreductible'], ['2', '−3', 'non_reconnu'], ['2', '3', 'faux'], ['2', '0', 'non_reconnu']]) {
    S4['1b'][1] = { num, den }
    const t = P2.corrigerExercice(f4, S4).parties.find(p => p.id === '1b').trous[0]
    check(`F4 Q1b fraction ${num}/${den} → ${att}`, t.etat === att && (t.motif || undefined) === motif, `${t.etat}/${t.motif}`)
  }
  // formule de tableur
  const S2 = saisiesJustes(f4)
  for (const [f, att] of [[['=', '9', '*', 'B1', '+', '9'], 'juste'], [['=', '9', '+', '9', '*', 'B1'], 'juste'], [['=', 'B1', '*', '9', '+', '9'], 'juste'],
    [['=', '9', '*', '−', '3', '+', '9'], 'faux'], [['=', '9', '*', 'B2', '+', '9'], 'faux'], [['9', '*', 'B1', '+', '9'], 'non_reconnu'], [['=', '9', '*', '+'], 'non_reconnu'], [['=', '9', '9'], 'faux']]) {
    S2['2a'][1] = f
    const t = P2.corrigerExercice(f4, S2).parties.find(p => p.id === '2a').trous[0]
    check(`F4 Q2a formule ${f.join(' ')} → ${att}`, t.etat === att, t.etat)
  }
  const c5 = parCode.C5, S5 = saisiesJustes(c5)
  S5['4a'][1] = ['=', '8', '*', 'A2', '−', '6']
  check('C5 Q4a =8*A2−6 juste (recopie vers le bas)', P2.corrigerExercice(c5, S5).parties.find(p => p.id === '4a').points === 1)
  S5['4a'][1] = ['=', '8', '*', '5', '−', '6']
  check('C5 Q4a =8*5−6 faux (juste en B2 seulement)', P2.corrigerExercice(c5, S5).parties.find(p => p.id === '4a').points === 0)
  check('deux étiquettes de chiffres côte à côte = un seul nombre', P2.regrouperChiffres(['=', '9', '9', '*', 'B1']).join(' ') === '= 99 * B1')
  S2['2a'][1] = ['=', '9', '*', 'B1', '+', '9', '9']
  check('F4 Q2a =9*B1+99 faux (99 lu comme un nombre)', P2.corrigerExercice(f4, S2).parties.find(p => p.id === '2a').trous[0].etat === 'faux')
  const f2 = parCode.F2, Sf = saisiesJustes(f2)
  Sf['5a'][1] = ['=', '2', '0', '+', '4', '*', 'B1']
  check('F2 Q5a étiquette absente (« 2 ») → non reconnu', P2.corrigerExercice(f2, Sf).parties.find(p => p.id === '5a').trous[0].etat === 'non_reconnu')
  // décomposition
  const c4 = parCode.C4, Sd = saisiesJustes(c4)
  for (const [d, att] of [[['7', '×', '5', '×', '3', '×', '2'], 'juste'], [['6', '×', '5', '×', '7'], 'faux'], [['2', '×', '3', '×', '5'], 'faux'], [['2', '×', '×', '3'], 'non_reconnu']]) {
    Sd['2'][1] = d
    const t = P2.corrigerExercice(c4, Sd).parties.find(p => p.id === '2').trous[0]
    check(`C4 décomposition ${d.join(' ')} → ${att}`, t.etat === att, t.etat)
  }
  // nombres avec espaces et fraction de la règle 6
  check('« 28 260 » = « 28260 »', P2.lireNombre('28 260').valeur.n === 28260n)
  const g6 = parCode.G6, Sg = saisiesJustes(g6)
  Sg['5a'][1] = '3/5'
  check('G6 Q5a 3/5 accepté (décimal exact, règle 6)', P2.corrigerExercice(g6, Sg).parties.find(p => p.id === '5a').points === 1)
  Sg['5a'][1] = '6/10'
  check('G6 Q5a 6/10 refusé (pas irréductible)', P2.corrigerExercice(g6, Sg).parties.find(p => p.id === '5a').trous[0].motif === 'pas_irreductible')
  // conclusion liée : raisonnement faux → conclusion ne rapporte rien
  const s2 = parCode.S2
  const partie = s2.reponses.parties.find(p => p.trous.some(t => t.role === 'conclusion'))
  const raisonnement = partie.trous.find(t => t.role === 'raisonnement')
  const Ss = saisiesJustes(s2); Ss[partie.id][raisonnement.n] = '987654'
  const rp = P2.corrigerExercice(s2, Ss).parties.find(p => p.id === partie.id)
  check(`S2 Q${partie.id} : conclusion juste mais raisonnement faux → 0`, rp.points === 0 && rp.raisonnement === false && rp.resultat === false)
  // aucune exception sur des saisies absurdes
  let leve = false
  try { for (const exo of EXOS) { P2.corrigerExercice(exo, null); P2.corrigerExercice(exo, { 1: 5, '2': { 1: { num: null } } }); P2.corrigerExercice(exo, 'x') } } catch (e) { leve = e }
  check('aucune exception sur des saisies absurdes', !leve, String(leve))
  // repère « réussi » : au moins 70 % des points
  const g1 = parCode.G1, Sr = saisiesJustes(g1)
  Sr['1'][5] = Sr['1'][5] === 'c1' ? 'c2' : 'c1' // Q1 : conclusion fausse → 0,5
  Sr['2'][2] = '987'                              // Q2 (démonstration) → 0
  const r25 = P2.corrigerExercice(g1, Sr)
  check('G1 2,5 / 4 (62,5 %) → non réussi', r25.points === 2.5 && !r25.reussi, String(r25.points))
  Sr['1'][5] = saisiesJustes(g1)['1'][5]
  const r3 = P2.corrigerExercice(g1, Sr)
  check('G1 3 / 4 (75 %) → réussi', r3.points === 3 && r3.reussi, String(r3.points))
  const vide = P2.corrigerExercice(parCode.G1, {})
  check('copie vide → 0 point, non réussie', vide.points === 0 && !vide.reussi && vide.max === 4)
}

// ── 6. Tirage et sujet ──────────────────────────────────────────────
{
  const t1 = P2.tirerExercice(EXOS, new Set(EXOS.slice(0, 27).map(e => e.id)), () => 0.5)
  check('tirage : le seul exercice non vu', t1.exercice.id === 28 && !t1.reboucle)
  const t2 = P2.tirerExercice(EXOS, new Set(EXOS.map(e => e.id)), () => 0.99)
  check('tirage : tous vus → reboucle', t2.reboucle && EXOS.includes(t2.exercice))
  check('tirage : liste vide → null', P2.tirerExercice([], new Set()) === null)
  let premiers = 0, ordreNaturelGarde = true, stable = true, fuite = false, choixTotal = 0
  for (const exo of EXOS) {
    for (const graine of ['t1', 't2', 'abc']) {
      const s = P2.sujetPourClient(exo, graine)
      if (JSON.stringify(s) !== JSON.stringify(P2.sujetPourClient(exo, graine))) stable = false
      if (/"(bon|acceptes|attendu|hyp|cotes|facteurs|resultats|min|max)"/.test(JSON.stringify(s))) fuite = true
      for (const p of s.parties) for (const t of p.trous) {
        if (t.saisie.type !== 'choix') continue
        const bon = exo.reponses.parties.find(x => x.id === p.id).trous.find(x => x.n === t.n).bon
        const orig = exo.sujet.parties.find(x => x.id === p.id).trous.find(x => x.n === t.n).saisie.choix
        if (t.saisie.ordre_naturel) { if (JSON.stringify(orig) !== JSON.stringify(t.saisie.choix)) ordreNaturelGarde = false; continue }
        choixTotal++
        if (t.saisie.choix[0].id === bon) premiers++
        if (t.saisie.choix.length !== orig.length || !orig.every(c => t.saisie.choix.some(d => d.id === c.id && d.texte === c.texte))) stable = false
      }
    }
  }
  check(`sujet : bonne réponse jamais en premier (${choixTotal} trous à choix mélangés)`, premiers === 0 && choixTotal > 0)
  check('sujet : ordre naturel gardé', ordreNaturelGarde)
  check('sujet : mélange stable par tentative, choix tous présents', stable)
  check('sujet : aucune donnée de réponse', !fuite)
  const a = JSON.stringify(P2.sujetPourClient(parCode.G1, 'A')), b = JSON.stringify(P2.sujetPourClient(parCode.G1, 'B'))
  check('sujet : deux tentatives → deux ordres', a !== b)
  check('durée « Un exercice » = 35 min', P2.DUREE_EXO_S === 2100)
}

// ── Segments nommés dans les deux sens ──────────────────────────────
// Chaque réponse attendue d'un trou à étiquettes doit pouvoir être construite
// avec les étiquettes proposées, au sens du segment près ([GF] = [FG]).
{
  const seg = x => /^[A-Z]{2}$/.test(x) ? x.split('').sort().join('') : x
  const introuvables = []
  for (const exo of EXOS) for (const p of exo.reponses.parties) for (const t of p.trous) {
    if (t.type !== 'rapport' && t.type !== 'pythagore') continue
    const et = etiquettesDe(exo, p.id, t.n).map(seg)
    for (const v of t.type === 'rapport' ? t.attendu : [t.hyp, ...t.cotes]) if (!et.includes(seg(v))) introuvables.push(exo.code + ' Q' + p.id + ' ' + v)
  }
  check('toute réponse à étiquettes se construit avec les étiquettes proposées', introuvables.length === 0, introuvables.join(' '))
  const g4 = EXOS.find(e => e.code === 'G4'), S = saisiesJustes(g4)
  S['3'][4] = { num: 'FG', den: 'DE' }
  check('G4 Q3 : « FG / DE » vaut « GF / DE »', P2.corrigerExercice(g4, S).points === g4.reponses.parties.length)
  S['3'][4] = { num: 'DE', den: 'FG' }
  check('G4 Q3 : « DE / FG » seul dans l\'autre sens = faux (sens)', P2.corrigerExercice(g4, S).parties.find(p => p.id === '3').trous.find(t => t.n === 4).motif === 'sens')
  const p1 = EXOS.find(e => e.reponses.parties.some(p => p.trous.some(t => t.type === 'pythagore')))
  const pp = p1.reponses.parties.find(p => p.trous.some(t => t.type === 'pythagore')), tp = pp.trous.find(t => t.type === 'pythagore')
  const S2 = saisiesJustes(p1)
  const inv = x => x.split('').reverse().join('')
  S2[pp.id][tp.n] = { hyp: inv(tp.hyp), cotes: tp.cotes.map(inv).reverse() }
  check(p1.code + ' : Pythagore avec segments écrits à l\'envers = juste', P2.corrigerExercice(p1, S2).points === p1.reponses.parties.length)
}

console.log(`\n${nbCas} contrôles (${casMutes} trous rendus faux, vides ou illisibles) — ${ko ? ko + ' ÉCHEC(S)' : 'tout est bon'}`)
process.exit(ko ? 1 : 0)
