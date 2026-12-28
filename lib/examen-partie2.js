// lib/examen-partie2.js — logique pure de la Partie 2 de l'examen blanc type Brevet
//
// Exercices à rédaction à trous (table examen_p2_exercices, db/examen-p2.sql) :
// tirage d'un exercice, sujet envoyé à l'élève (choix mélangés), correction
// trou par trou et barème. Aucun accès à Supabase ici : api/examen.js lit et
// écrit la base, ce module ne fait que calculer.
//
// Décisions de CM (fiche de correction validée le 23/12/2026) :
// - Barème B : chaque partie vaut 1 point. « mixte » = ½ si tous les trous de
//   raisonnement sont justes + ½ si les trous de résultat et de conclusion sont
//   justes ; une conclusion ne rapporte rien si le raisonnement est faux.
//   « resultat » = 1 point si tout est juste ; « demonstration » = 1 point si
//   tout est juste. Repère « réussi » : au moins 70 % des points.
// - Comparaisons exactes, jamais en nombres à virgule flottante (rationnels BigInt).
// - Expressions avec x (décision 1A du 23/12) : juste si la VALEUR de l'expression
//   (le polynôme) est celle attendue ET si la forme demandée est respectée.
//   « développée », « réduite » et « libre » = forme réduite (sans parenthèses,
//   un seul terme par puissance de x) ; « factorisée » = produit d'au moins deux
//   facteurs dont un entre parenthèses ; « quelconque » = toute écriture égale
//   (décision du 24/12/2026 : C2 Q4, C3 Q5), seule la valeur compte.
// - Une saisie non reconnue au moment de rendre ne rapporte rien, avec le
//   message « réponse non reconnue » (et non « faux »).
// - Rédaction guidée (conception validée le 24/12/2026) : type « etiquettes »
//   (mode « suite » : propriétés, lignes de script, séries ; mode « calcul » :
//   juste si la valeur est exacte ET si les opérations demandées y figurent),
//   groupe Thalès avec valeurs (doit_contenir), forme « developpee_non_reduite »,
//   choix à plusieurs bonnes réponses (bons), réponses dépendantes (acceptes_si,
//   egal_a).
//
// CommonJS (module.exports), comme lib/examen-partie1.js.

'use strict'

const DUREE_EXO_S = 35 * 60 // « Un exercice » : 35 min conseillées, sans rendu automatique
// Plafond d'une tentative « Un exercice » (décision de CM du 23/12/2026 : 1 h,
// à ramener à 35 min si le chrono devient strict). Au-delà, plus aucune réponse
// n'est enregistrée et la reprise rend l'exercice avec les réponses déjà saisies.
const PLAFOND_EXO_S = 60 * 60

// ── Rationnels exacts ──────────────────────────────────────────────

function pgcd(a, b) {
  a = a < 0n ? -a : a; b = b < 0n ? -b : b
  while (b) [a, b] = [b, a % b]
  return a
}
function rat(n, d = 1n) {
  if (d === 0n) throw new Error('division par zéro')
  if (d < 0n) { n = -n; d = -d }
  const g = pgcd(n, d) || 1n
  return { n: n / g, d: d / g }
}
const R0 = rat(0n)
const ajoute = (a, b) => rat(a.n * b.d + b.n * a.d, a.d * b.d)
const soustrait = (a, b) => rat(a.n * b.d - b.n * a.d, a.d * b.d)
const multiplie = (a, b) => rat(a.n * b.n, a.d * b.d)
const divise = (a, b) => rat(a.n * b.d, a.d * b.n)
const egaux = (a, b) => a.n === b.n && a.d === b.d
const compare = (a, b) => { const x = a.n * b.d - b.n * a.d; return x < 0n ? -1 : x > 0n ? 1 : 0 }
const texteRat = r => r.d === 1n ? String(r.n) : r.n + '/' + r.d

// Décimal saisi (« 40,2 », « 2 500 », « −0,4 ») → rationnel, ou null.
function lireDecimal(s) {
  if (s === null || s === undefined) return null
  const t = String(s).replace(/[\s\u00a0\u202f]/g, '').replace(/−/g, '-').replace(',', '.')
  const m = /^([-+]?)(\d+)(?:\.(\d+))?$/.exec(t)
  if (!m) return null
  const dec = m[3] || ''
  const r = rat(BigInt(m[2] + dec), 10n ** BigInt(dec.length))
  return m[1] === '-' ? rat(-r.n, r.d) : r
}
function nbDecimales(s) {
  const t = String(s).replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')
  const i = t.indexOf('.')
  return i < 0 ? 0 : t.length - i - 1
}

// Nombre saisi dans un trou « nombre » : décimal, ou fraction « a/b » (règle 3 :
// une fraction n'est acceptée que si elle est listée). Renvoie
// { valeur (rationnel), fraction: { num, den } | null } ou null.
function lireNombre(s) {
  if (s === null || s === undefined) return null
  const t = String(s).replace(/[\s\u00a0\u202f]/g, '').replace(/−/g, '-')
  const f = /^([-+]?\d+)\/(\d+)$/.exec(t)
  if (f) {
    const num = BigInt(f[1]), den = BigInt(f[2])
    if (den === 0n) return null
    return { valeur: rat(num, den), fraction: { num, den } }
  }
  const v = lireDecimal(t)
  return v ? { valeur: v, fraction: null } : null
}

// ── Expressions avec x ────────────────────────────────────────────
//
// Clavier du site : chiffres, virgule, x, ² (ou ^2), parenthèses, + et −.
// Produit implicite seulement (pas de touche ×). Refusées comme « non
// reconnues » (règle 12 de la fiche) : « x4 » (nombre après x), « 1x »
// (coefficient 1 écrit), « x + −5 » (signe après une opération), virgule seule.

function lexer(s) {
  const t = String(s).replace(/[\s\u00a0\u202f]/g, '').replace(/−/g, '-').replace(/\^2/g, '²')
  const out = []
  let i = 0
  while (i < t.length) {
    const c = t[i]
    if (/\d/.test(c)) {
      const m = /^\d+(?:,\d+|\.\d+)?/.exec(t.slice(i))
      out.push({ k: 'nb', v: m[0] }); i += m[0].length
    } else if (c === 'x' || c === 'X' || c === '𝑥') { out.push({ k: 'x' }); i += c.length }
    else if ('+-()²'.includes(c)) { out.push({ k: c }); i++ }
    else return null
  }
  return out
}

// AST : { t:'somme', termes:[{signe, produit}] } ; produit = { facteurs:[f] } ;
// f = { t:'nb', v } | { t:'x' } | { t:'par', e } , chacun avec carre:bool.
function analyserExpression(s) {
  const tk = lexer(s)
  if (!tk || !tk.length) return null
  let p = 0
  function somme(debutParenthese) {
    const termes = []
    let signe = 1
    if (tk[p] && (tk[p].k === '+' || tk[p].k === '-')) { signe = tk[p].k === '-' ? -1 : 1; p++ }
    for (;;) {
      const pr = produit()
      if (!pr) return null
      termes.push({ signe, produit: pr })
      if (tk[p] && (tk[p].k === '+' || tk[p].k === '-')) {
        signe = tk[p].k === '-' ? -1 : 1; p++
        if (tk[p] && (tk[p].k === '+' || tk[p].k === '-')) return null // « x + −5 »
        continue
      }
      break
    }
    return { t: 'somme', termes }
  }
  function produit() {
    const facteurs = []
    while (tk[p] && (tk[p].k === 'nb' || tk[p].k === 'x' || tk[p].k === '(')) {
      let f
      const a = tk[p]
      if (a.k === 'nb') {
        if (facteurs.length) return null // « x4 », « 2 3 »
        f = { t: 'nb', v: a.v }; p++
        const suite = tk[p]
        if (suite && (suite.k === 'x' || suite.k === '(') && lireDecimal(a.v) && egaux(lireDecimal(a.v), rat(1n))) return null // « 1x »
      } else if (a.k === 'x') { f = { t: 'x' }; p++ }
      else {
        p++
        const e = somme(true)
        if (!e || !tk[p] || tk[p].k !== ')') return null
        p++
        f = { t: 'par', e }
      }
      f.carre = false
      if (tk[p] && tk[p].k === '²') { f.carre = true; p++ }
      facteurs.push(f)
    }
    return facteurs.length ? { facteurs } : null
  }
  const ast = somme(false)
  if (!ast || p !== tk.length) return null
  return ast
}

// Polynôme = tableau de rationnels indexé par la puissance de x.
function polyNorm(P) { const Q = P.slice(); while (Q.length && egaux(Q[Q.length - 1], R0)) Q.pop(); return Q }
function polyAjoute(A, B) { const n = Math.max(A.length, B.length), C = []; for (let i = 0; i < n; i++) C.push(ajoute(A[i] || R0, B[i] || R0)); return polyNorm(C) }
function polyMult(A, B) {
  const C = []
  A.forEach((a, i) => B.forEach((b, j) => { C[i + j] = ajoute(C[i + j] || R0, multiplie(a, b)) }))
  for (let i = 0; i < C.length; i++) C[i] = C[i] || R0
  return polyNorm(C)
}
const polyEgaux = (A, B) => { const a = polyNorm(A), b = polyNorm(B); return a.length === b.length && a.every((c, i) => egaux(c, b[i])) }
function polynome(ast) {
  let P = []
  for (const { signe, produit } of ast.termes) {
    let Q = [rat(BigInt(signe))]
    for (const f of produit.facteurs) {
      let F = f.t === 'nb' ? [lireDecimal(f.v)] : f.t === 'x' ? [R0, rat(1n)] : polynome(f.e)
      if (f.carre) F = polyMult(F, F)
      Q = polyMult(Q, F)
    }
    P = polyAjoute(P, Q)
  }
  return P
}

// Forme réduite : sans parenthèses, chaque terme = [nombre] [x | x²], et un
// seul terme par puissance de x, aucun coefficient nul.
function degreMonome(produit) {
  const f = produit.facteurs
  if (f.some(g => g.t === 'par')) return null
  const nbs = f.filter(g => g.t === 'nb'), xs = f.filter(g => g.t === 'x')
  if (nbs.length > 1 || xs.length > 1) return null
  if (nbs.length && (nbs[0].carre || egaux(lireDecimal(nbs[0].v), R0))) return null
  if (!xs.length) return nbs.length ? 0 : null
  return xs[0].carre ? 2 : 1
}
function estReduite(ast) {
  const vus = new Set()
  for (const t of ast.termes) {
    const d = degreMonome(t.produit)
    if (d === null || vus.has(d)) return false
    vus.add(d)
  }
  return true
}
// Forme factorisée : un seul terme (signe devant permis), produit d'au moins
// deux facteurs, au moins un entre parenthèses non constant ; chaque facteur
// entre parenthèses est lui-même réduit.
function estFactorisee(ast) {
  if (ast.termes.length !== 1) return false
  const f = ast.termes[0].produit.facteurs
  const nb = f.length + f.filter(g => g.carre).length
  if (nb < 2) return false
  const pars = f.filter(g => g.t === 'par')
  if (!pars.length) return false
  return pars.every(g => estReduite(g.e) && polynome(g.e).length >= 2)
}
// Développement non réduit (C1 Q3, C3 Q4) : sans parenthèses, chaque terme est
// un monôme, et les termes sont exactement ceux attendus (ordre libre). Vérifier
// seulement le nombre de termes accepterait « x² + x + x − 3 » à tort.
function cleTerme(t) {
  if (degreMonome(t.produit) === null) return null
  return polynome({ t: 'somme', termes: [t] }).map(texteRat).join(';')
}
function termesSontCeux(ast, termes) {
  const a = ast.termes.map(cleTerme)
  if (a.some(k => k === null)) return false
  const b = termes.map(x => { const e = analyserExpression(x); return e && e.termes.length === 1 ? cleTerme(e.termes[0]) : null })
  if (b.some(k => k === null)) return false
  return a.slice().sort().join('|') === b.slice().sort().join('|')
}
function formeRespectee(ast, forme, trou) {
  if (forme === 'quelconque') return true
  if (forme === 'developpee_non_reduite') return Array.isArray(trou && trou.termes) && termesSontCeux(ast, trou.termes)
  return forme === 'factorisée' ? estFactorisee(ast) : estReduite(ast)
}

// ── Formules de tableur et décompositions (étiquettes) ────────────
//
// Saisie = suite d'étiquettes. Deux étiquettes de chiffres posées côte à côte
// forment un seul nombre, comme au clavier (décision du 23/12).
function regrouperChiffres(etiquettes) {
  const out = []
  for (const e of etiquettes) {
    const s = String(e)
    if (/^\d+$/.test(s) && out.length && /^\d+$/.test(out[out.length - 1])) out[out.length - 1] += s
    else out.push(s)
  }
  return out
}
function colonneLigne(ref) {
  const m = /^([A-Z])(\d+)$/.exec(ref)
  return m ? { col: m[1].charCodeAt(0) - 65, lig: Number(m[2]) } : null
}
// Évalue la formule (sans « = ») pour une valeur de la cellule de référence.
// Toute autre cellule que la référence rend la formule fausse (null).
function evaluerFormule(jetons, reference, valeur) {
  let p = 0
  const val = lireDecimal(String(valeur)) || rat(BigInt(valeur))
  function prim() {
    const j = jetons[p]
    if (j === undefined) throw new Error('fin')
    if (/^\d+$/.test(j)) { p++; return rat(BigInt(j)) }
    if (/^[A-Z]\d+$/.test(j)) { p++; if (j !== reference) throw new Error('cellule'); return val }
    if (j === '−' || j === '-') { p++; const v = prim(); return rat(-v.n, v.d) }
    throw new Error('jeton')
  }
  function terme() {
    let a = prim()
    while (jetons[p] === '*' || jetons[p] === '/') { const op = jetons[p++]; const b = prim(); a = op === '*' ? multiplie(a, b) : divise(a, b) }
    return a
  }
  function expr() {
    let a = terme()
    while (jetons[p] === '+' || jetons[p] === '−' || jetons[p] === '-') { const op = jetons[p++]; const b = terme(); a = op === '+' ? ajoute(a, b) : soustrait(a, b) }
    return a
  }
  const r = expr()
  if (p !== jetons.length) throw new Error('reste')
  return r
}

// ── Calcul construit avec des étiquettes (mode « calcul ») ─────────
//
// Étiquettes : nombres entiers ou décimaux (« 3,6 »), « ² », « ³ », × ÷ + −
// (et * /), parenthèses. Deux nombres côte à côte : non reconnu (pas de
// chiffres collés ici, à la différence des formules). Priorités usuelles.
// Renvoie { valeur, operations:Set } ou null si l'écriture est mal formée.
const OPS_CALCUL = { '×': '×', '*': '×', '÷': '÷', '/': '÷', '+': '+', '−': '−', '-': '−' }
function evaluerCalcul(liste) {
  const j = liste.map(x => String(x).trim())
  let p = 0
  const ops = new Set()
  function prim() {
    const t = j[p]
    if (t === undefined) return null
    let v
    if (t === '(') { p++; v = somme(); if (!v || j[p] !== ')') return null; p++ }
    else { v = lireDecimal(t); if (!v || /^[-+−]/.test(t)) return null; p++ }
    while (j[p] === '²' || j[p] === '³') { v = j[p] === '²' ? multiplie(v, v) : multiplie(v, multiplie(v, v)); ops.add(j[p]); p++ }
    return v
  }
  function produit() {
    let a = prim()
    if (!a) return null
    while (OPS_CALCUL[j[p]] === '×' || OPS_CALCUL[j[p]] === '÷') {
      const op = OPS_CALCUL[j[p++]]; ops.add(op)
      const b = prim()
      if (!b) return null
      if (op === '÷' && b.n === 0n) return null
      a = op === '×' ? multiplie(a, b) : divise(a, b)
    }
    return a
  }
  function somme() {
    let a = produit()
    if (!a) return null
    while (OPS_CALCUL[j[p]] === '+' || OPS_CALCUL[j[p]] === '−') {
      const op = OPS_CALCUL[j[p++]]; ops.add(op)
      const b = produit()
      if (!b) return null
      a = op === '+' ? ajoute(a, b) : soustrait(a, b)
    }
    return a
  }
  if (!j.length) return null
  const v = somme()
  if (!v || p !== j.length) return null
  return { valeur: v, operations: ops }
}

// Étiquettes : chacune doit être dans la liste du sujet ; en mode « suite »,
// un morceau ne sert pas plus de fois qu'il n'apparaît dans la liste.
function etiquettesPermises(s, liste, unique) {
  if (!Array.isArray(s) || !Array.isArray(liste)) return false
  const reste = {}
  for (const e of liste) reste[e] = (reste[e] || 0) + 1
  for (const e of s) {
    const k = String(e)
    if (!reste[k]) return false
    if (unique) reste[k]--
  }
  return true
}

// Clé d'une valeur attendue dans une condition : rationnel normalisé pour un
// nombre, sinon le texte (identifiant de choix « c2 »).
function cleValeur(v) { const n = lireNombre(v); return n ? texteRat(n.valeur) : String(v) }
// Résultat d'un trou déjà corrigé : partie en cours (contexte.courant) ou
// partie précédente (contexte.resultats).
function resultatCite(si, contexte) {
  if (!contexte) return null
  if (!si.partie || si.partie === contexte.partie) return contexte.courant ? contexte.courant[si.trou] : null
  return contexte.resultats && contexte.resultats[si.partie] ? contexte.resultats[si.partie][si.trou] : null
}
function conditionVraie(si, contexte) {
  const r = resultatCite(si, contexte)
  return !!(r && r.etat === 'juste' && r.cle === cleValeur(si.valeur))
}

// ── Vide / reconnu ─────────────────────────────────────────────────

function estVide(type, s) {
  if (s === null || s === undefined) return true
  if (typeof s === 'string') return s.trim() === ''
  if (Array.isArray(s)) return s.length === 0
  if (type === 'fraction') return estVide('', s.num) && estVide('', s.den)
  if (type === 'pythagore') return estVide('', s.hyp) && !(Array.isArray(s.cotes) && s.cotes.some(c => !estVide('', c)))
  if (type === 'rapport') return estVide('', s.num) && estVide('', s.den)
  return false
}

// ── Correction d'un trou (hors groupes) ────────────────────────────
//
// Renvoie { etat: 'juste'|'faux'|'vide'|'non_reconnu', motif?, cle? }.
// motif (message après un refus, règle 13 de la fiche) : 'pas_irreductible',
// 'arrondi', 'forme', 'sens', 'plage', 'doublon'. cle = valeur normalisée de la
// saisie, utilisée par les groupes (doublon) et les conditions (F4).
const JUSTE = { etat: 'juste' }
function corrigerTrou(trou, s, partie, contexte) {
  const type = trou.type
  if (estVide(type, s)) return { etat: 'vide' }
  switch (type) {
    case 'choix': {
      const bons = Array.isArray(trou.bons) ? trou.bons : [trou.bon]
      return bons.includes(s) ? { etat: 'juste', cle: String(s) } : { etat: 'faux', cle: String(s) }
    }
    case 'nombre': {
      const lu = lireNombre(s)
      if (!lu) return { etat: 'non_reconnu' }
      const cle = texteRat(lu.valeur)
      // egal_a : le nombre doit valoir le calcul du trou cité quand celui-ci est
      // juste (C4 Q1 : 126 ÷ 12 → 10,5, ou 210 ÷ 12 → 17,5).
      if (trou.egal_a) {
        const r = contexte && contexte.courant ? contexte.courant[trou.egal_a] : null
        if (r && r.etat === 'juste' && r.cle !== cle) return { etat: 'faux', cle }
      }
      const acceptes = acceptesSi(trou, contexte, trou.acceptes || [])
      for (const a of acceptes) {
        const att = lireNombre(a)
        if (!att) continue
        if (lu.fraction) {
          if (att.fraction && att.fraction.num === lu.fraction.num && att.fraction.den === lu.fraction.den) return { etat: 'juste', cle }
        } else if (!att.fraction && egaux(att.valeur, lu.valeur)) return { etat: 'juste', cle }
      }
      // Même valeur qu'une réponse acceptée, mais écriture non acceptée
      const memeValeur = acceptes.some(a => { const att = lireNombre(a); return att && egaux(att.valeur, lu.valeur) })
      if (memeValeur && lu.fraction) return { etat: 'faux', motif: 'pas_irreductible', cle }
      if (partie && partie.arrondi && !lu.fraction) {
        for (const a of acceptes) {
          const att = lireNombre(a)
          if (!att || att.fraction) continue
          const d = nbDecimales(a)
          const ecart = soustrait(lu.valeur, att.valeur)
          const absEcart = ecart.n < 0n ? rat(-ecart.n, ecart.d) : ecart
          if (nbDecimales(s) > d && compare(absEcart, rat(1n, 10n ** BigInt(d))) < 0) return { etat: 'faux', motif: 'arrondi', cle }
        }
      }
      return { etat: 'faux', cle }
    }
    case 'lecture': {
      const v = lireDecimal(s)
      if (!v) return { etat: 'non_reconnu' }
      const ok = compare(v, lireDecimal(trou.min)) >= 0 && compare(v, lireDecimal(trou.max)) <= 0
      return ok ? { etat: 'juste', cle: texteRat(v) } : { etat: 'faux', motif: 'plage', cle: texteRat(v) }
    }
    case 'fraction': {
      if (typeof s !== 'object') return { etat: 'non_reconnu' }
      const n = String(s.num ?? '').replace(/[\s\u00a0\u202f]/g, '').replace(/−/g, '-')
      const d = String(s.den ?? '').replace(/[\s\u00a0\u202f]/g, '')
      if (!/^[-+]?\d+$/.test(n) || !/^\d+$/.test(d) || BigInt(d) === 0n) return { etat: 'non_reconnu' }
      const [an, ad] = trou.attendu.replace(/−/g, '-').split('/').map(x => BigInt(x.trim()))
      if (BigInt(n) === an && BigInt(d) === ad) return JUSTE
      if (egaux(rat(BigInt(n), BigInt(d)), rat(an, ad))) return { etat: 'faux', motif: 'pas_irreductible' }
      return { etat: 'faux' }
    }
    case 'expression': {
      const ast = analyserExpression(s)
      if (!ast) return { etat: 'non_reconnu' }
      const P = polynome(ast)
      const cle = P.map(texteRat).join(';')
      const attendus = acceptesExpression(trou, contexte)
      if (!attendus.some(A => polyEgaux(A, P))) return { etat: 'faux', cle }
      if (!formeRespectee(ast, trou.forme, trou)) return { etat: 'faux', motif: 'forme', cle }
      return { etat: 'juste', cle }
    }
    case 'pythagore': {
      if (typeof s !== 'object' || !Array.isArray(s.cotes) || s.cotes.length !== 2) return { etat: 'non_reconnu' }
      const ok = seg(s.hyp) === seg(trou.hyp) && s.cotes.map(seg).sort().join('|') === trou.cotes.map(seg).sort().join('|')
      return ok ? JUSTE : { etat: 'faux' }
    }
    case 'formule': {
      if (!Array.isArray(s) || (trou.etiquettes && s.some(e => !trou.etiquettes.includes(String(e))))) return { etat: 'non_reconnu' }
      const j = regrouperChiffres(s)
      if (j[0] !== '=' || j.slice(1).includes('=')) return { etat: 'non_reconnu' }
      const ref = colonneLigne(trou.reference)
      try {
        for (let k = 0; k < trou.valeurs.length; k++) {
          // Recopie : la référence relative se décale avec la cellule.
          const decalee = trou.recopie === 'bas'
            ? String.fromCharCode(65 + ref.col) + (ref.lig + k)
            : String.fromCharCode(65 + ref.col + k) + ref.lig
          const jetons = j.slice(1).map(x => {
            const c = colonneLigne(x)
            if (!c) return x
            const nc = trou.recopie === 'bas' ? String.fromCharCode(65 + c.col) + (c.lig + k) : String.fromCharCode(65 + c.col + k) + c.lig
            return nc
          })
          const r = evaluerFormule(jetons, decalee, trou.valeurs[k])
          if (!egaux(r, rat(BigInt(trou.resultats[k])))) return { etat: 'faux' }
        }
        return JUSTE
      } catch (e) {
        return e.message === 'cellule' ? { etat: 'faux' } : { etat: 'non_reconnu' }
      }
    }
    case 'decomposition': {
      if (!Array.isArray(s) || (trou.etiquettes && s.some(e => !trou.etiquettes.includes(String(e))))) return { etat: 'non_reconnu' }
      const j = regrouperChiffres(s)
      const facteurs = []
      for (let k = 0; k < j.length; k++) {
        if (k % 2 === 0) { if (!/^\d+$/.test(j[k])) return { etat: 'non_reconnu' }; facteurs.push(Number(j[k])) }
        else if (j[k] !== '×') return { etat: 'non_reconnu' }
      }
      if (j.length % 2 === 0) return { etat: 'non_reconnu' }
      const ok = facteurs.slice().sort((a, b) => a - b).join('×') === trou.facteurs.slice().sort((a, b) => a - b).join('×')
      return ok ? JUSTE : { etat: 'faux' }
    }
    case 'rapport': {
      // Hors groupe Thalès (n'existe pas dans la banque actuelle) : écriture exacte.
      if (typeof s !== 'object') return { etat: 'non_reconnu' }
      const attendus = acceptesSi(trou, contexte, [trou.attendu], 'attendu')
      const cle = seg(s.num) + '/' + seg(s.den)
      return attendus.some(a => a && seg(s.num) === seg(a[0]) && seg(s.den) === seg(a[1])) ? { etat: 'juste', cle } : { etat: 'faux', cle }
    }
    case 'etiquettes': {
      if (trou.mode === 'calcul') {
        if (!etiquettesPermises(s, trou.etiquettes, false)) return { etat: 'non_reconnu' }
        const c = evaluerCalcul(s)
        if (!c) return { etat: 'non_reconnu' }
        const cle = texteRat(c.valeur)
        // Au moins une opération : un nombre seul n'est pas un calcul. Une puissance
        // en est une (V3 Q2 : « 3³ »).
        const nbOps = ['×', '÷', '+', '−', '²', '³'].filter(o => c.operations.has(o)).length
        if (!nbOps) return { etat: 'faux', cle }
        const bonneValeur = acceptesSi(trou, contexte, trou.valeurs || []).some(v => { const n = lireNombre(v); return n && egaux(n.valeur, c.valeur) })
        if (!bonneValeur) return { etat: 'faux', cle }
        if ((trou.operations || []).some(o => !c.operations.has(OPS_CALCUL[o] || o))) return { etat: 'faux', motif: 'operation', cle }
        return { etat: 'juste', cle }
      }
      // Mode « suite » : une des suites acceptées, morceau par morceau.
      if (!etiquettesPermises(s, trou.etiquettes, true)) return { etat: 'non_reconnu' }
      const lu = s.map(x => String(x).trim())
      const cle = lu.join(' ')
      const ok = (trou.acceptes || []).some(a => a.length === lu.length && a.every((x, i) => String(x).trim() === lu[i]))
      return ok ? { etat: 'juste', cle } : { etat: 'faux', cle }
    }
    default:
      return { etat: 'faux' }
  }
}

// Réponses conditionnelles (acceptes_si) : [{ si:{ partie?, trou, valeur }, acceptes:[…] }]
// (ou attendu:[num, den] pour une fraction de côtés). Elles s'ajoutent quand la
// réponse de l'élève au trou cité est juste et vaut la condition (G1 Q4 : si ②
// = sin, alors ③ = AC / BC).
function acceptesSi(trou, contexte, base, cleAjout) {
  const out = base.slice()
  for (const c of trou.acceptes_si || []) {
    if (!c || !c.si || !conditionVraie(c.si, contexte)) continue
    if (cleAjout === 'attendu') { if (Array.isArray(c.attendu)) out.push(c.attendu) }
    else for (const a of c.acceptes || []) out.push(a)
  }
  return out
}

// Polynômes acceptés pour un trou « expression ». acceptes_si (F4 Q4, décision
// du 23/12) : les écritures conditionnelles valent si la réponse de l'élève au
// trou cité est juste et a la valeur de la condition.
function acceptesExpression(trou, contexte) {
  const polys = (trou.acceptes || []).map(a => polynome(analyserExpression(a)))
  for (const c of trou.acceptes_si || []) {
    const r = contexte && contexte.resultats && contexte.resultats[c.si.partie] && contexte.resultats[c.si.partie][c.si.trou]
    const attendu = polynome(analyserExpression(c.si.valeur))
    if (r && r.etat === 'juste' && r.cle === attendu.map(texteRat).join(';')) {
      for (const a of c.acceptes) polys.push(polynome(analyserExpression(a)))
    }
  }
  return polys
}

// ── Groupes ────────────────────────────────────────────────────────

// Deux trous interchangeables : chacun juste s'il vaut une des réponses ;
// la même valeur deux fois est refusée (le second trou).
function appliquerInterchangeables(groupe, res) {
  const vus = new Set()
  for (const n of groupe.trous) {
    const r = res[n]
    if (r.etat !== 'juste') continue
    if (vus.has(r.cle)) res[n] = { etat: 'faux', motif: 'doublon', cle: r.cle }
    else vus.add(r.cle)
  }
}

// Thalès : chaque fraction est un couple de côtés correspondants, les couples
// sont différents, toutes dans le même sens (direct = comme les couples).
// Jugée en bloc : une égalité qui mélange les sens est refusée (motif 'sens').
// Renvoie le sens retenu ('directe' | 'inverse' | null) pour les valeurs liées.
// Un segment se nomme dans les deux sens : [GF] = [FG]. Deux lettres
// majuscules = un segment, comparé lettres triées (G4 Q3 : la banque attend
// « GF », les étiquettes proposent « FG » ; constaté le 23/12/2026).
function seg(x) { const t = String(x == null ? '' : x).trim(); return /^[A-Z]{2}$/.test(t) ? t.split('').sort().join('') : t }

function appliquerThales(groupe, saisiesPartie, res) {
  const cles = groupe.couples.map(c => seg(c[0]) + '/' + seg(c[1]))
  const infos = groupe.trous.map(n => {
    const s = saisiesPartie[n]
    if (estVide('rapport', s)) return { n, etat: 'vide' }
    if (typeof s !== 'object' || estVide('', s.num) || estVide('', s.den)) return { n, etat: 'non_reconnu' }
    const d = cles.indexOf(seg(s.num) + '/' + seg(s.den)), i = cles.indexOf(seg(s.den) + '/' + seg(s.num))
    if (d >= 0) return { n, couple: d, sens: 'directe' }
    if (i >= 0) return { n, couple: i, sens: 'inverse' }
    return { n, etat: 'faux' }
  })
  const valides = infos.filter(x => x.couple !== undefined)
  const nDir = valides.filter(x => x.sens === 'directe').length
  const sens = !valides.length ? null : nDir >= valides.length - nDir ? 'directe' : 'inverse'
  const melange = valides.some(x => x.sens !== sens)
  const vus = new Set()
  for (const x of infos) {
    if (x.couple === undefined) { res[x.n] = { etat: x.etat }; continue }
    if (melange) { res[x.n] = { etat: 'faux', motif: 'sens' }; continue }
    if (vus.has(x.couple)) { res[x.n] = { etat: 'faux', motif: 'doublon' }; continue }
    vus.add(x.couple)
    res[x.n] = { etat: 'juste' }
  }
  return melange ? null : sens
}

// Ligne « On remplace » de Thalès (groupe thales avec doit_contenir) : les
// couples sont les fractions avec valeurs (« 4,5 » / « 6 », « MN » / « 10 ») ;
// l'égalité doit contenir la fraction de la longueur cherchée, sinon elle ne
// permet pas de la calculer : tous les trous du groupe sont faux (motif
// 'inconnue').
function exigerInconnues(groupe, saisiesPartie, res) {
  const presentes = new Set()
  for (const n of groupe.trous) {
    const s = saisiesPartie[n]
    if (res[n] && res[n].etat === 'juste' && s && typeof s === 'object') { presentes.add(seg(s.num)); presentes.add(seg(s.den)) }
  }
  if (groupe.doit_contenir.every(x => presentes.has(seg(x)))) return
  for (const n of groupe.trous) if (res[n] && res[n].etat === 'juste') res[n] = { etat: 'faux', motif: 'inconnue' }
}

// ── Correction d'un exercice ───────────────────────────────────────
//
// exercice : la ligne de examen_p2_exercices ({ sujet, reponses }) ; saisies : { "<partie>": { "<n>": saisie } }.
// Formes des saisies : choix "c3" · nombre / lecture "40,2" (ou "3/4") ·
// fraction { num, den } (signe porté par num) · expression "x² − 5x" ·
// pythagore { hyp, cotes:[a, b] } · rapport { num, den } ·
// formule ["=", "8", "*", "A2", "−", "6"] · decomposition ["2", "×", "3", …] ·
// etiquettes ["si deux droites", "sont perpendiculaires", …] ou ["16", "×", "12", "÷", "2"].
//
// Renvoie { points, max, reussi, parties:[{ id, bareme, points, raisonnement,
// resultat, trous:[{ n, etat, motif? }] }] }. raisonnement / resultat : true,
// false, ou null quand la partie n'a pas ce demi-point. Ne lève jamais : une
// saisie mal formée est « non reconnue ».
function corrigerExercice(exercice, saisies) {
  const reponses = exercice && exercice.reponses
  const S = saisies && typeof saisies === 'object' ? saisies : {}
  // Étiquettes permises (dans le sujet) pour les trous à composer
  const etiquettes = {}
  for (const p of (exercice && exercice.sujet && exercice.sujet.parties) || []) {
    for (const t of p.trous) if (t.saisie && t.saisie.etiquettes) etiquettes[p.id + '|' + t.n] = t.saisie.etiquettes
  }
  const contexte = { resultats: {} }
  const parties = []
  for (const partie of (reponses && reponses.parties) || []) {
    const sp = S[partie.id] && typeof S[partie.id] === 'object' ? S[partie.id] : {}
    const res = {}
    const groupeDe = {}
    for (const g of partie.groupes || []) for (const n of g.trous) groupeDe[n] = g
    // 1. Thalès d'abord (le sens choisi fixe les valeurs liées)
    const valeursLiees = {}
    for (const g of partie.groupes || []) {
      if (g.type !== 'thales') continue
      const sens = appliquerThales(g, sp, res)
      if (g.valeurs) for (const n of g.valeurs.trous) valeursLiees[n] = g.valeurs[sens || 'directe']
      if (g.doit_contenir) exigerInconnues(g, sp, res)
    }
    contexte.partie = partie.id
    contexte.courant = res
    // 2. Trous un par un
    for (const trou of partie.trous) {
      if (res[trou.n]) continue
      let t = valeursLiees[trou.n] ? { ...trou, acceptes: valeursLiees[trou.n] } : trou
      if (etiquettes[partie.id + '|' + trou.n]) t = { ...t, etiquettes: etiquettes[partie.id + '|' + trou.n] }
      try { res[trou.n] = corrigerTrou(t, sp[trou.n], partie, contexte) } catch (e) { res[trou.n] = { etat: 'non_reconnu' } }
    }
    // 3. Interchangeables
    for (const g of partie.groupes || []) if (g.type === 'interchangeables') appliquerInterchangeables(g, res)
    contexte.resultats[partie.id] = res
    // 4. Barème
    const juste = n => res[n].etat === 'juste'
    const ids = r => partie.trous.filter(t => t.role === r).map(t => t.n)
    let points, raisonnement = null, resultat = null
    if (partie.bareme === 'mixte') {
      raisonnement = ids('raisonnement').every(juste)
      const conclusions = ids('conclusion')
      resultat = ids('resultat').concat(conclusions).every(juste) && (raisonnement || !conclusions.length)
      points = (raisonnement ? 0.5 : 0) + (resultat ? 0.5 : 0)
    } else {
      const tout = partie.trous.every(t => juste(t.n))
      if (partie.bareme === 'demonstration') raisonnement = tout; else resultat = tout
      points = tout ? 1 : 0
    }
    parties.push({
      id: partie.id, bareme: partie.bareme, points, raisonnement, resultat,
      trous: partie.trous.map(t => {
        const r = res[t.n]
        return r.motif ? { n: t.n, etat: r.etat, motif: r.motif } : { n: t.n, etat: r.etat }
      })
    })
  }
  const points = parties.reduce((a, p) => a + p.points, 0)
  const max = parties.length
  return { points, max, reussi: max > 0 && points * 10 >= max * 7, parties }
}

// ── Tirage et sujet envoyé à l'élève ───────────────────────────────

// « Un exercice » : un exercice pas encore vu, au hasard ; s'ils ont tous été
// vus, on repart de tous (reboucle). exercices : [{ id, … }] déjà filtrés par
// statut (actif, ou aussi brouillon pour le prof).
function tirerExercice(exercices, dejaVus = new Set(), alea = Math.random) {
  if (!Array.isArray(exercices) || !exercices.length) return null
  const neufs = exercices.filter(e => !dejaVus.has(e.id))
  const pool = neufs.length ? neufs : exercices
  return { exercice: pool[Math.floor(alea() * pool.length) % pool.length], reboucle: !neufs.length }
}

// Graine stable (FNV-1a) puis générateur linéaire, comme la maquette.
function hacher(texte) {
  let h = 2166136261
  for (const c of String(texte)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0 }
  return h
}
function melangeStable(liste, graine, bonId) {
  const copie = liste.slice()
  let h = hacher(graine)
  for (let i = copie.length - 1; i > 0; i--) {
    h = (Math.imul(h, 1103515245) + 12345) >>> 0
    const j = h % (i + 1);
    [copie[i], copie[j]] = [copie[j], copie[i]]
  }
  if (bonId !== undefined && copie.length > 1 && copie[0].id === bonId) copie.push(copie.shift())
  return copie
}

// Sujet pour l'élève : la colonne `sujet`, choix mélangés de façon stable pour
// la tentative (graine), bonne réponse jamais en premier, ordre naturel gardé.
// N'ajoute aucune donnée de `reponses` : seul l'ordre des choix en dépend.
function sujetPourClient(exercice, graine) {
  const sujet = JSON.parse(JSON.stringify(exercice.sujet))
  const bons = {}
  for (const p of exercice.reponses.parties) for (const t of p.trous) if (t.type === 'choix') bons[p.id + '|' + t.n] = t.bon || (t.bons && t.bons[0])
  for (const p of sujet.parties) {
    for (const t of p.trous) {
      // Morceaux d'une phrase, d'une ligne de script ou d'une série : mélangés
      // (sinon l'ordre de la liste donnerait la réponse).
      if (t.saisie.type === 'etiquettes' && t.saisie.mode === 'suite' && !t.saisie.ordre_naturel) {
        t.saisie.etiquettes = melangeStable(t.saisie.etiquettes, graine + '|' + p.id + '|' + t.n)
        continue
      }
      if (t.saisie.type !== 'choix' || t.saisie.ordre_naturel) continue
      t.saisie.choix = melangeStable(t.saisie.choix, graine + '|' + p.id + '|' + t.n, bons[p.id + '|' + t.n])
    }
  }
  // code et thème : affichés en tête du résultat (« Exercice F4 · Fonctions », 28/12/2026).
  return { id: exercice.id, code: exercice.code, theme: exercice.theme, enonce_html: sujet.enonce_html, parties: sujet.parties }
}

// ── Échanges avec api/examen.js ────────────────────────────────────

// Liste envoyée par le navigateur ([{ partie, n, valeur }], stockée telle
// quelle dans examens_progression.reponses) → saisies { partie: { n: valeur } }.
// Seuls les trous qui existent dans l'exercice sont gardés ; une valeur trop
// longue (plus de 2 000 caractères en JSON) est ignorée. Ne lève jamais.
const MAX_SAISIE = 2000
function saisiesDepuisListe(liste, exercice) {
  const S = {}
  if (!Array.isArray(liste)) return S
  const existe = {}
  for (const p of (exercice && exercice.reponses && exercice.reponses.parties) || []) {
    for (const t of p.trous) existe[p.id + '|' + t.n] = true
  }
  for (const e of liste.slice(0, 400)) {
    if (!e || typeof e !== 'object') continue
    const partie = String(e.partie), n = Number(e.n)
    if (!existe[partie + '|' + n]) continue
    let taille
    try { taille = JSON.stringify(e.valeur === undefined ? null : e.valeur).length } catch (x) { continue }
    if (taille > MAX_SAISIE) continue
    if (!S[partie]) S[partie] = {}
    S[partie][n] = e.valeur
  }
  return S
}

// Correction renvoyée après la remise : le résultat de corrigerExercice, plus,
// par partie, la notion, la rédaction attendue, l'explication et la bonne
// réponse de chaque trou (colonne `corrections`).
function correctionPourClient(exercice, resultat) {
  const cor = {}
  for (const p of (exercice.corrections && exercice.corrections.parties) || []) cor[p.id] = p
  // Rôle de chaque trou (raisonnement, résultat, conclusion) : sans réponse,
  // il ne sert qu'à expliquer le barème dans la correction.
  const roles = {}
  for (const p of (exercice.reponses && exercice.reponses.parties) || []) for (const t of p.trous) roles[p.id + '|' + t.n] = t.role
  return {
    points: resultat.points, max: resultat.max, reussi: resultat.reussi,
    parties: resultat.parties.map(p => {
      const c = cor[p.id] || { trous: [] }
      const bonnes = {}
      for (const t of c.trous || []) bonnes[t.n] = t.reponse
      return {
        id: p.id, bareme: p.bareme, points: p.points, raisonnement: p.raisonnement, resultat: p.resultat,
        notion: c.notion || '', attendue: c.attendue || '', explication: c.explication || '',
        trous: p.trous.map(t => ({ ...t, role: roles[p.id + '|' + t.n] || null, reponse: bonnes[t.n] ?? null }))
      }
    })
  }
}

// Ce qui est écrit dans examens_blancs : détail par partie (scores_themes) et
// parties incomplètes « Q3b — notion » (questions_ratees, tableau de texte).
function resumePourBase(exercice, resultat) {
  const notions = {}
  for (const p of (exercice.corrections && exercice.corrections.parties) || []) notions[p.id] = p.notion
  return {
    scores_themes: {
      code: exercice.code, theme: exercice.theme,
      parties: resultat.parties.map(p => ({ id: p.id, points: p.points, raisonnement: p.raisonnement, resultat: p.resultat }))
    },
    questions_ratees: resultat.parties.filter(p => p.points < 1).map(p => 'Q' + p.id + ' — ' + (notions[p.id] || ''))
  }
}

module.exports = {
  DUREE_EXO_S, PLAFOND_EXO_S,
  tirerExercice, sujetPourClient, corrigerExercice,
  saisiesDepuisListe, correctionPourClient, resumePourBase,
  // exportées pour les tests
  analyserExpression, polynome, estReduite, estFactorisee, lireNombre, regrouperChiffres, evaluerCalcul
}
