// js/examen-partie2.js — Examen blanc type Brevet, Partie 2, « Un exercice » :
// saisie des trous, « Ta rédaction, à relire », écrans de résultat et de
// correction. Maquettes validées par CM le 23/12/2026 (canevas « Partie 2 —
// justification » : écrans « 5a renforcé », essais cliquables R_Expression,
// R_Formule, R_Fraction, et les 5 écrans « Un exercice »).
//
// Un SEUL nom global : window.ExamenP2 (dans un navigateur). Sous Node, le même
// fichier s'importe par require() (test : lib/examen-partie2-page.manual-test.js).
// Styles : css/examen-partie2.css. À charger APRÈS js/explication.js (utilisé
// s'il est présent).
//
// Ce module ne corrige rien : la correction est faite par le serveur
// (lib/examen-partie2.js). La lecture ci-dessous (nombres, expressions avec x,
// formules) ne sert qu'à prévenir l'élève d'une « réponse non reconnue » avant
// qu'il rende son exercice ; elle suit les mêmes règles que le serveur.
//
// Règles d'ergonomie (maquettes) :
//   • le trou ouvert est entouré en orange, son panneau s'ouvre sous sa ligne ;
//   • un choix ou « OK » remplit le trou et ouvre le trou vide suivant ;
//   • pour changer une réponse, on touche le trou rempli ;
//   • « Ta rédaction, à relire » s'affiche quand tous les trous de la partie
//     sont remplis ;
//   • pas de touche × sur le clavier des expressions (elle se confond avec x).
(function () {
  'use strict'

  var NUM = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳'
  var MOTIFS = {
    pas_irreductible: 'Pas irréductible',
    arrondi: 'Pas arrondi comme demandé',
    forme: 'Pas sous la forme demandée',
    sens: 'Égalité dans le mauvais sens',
    plage: 'Hors de la plage de lecture',
    doublon: 'Deux fois la même valeur',
    operation: 'Le calcul n\'utilise pas les opérations attendues',
    inconnue: 'L\'égalité ne permet pas de calculer la longueur cherchée'
  }

  // Crayon (rappel « brouillon et calculatrice », retours du 24/12/2026)
  var CRAYON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l4-1 11-11-3-3L5 16l-1 4z"/><path d="M14 6l3 3"/></svg>'
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  }
  // « ∠ABC » est un jeton : chapeau sur la lettre du milieu (le sommet).
  function angles(s) { return String(s || '').replace(/∠([A-Z])([A-Z])([A-Z])/g, '$1$2\u0302$3') }
  function txt(s) { return angles(esc(s)) }
  // ── Calculs et fractions comme sur papier (retours du 24/12/2026) ──
  // Jamais de coupure de ligne autour de + − × ÷, ni devant « = » ou « ≈ » :
  // une ligne trop longue ne se coupe qu'APRÈS un « = » (« x − 5 » reste entier).
  // « a / b » (nombres ou noms de segments) s'affiche en hauteur, comme sur
  // papier ; les unités (km/h, g/cm³) ne sont pas touchées. Seul le texte est
  // transformé, jamais l'intérieur d'une balise.
  var FRAC = /(^|[^\w,])(−?)(\d+(?:,\d+)?|[A-Z]{1,3})\s?\/\s?(\d+(?:,\d+)?|[A-Z]{1,3})(?![\w,])/g
  function fracHtml(neg, num, den) {
    return '<span class="p2-frac">' + (neg ? '<span class="p2-frac-signe">−</span>' : '') +
      '<span class="p2-frac-corps"><span class="p2-frac-num">' + num + '</span><span class="p2-frac-den">' + den + '</span></span></span>'
  }
  function insecable(s) { return s.replace(/ ([+−×÷]) /g, '\u00a0$1\u00a0').replace(/ ([=≈])/g, '\u00a0$1') }
  function fractions(s) {
    // Deux passes : dans « a / b = c / d », la 2e fraction suit la 1re de près.
    // Chaque fraction reste collée à ce qui la touche sans espace : « arctan(1,5 / 2,55) »
    // ne se coupe pas entre la fraction et sa parenthèse.
    var morceaux = []
    for (var i = 0; i < 2; i++) s = s.replace(FRAC, function (m, av, neg, num, den) { morceaux.push(fracHtml(!!neg, num, den)); return av + '\u0001' + (morceaux.length - 1) + '\u0002' })
    if (!morceaux.length) return s
    return s.replace(/\S*\u0001\d+\u0002\S*/g, function (w) { return '<span class="p2-insec">' + w + '</span>' })
      .replace(/\u0001(\d+)\u0002/g, function (m, k) { return morceaux[+k] })
  }
  function enMaths(html) {
    return String(html).split(/(<[^>]*>)/).map(function (m, i) { return i % 2 ? m : fractions(insecable(m)) }).join('')
  }
  function txtm(s) { return enMaths(txt(s)) }
  function expl(t) {
    t = angles(t)
    if (typeof window !== 'undefined' && window.Explication) return window.Explication.html(t)
    return String(t || '').split('\n').filter(Boolean).map(function (l) { return '<div>' + esc(l) + '</div>' }).join('')
  }
  function virgule(n) { return String(n).replace('.', ',') }
  // « ½ » dans les lignes des questions (« ½ pt ») ; le score
  // s'écrit en décimal (« 0,5 / 5 », décision de CM du 23/12/2026).
  function points(p) {
    var e = Math.floor(p), d = p - e
    if (d === 0.5) return e === 0 ? '½' : virgule(p)
    return String(p)
  }

  // ── Lecture (mêmes règles que le serveur) ───────────────────────
  function nombreLisible(s) {
    var t = String(s || '').replace(/[\s\u00a0\u202f]/g, '').replace(/−/g, '-')
    return /^[-+]?\d+([.,]\d+)?$/.test(t) || /^[-+]?\d+\/\d*[1-9]\d*$/.test(t)
  }
  // Expressions : même grammaire que analyserExpression (lib/examen-partie2.js).
  function expressionLisible(s) {
    var t = String(s || '').replace(/[\s\u00a0\u202f]/g, '').replace(/−/g, '-').replace(/\^2/g, '²')
    var tk = [], i = 0
    while (i < t.length) {
      var c = t[i]
      if (/\d/.test(c)) { var m = /^\d+(?:,\d+|\.\d+)?/.exec(t.slice(i)); tk.push({ k: 'nb', v: m[0] }); i += m[0].length }
      else if (c === 'x' || c === 'X') { tk.push({ k: 'x' }); i++ }
      else if ('+-()²'.indexOf(c) >= 0) { tk.push({ k: c }); i++ }
      else return false
    }
    if (!tk.length) return false
    var p = 0
    function un(v) { return /^0*1([.,]0*)?$/.test(v) }
    function somme() {
      if (tk[p] && (tk[p].k === '+' || tk[p].k === '-')) p++
      for (;;) {
        if (!produit()) return false
        if (tk[p] && (tk[p].k === '+' || tk[p].k === '-')) {
          p++
          if (tk[p] && (tk[p].k === '+' || tk[p].k === '-')) return false
          continue
        }
        return true
      }
    }
    function produit() {
      var n = 0
      while (tk[p] && (tk[p].k === 'nb' || tk[p].k === 'x' || tk[p].k === '(')) {
        var a = tk[p]
        if (a.k === 'nb') {
          if (n) return false
          p++
          if (tk[p] && (tk[p].k === 'x' || tk[p].k === '(') && un(a.v)) return false
        } else if (a.k === 'x') p++
        else { p++; if (!somme() || !tk[p] || tk[p].k !== ')') return false; p++ }
        if (tk[p] && tk[p].k === '²') p++
        n++
      }
      return n > 0
    }
    return somme() && p === tk.length
  }
  function etiquettesLisibles(type, liste) {
    var j = []
    liste.forEach(function (e) { if (/^\d+$/.test(e) && j.length && /^\d+$/.test(j[j.length - 1])) j[j.length - 1] += e; else j.push(e) })
    if (type === 'formule') {
      if (j[0] !== '=' || j.length < 2) return false
      var att = true
      for (var k = 1; k < j.length; k++) {
        var op = /^[+−\-*/]$/.test(j[k])
        if (att === op && !(att && (j[k] === '−' || j[k] === '-'))) return false
        if (!(att && (j[k] === '−' || j[k] === '-'))) att = op
      }
      return !att
    }
    if (j.length % 2 === 0) return false
    return j.every(function (x, k) { return k % 2 ? x === '×' : /^\d+$/.test(x) })
  }

  // Calcul construit (mode « calcul ») : même grammaire que evaluerCalcul
  // (lib/examen-partie2.js) : nombre [² ³]… (op nombre [² ³]…)…, parenthèses.
  function calculLisible(liste) {
    var j = (liste || []).map(function (x) { return String(x).trim() }), p = 0
    var OP = { '×': 1, '*': 1, '÷': 1, '/': 1, '+': 1, '−': 1, '-': 1 }
    function prim() {
      var t = j[p]
      if (t === undefined) return false
      if (t === '(') { p++; if (!somme() || j[p] !== ')') return false; p++ }
      else if (/^\d+(?:[.,]\d+)?$/.test(t)) p++
      else return false
      while (j[p] === '²' || j[p] === '³') p++
      return true
    }
    function somme() {
      if (!prim()) return false
      while (OP[j[p]]) { p++; if (!prim()) return false }
      return true
    }
    return j.length > 0 && somme() && p === j.length
  }

  // ── État ───────────────────────────────────────────────────────
  var S = null
  var opts = {}

  function init(exercice, liste, options) {
    opts = options || {}
    S = { exo: exercice, vals: {}, ouvert: null, brouillon: null, aide: {} }
    exercice.parties.forEach(function (p) { S.vals[p.id] = {} })
    ;(liste || []).forEach(function (e) {
      if (e && S.vals[e.partie] && e.valeur !== undefined && e.valeur !== null) S.vals[e.partie][e.n] = e.valeur
    })
    S.ouvert = premierVide(null)
  }
  function partie(pid) { for (var i = 0; i < S.exo.parties.length; i++) if (S.exo.parties[i].id === pid) return S.exo.parties[i]; return null }
  function trou(pid, n) { var p = partie(pid); for (var i = 0; p && i < p.trous.length; i++) if (p.trous[i].n === n) return p.trous[i]; return null }

  function rempli(t, v) {
    if (v === undefined || v === null) return false
    switch (t.saisie.type) {
      case 'fraction': return v && String(v.num || '').trim() !== '' && String(v.den || '').trim() !== ''
      case 'pythagore': return v && v.hyp && v.cotes && v.cotes[0] && v.cotes[1]
      case 'rapport': return v && v.num && v.den
      case 'formule': case 'decomposition': case 'etiquettes': return Array.isArray(v) && v.length > 0
      default: return String(v).trim() !== ''
    }
  }
  function lisible(t, v) {
    switch (t.saisie.type) {
      case 'nombre': return nombreLisible(v)
      case 'fraction': return /^[-+−]?\d+$/.test(String(v.num).trim()) && /^\d*[1-9]\d*$/.test(String(v.den).trim())
      case 'expression': return expressionLisible(v)
      case 'formule': case 'decomposition': return etiquettesLisibles(t.saisie.type, v)
      case 'etiquettes': return t.saisie.mode === 'calcul' ? calculLisible(v) : true
      default: return true
    }
  }
  function premierVide(apres) {
    var liste = []
    S.exo.parties.forEach(function (p) { p.trous.forEach(function (t) { liste.push({ partie: p.id, n: t.n }) }) })
    var debut = 0
    if (apres) for (var i = 0; i < liste.length; i++) if (liste[i].partie === apres.partie && liste[i].n === apres.n) debut = i + 1
    for (var k = debut; k < liste.length; k++) {
      // On reste dans la partie en cours : l'élève passe lui-même à la suivante.
      if (apres && liste[k].partie !== apres.partie) break
      var t = trou(liste[k].partie, liste[k].n)
      if (!rempli(t, S.vals[liste[k].partie][liste[k].n])) return liste[k]
    }
    return null
  }

  // ── Affichage d'une valeur ─────────────────────────────────────
  function texteChoix(t, id) { var c = (t.saisie.choix || []).filter(function (x) { return x.id === id })[0]; return c ? c.texte : '' }
  function texteExpression(v) {
    return String(v || '').replace(/-/g, '−').replace(/\s/g, '').replace(/([^(])([+−])/g, '$1 $2 ')
  }
  function affiche(t, v) {
    if (v === undefined || v === null) return ''
    switch (t.saisie.type) {
      case 'choix': return texteChoix(t, v)
      case 'nombre': return String(v).replace(/-/g, '−').replace('.', ',')
      case 'fraction': return String(v.num).replace(/-/g, '−') + '/' + v.den
      case 'expression': return texteExpression(v)
      case 'pythagore': return v && v.hyp && v.cotes ? (v.hyp || '□') + '² = ' + (v.cotes[0] || '□') + '² + ' + (v.cotes[1] || '□') + '²' : ''
      case 'rapport': return v ? (v.num || '□') + ' / ' + (v.den || '□') : ''
      case 'formule': return (v || []).join('')
      case 'decomposition': return (v || []).join(' ')
      case 'etiquettes': return (v || []).join(' ')
    }
    return String(v)
  }
  // Valeur d'un trou en HTML : fractions en hauteur, signe « − » devant la barre.
  function afficheHtml(t, v) {
    if (v === undefined || v === null) return ''
    var m
    switch (t.saisie.type) {
      case 'expression': return exprHtml(v)
      case 'rapport': return v ? fracHtml(false, esc(v.num || '□'), esc(v.den || '□')) : ''
      case 'fraction': {
        var num = String(v.num || '')
        return fracHtml(/^[-−]/.test(num), esc(num.replace(/^[-−]/, '')), esc(v.den))
      }
      case 'nombre':
        m = /^\s*([-−]?)\s*([^/]*?)\s*\/\s*(.*?)\s*$/.exec(String(v))
        if (m && m[2] && m[3]) return fracHtml(!!m[1], esc(m[2].replace('.', ',')), esc(m[3].replace('.', ',')))
    }
    return txtm(affiche(t, v))
  }
  // Segments d'une ligne de rédaction : texte, trou (1re apparition), ou rappel.
  function segments(ligne, vus) {
    var out = [], tampon = ''
    for (var i = 0; i < ligne.length; i++) {
      var k = NUM.indexOf(ligne[i])
      if (k < 0) { tampon += ligne[i]; continue }
      if (tampon) out.push({ texte: tampon }); tampon = ''
      if (vus[k + 1]) out.push({ rappel: k + 1 })
      else { vus[k + 1] = true; out.push({ trou: k + 1 }) }
    }
    if (tampon) out.push({ texte: tampon })
    return out
  }

  // Une ligne en HTML. Tout ce qui touche un trou sans espace forme avec lui
  // un bloc insécable (« arc①(③). », « ①(∠DEF) », « ② . ») ; « ( ① » et
  // « ① °. » aussi, comme avant. Ailleurs, le texte se coupe normalement et
  // passe par txtm (calculs insécables, fractions en hauteur).
  // rendre(seg) donne le HTML d'un trou ou d'un rappel.
  function ligneHtml(ligne, vus, rendre) {
    var toks = []
    segments(ligne, vus).forEach(function (sg) {
      if (sg.texte === undefined) { toks.push(sg); return }
      sg.texte.split(/(\s+)/).forEach(function (x) { if (x) toks.push({ texte: x, espace: /^\s+$/.test(x) }) })
    })
    function estTrou(t) { return t && t.texte === undefined }
    function lie(k) {
      var a = toks[k - 1], b = toks[k + 1]
      return !!((estTrou(b) && a && !estTrou(a) && /[(«\[]$/.test(a.texte)) ||
        (estTrou(a) && b && !estTrou(b) && !b.espace && /^[.,;:)»\]°%!?]/.test(b.texte)))
    }
    var h = '', texte = '', groupe = [], avecTrou = false
    function vider() {
      if (avecTrou) {
        h += txtm(texte); texte = ''
        h += '<span class="p2-colle">' + groupe.map(function (t, k) {
          if (estTrou(t)) return rendre(t)
          // « arc① » : le préfixe prend le style de la réponse reprise (« arctan »).
          var suiv = groupe[k + 1]
          return suiv && suiv.rappel && /^[a-z]+$/.test(t.texte) ? '<span class="p2-rappel p2-prefixe">' + txt(t.texte) + '</span>' : txt(t.texte)
        }).join('') + '</span>'
      } else groupe.forEach(function (t) { texte += t.texte })
      groupe = []; avecTrou = false
    }
    toks.forEach(function (t, k) {
      if (t.espace && !lie(k)) { vider(); texte += t.texte; return }
      groupe.push(t); if (estTrou(t)) avecTrou = true
    })
    vider()
    return h + txtm(texte)
  }
  // Un texte long (propriété, choix) peut se couper à l'intérieur d'un bloc.
  function long(t, html) { return /^(etiquettes|choix)$/.test(t.saisie.type) ? '<span class="p2-val">' + html + '</span>' : html }

  // ── Ce qu'on attend dans un trou (maquette V_Trous, 23/12/2026) ──
  // Un mot affiché dans le trou, avant même de l'ouvrir. Il dit le GENRE de
  // réponse, jamais la réponse : pour un choix, le nom tiré du titre du trou
  // (« La propriété utilisée » → « propriété ») ; sinon « choix ».
  var MOTS = { nombre: 'nombre', fraction: 'fraction', expression: 'expression', pythagore: 'égalité', rapport: 'fraction', formule: 'formule', decomposition: 'décomposition' }
  function mot(t) {
    // Étiquettes : « propriété », « série », « ligne »… donné par le sujet
    // (saisie.mot) ; sinon « calcul » ou « propriété » selon le mode.
    if (t.saisie.type === 'etiquettes') return t.saisie.mot || (t.saisie.mode === 'calcul' ? 'calcul' : 'propriété')
    if (t.saisie.type !== 'choix') return MOTS[t.saisie.type] || ''
    var ti = String(t.titre || '').trim()
    if (/^compar/i.test(ti)) return 'comparaison'
    if (/^conclusion$/i.test(ti)) return 'conclusion'
    if (/^nature /i.test(ti)) return 'nature'
    var m = /^(?:Le |La |Les |L')(?:plus grand |nom de la )?([A-Za-zÀ-ÿ]+)/.exec(ti)
    return m ? m[1].toLowerCase() : 'choix'
  }
  // Titre du panneau sans le modèle de réponse : « L'égalité à construire :
  // □² = □² + □² » révélait Pythagore avant même le trou de la propriété.
  function titreCourt(t) {
    return String(t.titre || '').replace(/\s*:\s*□.*$/, '').replace(/\s*\((?:touches?|bouton|chacune)[^)]*\)/g, '').trim()
  }
  // L'unité écrite juste après le trou dans la ligne (« Donc DE = ③ cm. » → « cm »).
  function uniteApres(p, n) {
    for (var i = 0; i < p.lignes.length; i++) {
      var k = p.lignes[i].indexOf(NUM[n - 1])
      if (k < 0) continue
      var m = /^\s*([A-Za-zµ€%°]+[²³]?|[€%°])(?=[\s.,;:)]|$)/.exec(p.lignes[i].slice(k + 1))
      // Mots de liaison (« ① ou ② », « ① et ② », « ① x ») : pas une unité.
      return m && !/^(?:ou|et|x|par|de|des|du|le|la|les|un|une|est|sont|donc|car|en|à|au|aux|sur|pour)$/i.test(m[1]) ? m[1] : ''
    }
    return ''
  }
  function aide(p, t) {
    switch (t.saisie.type) {
      case 'choix': return 'Touche ta réponse.'
      case 'nombre':
        if (/fraction/i.test(t.titre)) return 'Écris un nombre ; pour une fraction, utilise la barre « / ».'
        return uniteApres(p, t.n) ? 'Écris seulement le nombre : l\'unité est déjà écrite après le trou.' : 'Écris seulement le nombre.'
      case 'fraction': return t.saisie.signe ? 'Numérateur en haut, dénominateur en bas. Le bouton ± met le signe « − » devant la fraction.' : 'Numérateur en haut, dénominateur en bas.'
      case 'expression': return 'Touche les signes du clavier ci-dessous. Pas de signe × devant une parenthèse : 3(x\u00a0+\u00a01).'
      case 'pythagore': return 'Touche les longueurs. Commence par le plus grand côté.'
      case 'rapport': return 'Touche les longueurs : celle du haut, puis celle du bas.'
      case 'etiquettes':
        return t.saisie.mode === 'calcul' ? 'Touche les nombres et les signes pour écrire ton calcul.' : 'Touche les morceaux dans l\'ordre. Un morceau ne sert qu\'une fois.'
      default: return 'Touche les étiquettes dans l\'ordre.'
    }
  }
  // « OK » sur un nombre illisible : on explique au lieu d'accepter.
  function messageNombre(p, t, v) {
    var s = String(v || '').trim()
    var m = /^([=≈])/.exec(s)
    if (m) return 'Écris seulement le nombre, sans « ' + m[1] + ' ».'
    if (/^[-−+]?\d[\d\s.,/]*\s*[A-Za-zµ€%°²³]+[²³]?\.?$/.test(s)) {
      var u = uniteApres(p, t.n)
      return u ? 'Écris seulement le nombre : « ' + u + ' » est déjà écrit après le trou.' : 'Écris seulement le nombre, sans unité.'
    }
    return 'Ce nombre n\'est pas reconnu : écris par exemple 12,5' + (/fraction/i.test(t.titre) ? ' ou 3/4' : '') + '.'
  }

  // ── Panneaux de saisie ─────────────────────────────────────────
  function brouillon(p, t) {
    if (S.brouillon && S.brouillon.partie === p.id && S.brouillon.n === t.n) return S.brouillon
    var v = S.vals[p.id][t.n]
    var b = { partie: p.id, n: t.n }
    if (t.saisie.type === 'nombre') b.v = v ? String(v) : ''
    if (t.saisie.type === 'fraction') b.v = v ? { num: v.num, den: v.den } : { num: '', den: '' }
    if (t.saisie.type === 'pythagore') { b.v = v ? { hyp: v.hyp, cotes: v.cotes.slice() } : { hyp: '', cotes: ['', ''] }; b.case = 0 }
    if (t.saisie.type === 'rapport') { b.v = v ? { num: v.num, den: v.den } : { num: '', den: '' }; b.case = b.v.num ? 1 : 0 }
    S.brouillon = b
    return b
  }
  function bouton(action, texte, cls, aria) {
    return '<button type="button" class="' + (cls || '') + '" onclick="ExamenP2.' + action + '"' + (aria ? ' aria-label="' + esc(aria) + '"' : '') + '>' + texte + '</button>'
  }
  function arg(p, t) { return "'" + p.id + "'," + t.n }
  function panneau(p, t) {
    var a = arg(p, t), titre = '<div class="p2-panneau-titre">' + NUM[t.n - 1] + ' ' + txt(titreCourt(t)) + '</div><div class="p2-panneau-aide">' + txt(aide(p, t)) + '</div>'
    var v = S.vals[p.id][t.n]
    var h = '<div class="p2-panneau" id="p2-panneau">' + titre
    switch (t.saisie.type) {
      case 'choix': {
        var court = t.saisie.choix.every(function (c) { return c.texte.length <= 6 })
        h += '<div class="' + (court ? 'p2-choix-grille' : 'p2-choix-liste') + '"' + (court ? ' style="grid-template-columns:repeat(' + Math.min(5, t.saisie.choix.length) + ',minmax(0,1fr))"' : '') + '>'
        t.saisie.choix.forEach(function (c) {
          h += bouton('choisir(' + a + ",'" + c.id + "')", txt(c.texte), 'p2-choix' + (v === c.id ? ' p2-choix-pris' : ''))
        })
        h += '</div>'
        break
      }
      case 'nombre': {
        var b = brouillon(p, t)
        h += '<div class="p2-ligne-saisie">'
        if (t.saisie.signe) h += bouton('signe(' + a + ')', '±', 'p2-touche', 'Changer le signe')
        h += '<input id="p2-champ" class="p2-champ" inputmode="decimal" autocomplete="off" value="' + esc(String(b.v).replace(/-/g, '−')) + '" oninput="ExamenP2.taper(this.value)" onkeydown="if(event.key===\'Enter\'){ExamenP2.valider(' + a + ')}">'
        if (/fraction/i.test(t.titre)) h += bouton('ajouter(' + a + ",'/')", '/', 'p2-touche', 'Barre de fraction')
        h += bouton('valider(' + a + ')', 'OK', 'p2-ok') + '</div>'
        if (S.erreur) h += '<div class="p2-non-reconnu">' + txt(S.erreur) + '</div>'
        break
      }
      case 'fraction': {
        var f = brouillon(p, t)
        // Fraction comme sur papier (maquette V_Fraction) : deux petites cases,
        // la barre à leur largeur. Comme en Partie 1 (retours du 24/12/2026) :
        // pavé de chiffres, signe par le bouton ±, « − » affiché devant la barre.
        // Sur ordinateur, « 1/3 » tapé en haut se range encore tout seul.
        var neg = /^[-−]/.test(String(f.v.num))
        h += '<div class="p2-ligne-saisie p2-fraction-ligne">'
        if (t.saisie.signe) h += bouton('signe(' + a + ')', '±', 'p2-touche', 'Changer le signe')
        h += '<span class="p2-frac-signe-saisie" aria-hidden="true">' + (neg ? '−' : '') + '</span>'
        h += '<div class="p2-fraction-saisie"><input id="p2-champ-num" class="p2-champ p2-champ-frac" inputmode="numeric" autocomplete="off" aria-label="' + (neg ? 'Numérateur (fraction négative)' : 'Numérateur') + '" value="' + esc(String(f.v.num).replace(/^[-−]/, '')) + '" oninput="ExamenP2.taperFraction(\'num\',this.value)" onkeydown="if(event.key===\'Enter\'){event.preventDefault();ExamenP2.focusDen()}">' +
          '<div class="p2-barre"></div><input id="p2-champ-den" class="p2-champ p2-champ-frac" inputmode="numeric" autocomplete="off" aria-label="Dénominateur" value="' + esc(f.v.den) + '" oninput="ExamenP2.taperFraction(\'den\',this.value)" onkeydown="if(event.key===\'Enter\'){ExamenP2.valider(' + a + ')}"></div>'
        h += '<div class="p2-fraction-mots"><span>numérateur</span><span>dénominateur</span></div>'
        h += bouton('valider(' + a + ')', 'OK', 'p2-ok') + '</div>'
        if (S.erreur) h += '<div class="p2-non-reconnu">' + txt(S.erreur) + '</div>'
        break
      }
      case 'expression': {
        var e = String(v || '')
        h += '<div class="p2-expr">' + (e ? exprHtml(e) : '<span class="p2-gris">…</span>') + '</div>'
        if (e && !expressionLisible(e)) h += '<div class="p2-non-reconnu">Réponse non reconnue : vérifie ce que tu as tapé.</div>'
        // Rangées fixes (maquette R_Expression) : x ² ⌫ / 7 8 9 ( ) / 4 5 6 + − / 1 2 3 0 ,
        var r1 = ['x'].concat(t.saisie.exposant ? ['²'] : []).concat(['⌫'])
        while (r1.length < 5) r1.push(null)
        var touches = r1.concat(['7', '8', '9', '(', ')', '4', '5', '6', '+', '−', '1', '2', '3', '0', ','])
        h += '<div class="p2-clavier">'
        touches.forEach(function (k) {
          if (k === null) { h += '<span></span>'; return }
          var cls = 'p2-touche' + (k === 'x' ? ' p2-x' : '') + (k === '⌫' ? ' p2-efface' : '')
          h += bouton(k === '⌫' ? 'effacer(' + a + ')' : 'ajouter(' + a + ",'" + k + "')", k === '²' ? '□²' : k, cls, k === '⌫' ? 'Effacer le dernier signe' : (k === '²' ? 'Au carré' : null))
        })
        h += '</div>' + bouton('valider(' + a + ')', 'OK', 'p2-ok p2-ok-large')
        break
      }
      case 'pythagore': case 'rapport': {
        var c = brouillon(p, t), cases
        if (t.saisie.type === 'pythagore') {
          cases = [c.v.hyp, c.v.cotes[0], c.v.cotes[1]]
          var ex = '<span class="p2-exp">²</span>'
          h += '<div class="p2-construit">' + caseSeg(a, 0, cases[0], c.case) + ex + '<span class="p2-op">=</span>' + caseSeg(a, 1, cases[1], c.case) + ex + '<span class="p2-op">+</span>' + caseSeg(a, 2, cases[2], c.case) + ex + '</div>'
        } else {
          cases = [c.v.num, c.v.den]
          h += '<div class="p2-construit p2-construit-frac"><div class="p2-frac-col">' + caseSeg(a, 0, cases[0], c.case) + '<div class="p2-barre"></div>' + caseSeg(a, 1, cases[1], c.case) + '</div></div>'
        }
        h += '<div class="p2-choix-grille" style="grid-template-columns:repeat(4,minmax(0,1fr))">'
        t.saisie.etiquettes.forEach(function (s) { h += bouton('segment(' + a + ",'" + esc(s) + "')", esc(s), 'p2-choix') })
        h += '</div>' + bouton('valider(' + a + ')', 'OK', 'p2-ok p2-ok-large')
        break
      }
      case 'etiquettes': {
        // Maquette V_Propriete : la zone de construction, ⌫ et « Effacer »,
        // puis les étiquettes (par leur rang : un morceau peut contenir une
        // apostrophe, « d'un triangle », qui casserait une chaîne dans onclick).
        var le = Array.isArray(v) ? v : [], calc = t.saisie.mode === 'calcul'
        h += '<div class="p2-jetons-ligne"><div class="p2-jetons' + (calc ? '' : ' p2-jetons-mots') + '">' + (le.length ? le.map(function (j) { return '<span class="p2-jeton">' + txt(j) + '</span>' }).join('') : '<span class="p2-gris">…</span>') + '</div>' +
          bouton('effacer(' + a + ')', '⌫', 'p2-touche p2-efface', 'Retirer la dernière étiquette') + '</div>'
        if (le.length) h += '<div class="p2-vider-ligne">' + bouton('vider(' + a + ')', 'Effacer tout', 'p2-lien') + '</div>'
        if (calc && le.length && !calculLisible(le)) h += '<div class="p2-non-reconnu">Calcul non reconnu : vérifie l\'ordre des nombres et des signes.</div>'
        var restants = {}
        if (!calc) {
          t.saisie.etiquettes.forEach(function (x) { restants[x] = (restants[x] || 0) + 1 })
          le.forEach(function (x) { if (restants[x]) restants[x]-- })
        }
        h += calc ? '<div class="p2-choix-grille" style="grid-template-columns:repeat(5,minmax(0,1fr))">' : '<div class="p2-morceaux">'
        t.saisie.etiquettes.forEach(function (x, k) {
          var pris = !calc && !restants[x]
          if (!calc && !pris) restants[x]--
          h += '<button type="button" class="p2-choix' + (calc ? ' p2-mono' : ' p2-morceau') + (pris ? ' p2-morceau-pris' : '') + '"' + (pris ? ' disabled' : '') + ' onclick="ExamenP2.poserEtiquette(' + a + ',' + k + ')">' + txt(x) + '</button>'
        })
        h += '</div>' + bouton('valider(' + a + ')', 'OK', 'p2-ok p2-ok-large')
        break
      }
      case 'formule': case 'decomposition': {
        var l = Array.isArray(v) ? v : []
        h += '<div class="p2-jetons-ligne"><div class="p2-jetons">' + (l.length ? l.map(function (j) { return '<span class="p2-jeton">' + esc(j) + '</span>' }).join('') : '<span class="p2-gris">…</span>') + '</div>' +
          bouton('effacer(' + a + ')', '⌫', 'p2-touche p2-efface', 'Effacer la dernière étiquette') + '</div>'
        if (l.length && !etiquettesLisibles(t.saisie.type, l)) h += '<div class="p2-non-reconnu">Réponse non reconnue : vérifie l\'ordre des étiquettes.</div>'
        h += '<div class="p2-choix-grille" style="grid-template-columns:repeat(5,minmax(0,1fr))">'
        t.saisie.etiquettes.forEach(function (s) { h += bouton('ajouter(' + a + ",'" + esc(s) + "')", esc(s), 'p2-choix p2-mono') })
        h += '</div>' + bouton('valider(' + a + ')', 'OK', 'p2-ok p2-ok-large')
        break
      }
    }
    return h + '</div>'
  }
  function caseSeg(a, k, v, actif) {
    return '<button type="button" class="p2-case' + (k === actif ? ' p2-case-active' : '') + (v ? ' p2-case-pleine' : '') + '" onclick="ExamenP2.choisirCase(' + a + ',' + k + ')">' + (v ? esc(v) : '□') + '</button>'
  }
  function exprHtml(e) {
    return esc(texteExpression(e)).replace(/x/g, '<i class="p2-x">x</i>')
  }

  // ── Rendu de l'exercice ────────────────────────────────────────
  function etiquetteTrou(p, t) {
    var v = S.vals[p.id][t.n], ouvert = S.ouvert && S.ouvert.partie === p.id && S.ouvert.n === t.n
    var plein = rempli(t, v)
    var cls = 'p2-trou' + (ouvert ? ' p2-trou-ouvert' : (plein ? ' p2-trou-plein' : ' p2-trou-vide')) + (plein && !ouvert && !lisible(t, v) ? ' p2-trou-illisible' : '')
    var contenu = plein && !ouvert ? afficheHtml(t, v) : '<span class="p2-mot">' + esc(mot(t)) + '</span>'
    var aria = 'Trou ' + t.n + (plein ? ', réponse ' + txt(affiche(t, v)) : ', vide')
    // Phrase ou calcul en étiquettes, rempli : le trou suit le texte d'une ligne
    // à l'autre (un bouton resterait un bloc de plusieurs lignes, avec la « ( »
    // seule à gauche). Élément « span » pour pouvoir couler dans la ligne.
    if (plein && !ouvert && t.saisie.type === 'etiquettes') {
      return '<span role="button" tabindex="0" id="p2-trou-' + p.id + '-' + t.n + '" class="' + cls + ' p2-trou-flux" onclick="ExamenP2.ouvrir(' + arg(p, t) + ')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();this.click()}" aria-label="' + aria + '">' + NUM[t.n - 1] + ' ' + contenu + '</span>'
    }
    return '<button type="button" id="p2-trou-' + p.id + '-' + t.n + '" class="' + cls + '" onclick="ExamenP2.ouvrir(' + arg(p, t) + ')" aria-label="' + aria + '">' + NUM[t.n - 1] + ' ' + contenu + '</button>'
  }
  function htmlPartie(p) {
    var h = '<div class="card p2-partie" id="p2-partie-' + esc(p.id) + '">'
    h += htmlConsigne(p.consigne)
    if (p.blocs_html) h += '<div class="p2-blocs">' + angles(p.blocs_html) + '</div>'
    if (p.consigne2) h += htmlConsigne(p.consigne2)
    h += boutonEnonce(p)
    h += '<div class="p2-redaction">'
    var vus = {}
    p.lignes.forEach(function (ligne) {
      var panneauIci = null
      h += '<div class="p2-ligne">' + ligneHtml(ligne, vus, function (s) {
        if (s.rappel) { var tr = trou(p.id, s.rappel), vr = S.vals[p.id][s.rappel]; return '<span class="p2-rappel">' + (rempli(tr, vr) ? long(tr, afficheHtml(tr, vr)) : NUM[s.rappel - 1]) + '</span>' }
        var t = trou(p.id, s.trou)
        if (S.ouvert && S.ouvert.partie === p.id && S.ouvert.n === s.trou && opts.peutModifier && opts.peutModifier()) panneauIci = t
        return etiquetteTrou(p, t)
      }) + '</div>'
      if (panneauIci) h += panneau(p, panneauIci)
    })
    h += '</div>'
    var tous = p.trous.every(function (t) { return rempli(t, S.vals[p.id][t.n]) })
    if (tous) {
      h += '<div class="p2-relire"><div class="p2-relire-titre">Ta rédaction, à relire</div>'
      redaction(p).forEach(function (l) { h += '<p>' + l + '</p>' })
      h += '<p class="p2-petit">Pour changer une réponse, touche le trou au-dessus.</p></div>'
    } else h += '<p class="p2-petit p2-attente">Ta rédaction, à relire, s\'affichera ici quand tous les trous seront remplis.</p>'
    return h + '</div>'
  }
  // Consigne longue (G4 Q4a) : le contexte en texte normal, la question, en
  // gras, sur sa propre ligne (paragraphes séparés par une ligne vide en base).
  function htmlConsigne(c) {
    var ps = String(c || '').split(/\n\s*\n/).map(function (x) { return x.trim() }).filter(Boolean)
    return ps.map(function (x, i) { return '<p class="' + (i < ps.length - 1 ? 'p2-contexte' : 'p2-consigne') + '">' + txtm(x) + '</p>' }).join('')
  }
  function redaction(p, valsAutres) {
    var vals = valsAutres || S.vals[p.id]
    return p.lignes.map(function (ligne) {
      return ligneHtml(ligne, {}, function (s) {
        var n = s.trou || s.rappel, t = trou(p.id, n)
        return rempli(t, vals[n]) ? long(t, afficheHtml(t, vals[n])) : NUM[n - 1]
      })
    })
  }
  // ── « Revoir l'énoncé » (maquette du 24/12/2026) ──────────────
  // Sous chaque question à partir de la 2e, avant la rédaction, si l'énoncé de
  // l'exercice porte des données : une figure, un tableau, une image ou un nombre.
  // G8 et S4 n'ont qu'une phrase d'introduction (tout est dans les questions). Le bouton
  // ouvre une feuille par-dessus la question : la place de l'élève, le trou
  // ouvert et le chrono ne bougent pas.
  var ICONE_ENONCE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h12l4 4v12H4z"/><path d="M8 10h8M8 14h8M8 18h5"/></svg>'
  function avecEnonce() {
    var h = String(S.exo.enonce_html || '')
    return /<(svg|table|img)\b/i.test(h) || /\d/.test(h.replace(/<[^>]*>/g, ''))
  }
  function boutonEnonce(p) {
    if (S.exo.parties.indexOf(p) < 1 || !avecEnonce()) return ''
    return '<button type="button" class="p2-revoir" id="p2-revoir-' + esc(p.id) + '" onclick="ExamenP2.ouvrirEnonce(this.id)">' + ICONE_ENONCE + 'Revoir l\'énoncé</button>'
  }
  function feuilleOuverte() { return typeof document !== 'undefined' && !!document.getElementById('p2-feuille') }
  function ouvrirEnonce(depuis) {
    if (typeof document === 'undefined' || feuilleOuverte() || !avecEnonce()) return
    S.retourEnonce = depuis || null
    var f = document.createElement('div')
    f.id = 'p2-feuille'
    f.className = 'p2-feuille-fond'
    f.innerHTML = '<div class="p2-feuille" role="dialog" aria-modal="true" aria-labelledby="p2-feuille-titre">' +
      '<div class="p2-feuille-poignee" aria-hidden="true"></div>' +
      '<div class="p2-feuille-tete"><span class="p2-feuille-titre" id="p2-feuille-titre">Énoncé de l\'exercice</span>' +
      '<button type="button" class="p2-feuille-fermer" onclick="ExamenP2.fermerEnonce()">Revenir à la question</button></div>' +
      '<div class="p2-feuille-corps p2-enonce-html">' + angles(S.exo.enonce_html) + '</div></div>'
    // Toucher la zone grisée ferme aussi la feuille.
    f.addEventListener('click', function (ev) { if (ev.target === f) fermerEnonce() })
    document.body.appendChild(f)
    document.body.classList.add('p2-sans-defil')
    var b = f.querySelector('.p2-feuille-fermer')
    if (b) b.focus({ preventScroll: true })
  }
  function fermerEnonce() {
    if (!feuilleOuverte()) return
    var f = document.getElementById('p2-feuille')
    f.parentNode.removeChild(f)
    document.body.classList.remove('p2-sans-defil')
    var b = S.retourEnonce && document.getElementById(S.retourEnonce)
    if (b) b.focus({ preventScroll: true })
    S.retourEnonce = null
  }

  function htmlExercice() {
    var h = '<div class="card p2-enonce"><div class="p2-entete"><span class="p2-titre">Exercice</span><span class="p2-petit">' + S.exo.parties.length + ' question' + (S.exo.parties.length > 1 ? 's' : '') + '</span></div>'
    h += '<div class="p2-enonce-html">' + angles(S.exo.enonce_html) + '</div>'
    h += '<div class="p2-crayon-court">' + CRAYON + '<span>Crayon, brouillon et calculatrice : fais tes calculs à côté.</span></div></div>'
    S.exo.parties.forEach(function (p) { h += htmlPartie(p) })
    return h
  }

  // ── Actions ────────────────────────────────────────────────────
  function rafraichir(focus) {
    if (opts.rendu) opts.rendu()
    if (focus) {
      var c = typeof document !== 'undefined' && (document.getElementById(S.focusDen ? 'p2-champ-den' : 'p2-champ') || document.getElementById('p2-champ-num'))
      S.focusDen = false
      if (c) { c.focus(); try { c.setSelectionRange(c.value.length, c.value.length) } catch (e) {} }
    }
  }
  function change() { if (opts.onChange) opts.onChange() }
  function peut() { return !opts.peutModifier || opts.peutModifier() }
  function poser(pid, n, v) { S.vals[pid][n] = v; change() }
  function suivant(pid, n) {
    S.brouillon = null
    S.erreur = null
    S.ouvert = premierVide({ partie: pid, n: n })
    rafraichir(true)
  }
  var API = {
    ouvrir: function (pid, n) { if (!peut()) return; S.brouillon = null; S.erreur = null; S.ouvert = { partie: pid, n: n }; rafraichir(true) },
    choisir: function (pid, n, id) { if (!peut()) return; poser(pid, n, id); suivant(pid, n) },
    taper: function (v) { if (S.brouillon) S.brouillon.v = v },
    taperFraction: function (k, v) {
      if (!S.brouillon) return
      var m = k === 'num' && /^([^/]*)\/(.*)$/.exec(v)
      if (m) {
        // « 1/3 » tapé en haut : 1 en haut, 3 en bas, le curseur passe en bas.
        S.brouillon.v.num = m[1].trim()
        if (m[2].trim()) S.brouillon.v.den = m[2].trim()
        S.erreur = null; S.focusDen = true; rafraichir(true); return
      }
      if (k === 'num') {
        // Le signe vit hors de la case (devant la barre) : un « − » tapé au
        // clavier le met, le reste garde le signe déjà choisi par ±.
        var neg = /^[-−]/.test(String(S.brouillon.v.num)), tape = /^\s*[-−]/.test(v)
        var corps = String(v).replace(/^\s*[-−]\s*/, '')
        S.brouillon.v.num = (neg || tape ? '−' : '') + corps
        if (tape) rafraichir(true)
        return
      }
      S.brouillon.v[k] = v
    },
    focusDen: function () { S.focusDen = true; rafraichir(true) },
    signe: function (pid, n) {
      var t = trou(pid, n), b = brouillon(partie(pid), t)
      if (t.saisie.type === 'fraction') b.v.num = /^[-−]/.test(b.v.num) ? b.v.num.replace(/^[-−]/, '') : '−' + b.v.num
      else b.v = /^[-−]/.test(b.v) ? b.v.replace(/^[-−]/, '') : '−' + b.v
      rafraichir(true)
    },
    ajouter: function (pid, n, k) {
      if (!peut()) return
      var t = trou(pid, n)
      if (t.saisie.type === 'nombre') { var b = brouillon(partie(pid), t); b.v = (b.v || '') + k; rafraichir(true); return }
      if (t.saisie.type === 'expression') { poser(pid, n, String(S.vals[pid][n] || '') + k); rafraichir(); return }
      var l = Array.isArray(S.vals[pid][n]) ? S.vals[pid][n].slice() : []
      l.push(k); poser(pid, n, l); rafraichir()
    },
    effacer: function (pid, n) {
      if (!peut()) return
      var t = trou(pid, n), v = S.vals[pid][n]
      if (t.saisie.type === 'expression') { var s = String(v || ''); poser(pid, n, s.slice(0, -1) || undefined) }
      else { var l = Array.isArray(v) ? v.slice(0, -1) : []; poser(pid, n, l.length ? l : undefined) }
      rafraichir()
    },
    // Étiquette posée par son rang dans la liste du sujet ; en mode « suite »,
    // un morceau ne sert pas plus de fois qu'il n'apparaît dans la liste.
    poserEtiquette: function (pid, n, k) {
      if (!peut()) return
      var t = trou(pid, n), x = t && t.saisie.etiquettes[k]
      if (x === undefined) return
      var l = Array.isArray(S.vals[pid][n]) ? S.vals[pid][n].slice() : []
      if (t.saisie.mode !== 'calcul') {
        var dispo = t.saisie.etiquettes.filter(function (y) { return y === x }).length
        if (l.filter(function (y) { return y === x }).length >= dispo) return
      }
      l.push(x); poser(pid, n, l); rafraichir()
    },
    vider: function (pid, n) { if (!peut()) return; poser(pid, n, undefined); rafraichir() },
    choisirCase: function (pid, n, k) { var b = brouillon(partie(pid), trou(pid, n)); b.case = k; rafraichir() },
    segment: function (pid, n, s) {
      if (!peut()) return
      var t = trou(pid, n), b = brouillon(partie(pid), t)
      if (t.saisie.type === 'pythagore') { if (b.case === 0) b.v.hyp = s; else b.v.cotes[b.case - 1] = s; b.case = Math.min(2, b.case + 1) }
      else { if (b.case === 0) b.v.num = s; else b.v.den = s; b.case = 1 }
      var complet = t.saisie.type === 'pythagore' ? (b.v.hyp && b.v.cotes[0] && b.v.cotes[1]) : (b.v.num && b.v.den)
      if (complet) { poser(pid, n, JSON.parse(JSON.stringify(b.v))) }
      rafraichir()
    },
    valider: function (pid, n) {
      if (!peut()) return
      var t = trou(pid, n), b = S.brouillon
      if (t.saisie.type === 'nombre' && b) {
        var v = String(b.v || '').trim().replace(/−/g, '-')
        if (!v) return
        // Réponse illisible : OK refuse et explique, l'élève reste sur le trou.
        if (!nombreLisible(v)) { S.erreur = messageNombre(partie(pid), t, b.v); rafraichir(true); return }
        poser(pid, n, v)
      } else if (t.saisie.type === 'fraction' && b) {
        var num = String(b.v.num).trim(), den = String(b.v.den).trim()
        if (!num && !den) return
        if (!den) { S.erreur = 'Écris aussi le dénominateur.'; S.focusDen = true; rafraichir(true); return }
        if (!num) { S.erreur = 'Écris aussi le numérateur.'; rafraichir(true); return }
        var fv = { num: num.replace(/−/g, '-'), den: den }
        if (!lisible(t, fv)) { S.erreur = 'Écris des nombres entiers, sans virgule : numérateur en haut, dénominateur (pas 0) en bas.'; rafraichir(true); return }
        poser(pid, n, fv)
      } else if (!rempli(t, S.vals[pid][n])) return
      suivant(pid, n)
    },
    // Clavier physique (ordinateur) pour une expression ouverte.
    touche: function (ev) {
      // Feuille de l'énoncé ouverte : le clavier ne tape rien dans le trou caché derrière.
      if (!S || !S.ouvert || !peut() || feuilleOuverte()) return false
      var t = trou(S.ouvert.partie, S.ouvert.n)
      if (!t || t.saisie.type !== 'expression') return false
      var k = ev.key, pid = S.ouvert.partie, n = S.ouvert.n
      if (k === 'Enter') { API.valider(pid, n); return true }
      if (k === 'Backspace') { API.effacer(pid, n); return true }
      if (k === '^') { S.chapeau = true; return true }
      if (k === '²' || (S.chapeau && k === '2')) { S.chapeau = false; if (t.saisie.exposant) API.ajouter(pid, n, '²'); return true }
      S.chapeau = false
      var c = k === 'X' ? 'x' : (k === '-' ? '−' : (k === '.' ? ',' : k))
      if (/^[x0-9+−(),]$/.test(c)) { API.ajouter(pid, n, c); return true }
      return false
    }
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && feuilleOuverte()) { fermerEnonce(); ev.preventDefault(); return }
      var cible = ev.target && ev.target.tagName
      if (cible === 'INPUT' || cible === 'TEXTAREA' || cible === 'SELECT' || ev.ctrlKey || ev.metaKey || ev.altKey) return
      if (API.touche(ev)) ev.preventDefault()
    })
  }

  function liste() {
    var out = []
    S.exo.parties.forEach(function (p) {
      p.trous.forEach(function (t) {
        var v = S.vals[p.id][t.n]
        if (v !== undefined && v !== null && !(Array.isArray(v) && !v.length)) out.push({ partie: p.id, n: t.n, valeur: v })
      })
    })
    return out
  }
  function incomplets() {
    var out = []
    S.exo.parties.forEach(function (p) { p.trous.forEach(function (t) { if (!rempli(t, S.vals[p.id][t.n])) out.push({ partie: p.id, n: t.n }) }) })
    return out
  }
  function nonReconnus() {
    var out = []
    S.exo.parties.forEach(function (p) { p.trous.forEach(function (t) { var v = S.vals[p.id][t.n]; if (rempli(t, v) && !lisible(t, v)) out.push({ partie: p.id, n: t.n }) }) })
    return out
  }

  // ── Résultat et correction ─────────────────────────────────────
  // Aucun verdict sur un exercice seul (option C, décision de CM du 28/12/2026) :
  // ni « réussi », ni « insuffisant », ni objectif. Sur 4 à 8 questions, le
  // résultat dépend trop du hasard et le seuil de 70 % n'est pas calibré pour
  // le raisonnement. On affiche des faits : points, questions justes, à moitié,
  // à revoir. (Le serveur calcule toujours `reussi`, qui n'est plus affiché.)
  function faits(parties) {
    var j = 0, m = 0, k = 0
    parties.forEach(function (p) { if (p.points === 1) j++; else if (p.points > 0) m++; else k++ })
    var t = []
    if (j) t.push('<b class="p2-fait-ok">' + j + (j > 1 ? ' questions justes' : ' question juste') + '</b>')
    if (m) t.push('<b class="p2-fait-mi">' + m + ' à moitié</b>')
    if (k) t.push('<b class="p2-fait-ko">' + k + ' à revoir</b>')
    return t.length ? '<div class="p2-faits">' + t.join(' · ') + '</div>' : ''
  }
  function duree(s, conseille) {
    var m = Math.round((s || 0) / 60)
    var t = s < 60 ? 'moins d\'une minute' : m + ' min'
    return t + (s > conseille ? ' (' + Math.round(conseille / 60) + ' min conseillées)' : '')
  }
  function detail(p) {
    if (p.points === 1) return 'tout est juste'
    if (p.bareme === 'mixte') return 'raisonnement ' + (p.raisonnement ? '✓' : '✕') + ' · résultat ' + (p.resultat ? '✓' : '✕')
    return p.bareme === 'demonstration' ? 'raisonnement ✕' : 'résultat ✕'
  }
  function classe(p) { return p.points === 1 ? 'ok' : (p.points > 0 ? 'mi' : 'ko') }
  function htmlResultat(r) {
    var c = r.correction || { points: 0, max: S.exo.parties.length, parties: [] }
    var h = ''
    if (r.horsDelai) h += '<div class="p2-info">Le temps maximal d\'une heure était passé : seules tes réponses déjà enregistrées ont été corrigées.</div>'
    var tete = 'Exercice' + (S.exo.code ? ' ' + esc(S.exo.code) + (S.exo.theme ? ' · ' + esc(S.exo.theme) : '') : '')
    h += '<div class="card p2-score"><div class="p2-petit">' + tete + '</div><div class="p2-score-grand">' + virgule(c.points) + ' / ' + c.max + '</div><div class="p2-score-sous">points</div>' +
      faits(c.parties) + '<div class="p2-petit">Durée : ' + duree(r.tempsSecondes, r.dureeConseillee || 2100) + '</div></div>'
    h += '<div class="card"><div class="p2-titre-bloc">Question par question</div><div class="p2-petit" style="margin-bottom:10px">Touche une question pour voir sa correction.</div><div class="p2-lignes-resultat">'
    c.parties.forEach(function (p) {
      h += '<button type="button" class="p2-ligne-resultat p2-r-' + classe(p) + '" onclick="ExamenP2.voirCorrection(\'' + p.id + '\')"><span class="p2-col"><strong>Q' + esc(p.id) + ' · ' + esc(p.notion) + '</strong><span>' + detail(p) + '</span></span><span class="p2-pts">' + points(p.points) + ' pt ›</span></button>'
    })
    h += '</div></div>'
    var revoir = c.parties.filter(function (p) { return p.points < 1 })
    if (revoir.length) {
      h += '<div class="card"><div class="p2-titre-bloc">À revoir</div>'
      revoir.forEach(function (p) { h += '<button type="button" class="p2-revoir" onclick="ExamenP2.voirCorrection(\'' + p.id + '\')">Q' + esc(p.id) + ' · ' + esc(p.notion) + ' ›</button>' })
      h += '</div>'
    }
    h += '<div class="p2-boutons">' + bouton('voirCorrection()', 'Voir la correction', 'btn btn-primary btn-full p2-gros') + '<button type="button" class="btn btn-full p2-gros" onclick="unAutreExercice()">Un autre exercice</button></div>'
    S.correction = c
    return h
  }
  function badge(p) {
    var t = p.points === 1 ? '1 point' : (p.points > 0 ? '½ point' : '0 point')
    return '<span class="p2-badge p2-badge-' + classe(p) + '">' + t + '</span>'
  }
  function puce(ok, texte) { return '<span class="p2-puce ' + (ok ? 'p2-puce-ok' : 'p2-puce-ko') + '">' + (ok ? '✓ ' : '✕ ') + texte + '</span>' }
  function htmlCorrection() {
    var c = S.correction, h = '<div style="margin-bottom:1rem">' + bouton('retourResultat()', '← Retour au résultat', 'btn') + '</div>'
    c.parties.forEach(function (pc) {
      var p = partie(pc.id), vals = S.vals[p.id]
      h += '<div class="card p2-cor" id="p2-cor-' + esc(p.id) + '"><div class="p2-entete"><span class="p2-titre-petit">Question ' + esc(p.id) + '</span>' + badge(pc) + '</div>'
      h += '<div class="p2-notion">' + esc(pc.notion) + '</div><div class="p2-puces">'
      if (pc.raisonnement !== null) h += puce(pc.raisonnement, 'Raisonnement')
      if (pc.resultat !== null) h += puce(pc.resultat, 'Résultat')
      h += '</div><p class="p2-consigne">' + txt(p.consigne2 || p.consigne) + '</p>'
      // Ta rédaction : chaque trou en vert ou en rouge.
      var etat = {}
      pc.trous.forEach(function (t) { etat[t.n] = t })
      h += '<div class="p2-titre-petit" style="margin-bottom:6px">Ta rédaction</div><div class="p2-redaction p2-redaction-cor">'
      p.lignes.forEach(function (ligne) {
        // Ponctuation collée au trou, comme pendant l'exercice : jamais un « . »
        // seul en début de ligne après une propriété longue (G6 Q3, 24/12/2026).
        h += '<div class="p2-ligne">' + ligneHtml(ligne, {}, function (s) {
          var n = s.trou || s.rappel, t = trou(p.id, n), e = etat[n] || {}
          if (s.rappel) return '<span class="p2-rappel">' + (rempli(t, vals[n]) ? long(t, afficheHtml(t, vals[n])) : NUM[n - 1]) + '</span>'
          var contenu = rempli(t, vals[n]) ? afficheHtml(t, vals[n]) : NUM[n - 1] + ' vide'
          var flux = t.saisie.type === 'etiquettes' && rempli(t, vals[n]) ? ' p2-cor-flux' : ''
          return '<span class="p2-cor-trou ' + (e.etat === 'juste' ? 'p2-cor-juste' : 'p2-cor-faux') + flux + '">' + contenu + '</span>'
        }) + '</div>'
      })
      h += '</div>'
      var justes = pc.trous.filter(function (t) { return t.etat === 'juste' }), autres = pc.trous.filter(function (t) { return t.etat !== 'juste' })
      var marques = function (l) { return l.map(function (t) { return NUM[t.n - 1] }).join(', ') }
      if (autres.length && justes.length) h += '<p class="p2-petit">' + marques(justes) + (justes.length > 1 ? ' sont bons, ' : ' est bon, ') + marques(autres) + (autres.length > 1 ? ' ne le sont pas.' : ' ne l\'est pas.') + '</p>'
      else if (autres.length) h += '<p class="p2-petit">Aucun trou n\'est bon.</p>'
      var vides = autres.filter(function (t) { return t.etat === 'vide' })
      if (vides.length) h += '<p class="p2-petit">' + (vides.length > 1 ? 'Les trous ' + marques(vides) + ' étaient vides.' : 'Le trou ' + marques(vides) + ' était vide.') + '</p>'
      if (pc.bareme === 'mixte' && pc.raisonnement === false && pc.trous.some(function (t) { return t.role === 'conclusion' })) h += '<p class="p2-petit">La conclusion ne rapporte rien quand le raisonnement est faux.</p>'
      autres.forEach(function (t) {
        h += '<div class="p2-bonne">'
        if (t.etat === 'non_reconnu') h += '<span class="p2-motif">' + NUM[t.n - 1] + ' Réponse non reconnue</span>'
        else if (t.motif && MOTIFS[t.motif]) h += '<span class="p2-motif">' + NUM[t.n - 1] + ' ' + MOTIFS[t.motif] + '</span>'
        if (t.reponse !== null && t.reponse !== undefined) h += '<span class="p2-bonne-titre">La bonne réponse pour ' + NUM[t.n - 1] + '</span><span class="p2-bonne-valeur">' + txtm(t.reponse) + '</span>'
        h += '</div>'
      })
      if (pc.attendue) {
        h += '<div class="p2-titre-petit" style="margin:12px 0 6px">La rédaction attendue</div><div class="p2-attendue">'
        String(pc.attendue).split('\n').filter(Boolean).forEach(function (l) { h += '<p>' + txtm(l) + '</p>' })
        h += '</div>'
      }
      if (pc.explication) h += '<div class="explication">' + enMaths(expl(pc.explication)) + '</div>'
      h += '</div>'
    })
    h += '<div class="p2-boutons">' + bouton('retourResultat()', '← Retour au résultat', 'btn btn-full p2-gros') + '</div>'
    return h
  }

  API.init = init
  API.htmlExercice = htmlExercice
  API.ouvrirEnonce = ouvrirEnonce
  API.fermerEnonce = fermerEnonce
  API.liste = liste
  API.incomplets = incomplets
  API.nonReconnus = nonReconnus
  API.htmlResultat = htmlResultat
  API.htmlCorrection = htmlCorrection
  API.points = points
  API.etat = function () { return S }
  API.fermer = function () { S.ouvert = null; S.brouillon = null }
  // Ces deux actions sont menées par la page (partie2.html).
  API.voirCorrection = function (pid) { if (opts.voirCorrection) opts.voirCorrection(pid) }
  API.retourResultat = function () { if (opts.retourResultat) opts.retourResultat() }
  API._lecture = { enMaths: enMaths, ligneHtml: ligneHtml, nombreLisible: nombreLisible, expressionLisible: expressionLisible, etiquettesLisibles: etiquettesLisibles, calculLisible: calculLisible, segments: segments, angles: angles, mot: mot, titreCourt: titreCourt, uniteApres: uniteApres, messageNombre: messageNombre }

  if (typeof window !== 'undefined') window.ExamenP2 = API
  if (typeof module !== 'undefined' && module.exports) module.exports = API
})()
