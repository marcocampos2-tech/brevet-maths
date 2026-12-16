// js/examen-partie1.js — Examen blanc type Brevet, Partie 1 (automatismes) :
// saisie des réponses, aperçu « Ta réponse », écrans d'intro, de résultat et de
// correction. Maquette validée par CM le 15/12/2026 (style du site, vocabulaire
// du quiz : « Bravo ! », « Pas tout à fait », « bonnes réponses » ; aucune note
// sur 6).
//
// Un SEUL nom global : window.ExamenP1 (dans un navigateur). Sous Node, le même
// fichier s'importe par require() (test : lib/examen-partie1-page.manual-test.js).
// Styles : css/examen-partie1.css. À charger APRÈS js/exposants.js et
// js/explication.js (utilisés s'ils sont présents), et APRÈS js/examen-repere.js
// (obligatoire : notions, blocs et repère « réussi »).
//
// Ce module ne corrige rien : la correction est faite par le serveur
// (lib/examen-partie1.js). La normalisation ci-dessous ne sert qu'à l'aperçu
// « Ta réponse » et à colorer les deux solutions d'une équation dans la
// correction ; elle suit les mêmes règles (virgule ou point, espaces ignorées).
//
// Règles d'ergonomie validées (maquette du 14/12/2026) :
//   • bouton ± toujours À GAUCHE de la case, seulement si donnees.signe ;
//   • le signe s'affiche DANS la case (« −5 »), sauf pour une fraction, où le
//     « − » est placé devant la barre ;
//   • notation scientifique et puissance de 10 : petite case d'exposant en
//     hauteur, bouton « ± exposant » en dessous ;
//   • aperçu « Ta réponse : … » sous chaque question, tel que la machine le lit.
(function () {
  'use strict'

  // Notions et blocs : source unique js/examen-repere.js (à charger AVANT ce
  // fichier dans examen.html), avec le repère « réussi » (au moins 7 sur 9).
  var R = typeof window !== 'undefined' && window.ExamenRepere ? window.ExamenRepere
    : (typeof require === 'function' ? require('./examen-repere.js') : null)
  var FAMILLES = {}
  Object.keys(R.FAMILLES).forEach(function (code) { FAMILLES[code] = R.FAMILLES[code].nom })
  var BLOCS = R.BLOCS
  var MAUVAIS = 'réponse non reconnue, vérifie ce que tu as tapé'
  var SLOTS = '①②③'

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  }
  function exp(s) { return typeof window !== 'undefined' && window.Exposants ? window.Exposants.formater(s) : s }
  // Typographie française : espace insécable avant ? ! : ; (un « ? » seul en
  // début de ligne sur téléphone, constaté sur la question des pommes).
  function insec(s) { return String(s || '').replace(/ ([?!:;])/g, '\u00a0$1') }
  function expl(t) {
    if (typeof window !== 'undefined' && window.Explication) return window.Explication.html(t)
    return String(t || '').split('\n').filter(Boolean).map(function (l) { return '<div>' + l + '</div>' }).join('')
  }

  // ── Nombres ──────────────────────────────────────────────────────
  // Saisie d'élève (sans signe) → écriture française (« 2 500 », « 17,5 »),
  // '' si vide, null si ce n'est pas un nombre.
  function nombreFr(s) {
    s = String(s === null || s === undefined ? '' : s).replace(/[\s  ]/g, '').replace('.', ',')
    if (!s) return ''
    if (!/^\d+(,\d+)?$/.test(s)) return null
    var p = s.split(',')
    return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (p.length > 1 ? ',' + p[1] : '')
  }
  // Valeur de la base (« -17.5 ») → écriture française signée (« −17,5 »).
  function valeurFr(v) {
    v = String(v)
    var neg = /^[-−]/.test(v)
    var f = nombreFr(v.replace(/^[-−]/, ''))
    return (neg ? '−' : '') + (f === null ? v : f)
  }
  // Comparaison pour colorer les solutions d'une équation (affichage seulement).
  function canon(v) {
    var s = String(v === null || v === undefined ? '' : v).replace(/[\s  ]/g, '').replace(/−/g, '-').replace(',', '.')
    if (!/^-?\d+(\.\d+)?$/.test(s)) return null
    var neg = s[0] === '-'
    if (neg) s = s.slice(1)
    var p = s.split('.'), e = p[0].replace(/^0+(?=\d)/, ''), d = (p[1] || '').replace(/0+$/, '')
    var c = d ? e + '.' + d : e
    if (/^0(\.0*)?$/.test(c)) return '0'
    return (neg ? '-' : '') + c
  }
  function sansSigne(v) { return String(v || '').replace(/^[-−]+/, '') }
  function aSigne(v) { return /^[-−]/.test(String(v || '')) }
  function suffixe(suf) { return suf ? (/^[°π]/.test(suf) ? '' : ' ') + suf : '' }

  // ── État d'une question ──────────────────────────────────────────
  function etatVide(q) {
    switch (q.format) {
      case 'fraction': return { num: '', den: '', neg: false }
      case 'sci': return { m: '', e: '', neg: false }
      case 'p10': return { e: '', neg: false }
      case 'ordre': return { o: [] }
      case 'encadre': return { bas: '', haut: '' }
      case 'deux': case 'coord': return { a: '', b: '', na: false, nb: false }
      case 'trous': return { t: [] }
      case 'choix': return { c: null }
      default: return { v: '', neg: false }
    }
  }
  function estRepondue(q, e) {
    switch (q.format) {
      case 'fraction': return !!(e.num || e.den)
      case 'sci': return !!(e.m || e.e)
      case 'p10': return !!e.e
      case 'ordre': return e.o.length > 0
      case 'encadre': return !!(e.bas || e.haut)
      case 'deux': case 'coord': return !!(e.a || e.b)
      case 'trous': return e.t.some(function (x) { return x !== undefined && x !== null })
      case 'choix': return e.c !== null && e.c !== undefined
      default: return !!e.v
    }
  }
  // État → réponse envoyée au serveur (null si la question n'a pas de réponse).
  function versReponse(q, e) {
    if (!estRepondue(q, e)) return null
    var s = function (neg, v) { return v ? (neg ? '-' : '') + v : '' }
    switch (q.format) {
      case 'fraction': return { num: s(e.neg, e.num), den: e.den }
      case 'sci': return { mantisse: e.m, exposant: s(e.neg, e.e) }
      case 'p10': return { exposant: s(e.neg, e.e) }
      case 'ordre': return { ordre: e.o.slice() }
      case 'encadre': return { bas: e.bas, haut: e.haut }
      case 'deux': return { valeurs: [s(e.na, e.a), s(e.nb, e.b)] }
      case 'coord': return { x: s(e.na, e.a), y: s(e.nb, e.b) }
      case 'trous': return { indices: (q.donnees.choix || []).map(function (_, k) { return e.t[k] === undefined ? null : e.t[k] }) }
      case 'choix': return { valeur: e.c }
      default: return { valeur: s(e.neg, e.v) }
    }
  }
  // Réponse stockée (reprise) → état.
  function depuisReponse(q, r) {
    var e = etatVide(q)
    if (!r || typeof r !== 'object') return e
    var str = function (v) { return v === null || v === undefined ? '' : String(v) }
    switch (q.format) {
      case 'fraction': e.neg = aSigne(r.num); e.num = sansSigne(str(r.num)); e.den = sansSigne(str(r.den)); break
      case 'sci': e.m = str(r.mantisse); e.neg = aSigne(r.exposant); e.e = sansSigne(str(r.exposant)); break
      case 'p10': e.neg = aSigne(r.exposant); e.e = sansSigne(str(r.exposant)); break
      case 'ordre': e.o = Array.isArray(r.ordre) ? r.ordre.filter(function (x) { return Number.isInteger(x) }) : []; break
      case 'encadre': e.bas = str(r.bas); e.haut = str(r.haut); break
      case 'deux': {
        var v = Array.isArray(r.valeurs) ? r.valeurs : []
        e.na = aSigne(v[0]); e.a = sansSigne(str(v[0])); e.nb = aSigne(v[1]); e.b = sansSigne(str(v[1])); break
      }
      case 'coord': e.na = aSigne(r.x); e.a = sansSigne(str(r.x)); e.nb = aSigne(r.y); e.b = sansSigne(str(r.y)); break
      case 'trous': e.t = Array.isArray(r.indices) ? r.indices.slice() : []; break
      case 'choix': e.c = typeof r.valeur === 'string' ? r.valeur : null; break
      default: e.neg = aSigne(r.valeur); e.v = sansSigne(str(r.valeur))
    }
    return e
  }

  // ── Aperçu « Ta réponse » (HTML) ─────────────────────────────────
  function signeTxt(neg) { return neg ? '−' : '' }
  function puissanceHtml(neg, e) {
    var x = e ? signeTxt(neg) + esc(e) : signeTxt(neg) + '…'
    return '10<sup class="p1-sup">' + x + '</sup>'
  }
  function fractionHtml(neg, num, den, cls) {
    return (neg ? '<span class="p1-frac-signe">−</span>' : '') +
      '<span class="p1-frac ' + (cls || '') + '"><span>' + num + '</span><span class="p1-frac-barre"></span><span>' + den + '</span></span>'
  }
  function apercu(q, e) {
    if (!estRepondue(q, e) && !(e.neg || e.na || e.nb)) return ''
    var d = q.donnees || {}
    switch (q.format) {
      case 'fraction': {
        var n = nombreFr(e.num), dd = nombreFr(e.den)
        if (n === null || dd === null || /,/.test((n || '') + (dd || ''))) return MAUVAIS
        return fractionHtml(e.neg, esc(n || '…'), esc(dd || '…'))
      }
      case 'sci': {
        var m = nombreFr(e.m)
        if (m === null || !/^\d*$/.test(e.e)) return MAUVAIS
        return esc(m || '…') + ' × ' + puissanceHtml(e.neg, e.e)
      }
      case 'p10':
        if (!/^\d*$/.test(e.e)) return MAUVAIS
        return puissanceHtml(e.neg, e.e)
      case 'ordre':
        return (d.valeurs || []).map(function (_, k) { return e.o[k] !== undefined ? esc(d.valeurs[e.o[k]]) : '…' }).join(' &lt; ')
      case 'encadre':
        if (/[^0-9]/.test(String(e.bas) + String(e.haut))) return MAUVAIS
        return esc(e.bas || '…') + ' &lt; ' + esc(d.milieu || '') + ' &lt; ' + esc(e.haut || '…')
      case 'deux': case 'coord': {
        var a = nombreFr(e.a), b = nombreFr(e.b)
        if (a === null || b === null) return MAUVAIS
        var A = signeTxt(e.na) + esc(a || '…'), B = signeTxt(e.nb) + esc(b || '…')
        return q.format === 'coord' ? esc(d.nom_point || '') + '(' + A + ' ; ' + B + ')' : '𝑥 = ' + A + '&nbsp;&nbsp;ou&nbsp;&nbsp;𝑥 = ' + B
      }
      case 'trous': {
        var expr = String(d.expression || '')
        var droite = expr.indexOf('=') >= 0 ? expr.split('=').slice(1).join('=') : expr
        return esc(droite.replace(/[①②③]/g, function (z) {
          var k = SLOTS.indexOf(z)
          return e.t[k] !== undefined && e.t[k] !== null ? d.choix[k][e.t[k]] : '…'
        }).replace(/\s+/g, ' ').trim())
      }
      case 'choix': return esc(e.c || '')
      default: {
        var v = nombreFr(e.v)
        if (v === null) return MAUVAIS
        return (d.pre ? esc(d.pre) + ' ' : '') + signeTxt(e.neg) + esc(v || '…') + esc(suffixe(d.suf))
      }
    }
  }
  function apercuBloc(q, e, i) {
    var a = apercu(q, e)
    var cls = a === MAUVAIS ? ' p1-apercu-mauvais' : ''
    return '<div class="p1-apercu' + cls + '" id="p1-apercu-' + i + '"' + (a ? '' : ' hidden') + '>Ta réponse : <strong>' + a + '</strong></div>'
  }

  // ── Zone de saisie ───────────────────────────────────────────────
  // Les évènements appellent ExamenP1.saisir / basculer / toucher, qui mettent
  // l'état à jour puis préviennent la page (onChange).
  function boutonPm(i, champ, on, actif, libelle) {
    return '<button type="button" class="p1-pm' + (on ? ' p1-on' : '') + '"' + (actif ? '' : ' disabled') +
      ' aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + esc(libelle || 'Changer le signe') + '"' +
      ' onclick="ExamenP1.basculer(' + i + ',\'' + champ + '\')">±</button>'
  }
  function champ(i, nom, valeur, mode, cls, libelle, actif) {
    return '<input class="p1-case ' + (cls || '') + '" inputmode="' + mode + '" autocomplete="off" aria-label="' + esc(libelle) + '"' +
      ' value="' + esc(valeur) + '"' + (actif ? '' : ' disabled') +
      ' oninput="ExamenP1.saisir(' + i + ',\'' + nom + '\',this)">'
  }
  function puce(libelle, on, appel, actif) {
    return '<button type="button" class="p1-puce' + (on ? ' p1-on' : '') + '"' + (actif ? '' : ' disabled') +
      ' aria-pressed="' + (on ? 'true' : 'false') + '" onclick="' + appel + '">' + esc(libelle) + '</button>'
  }
  function zoneSaisie(q, e, i, actif) {
    var d = q.donnees || {}, h = ''
    switch (q.format) {
      case 'fraction':
        h = '<div class="p1-ligne">' + (d.signe ? boutonPm(i, 'neg', e.neg, actif) : '') +
          '<span class="p1-frac-signe" id="p1-fsigne-' + i + '">' + (e.neg ? '−' : '') + '</span>' +
          '<span class="p1-frac-saisie">' +
          '<span class="p1-ligne">' + champ(i, 'num', e.num, 'numeric', 'p1-case-frac', 'Numérateur', actif) + '<span class="p1-legende">numérateur</span></span>' +
          '<span class="p1-frac-barre p1-barre-saisie"></span>' +
          '<span class="p1-ligne">' + champ(i, 'den', e.den, 'numeric', 'p1-case-frac', 'Dénominateur', actif) + '<span class="p1-legende">dénominateur</span></span>' +
          '</span></div>'
        break
      case 'sci':
      case 'p10':
        h = '<div class="p1-puissance">' +
          (q.format === 'sci' ? champ(i, 'm', e.m, 'decimal', 'p1-case-mantisse', 'Nombre décimal', actif) + '<span class="p1-fois">× 10</span>' : '<span class="p1-dix">10</span>') +
          champ(i, 'e', (e.neg ? '−' : '') + e.e, 'numeric', 'p1-case-exposant', 'Exposant', actif) + '</div>' +
          '<button type="button" class="p1-pm-exposant' + (e.neg ? ' p1-on' : '') + '"' + (actif ? '' : ' disabled') +
          ' aria-pressed="' + (e.neg ? 'true' : 'false') + '" aria-label="Changer le signe de l\'exposant" onclick="ExamenP1.basculer(' + i + ',\'neg\')">± exposant</button>'
        break
      case 'ordre': {
        var vals = d.valeurs || []
        h = '<div class="p1-ordre-cases">' + vals.map(function (_, k) {
          var plein = e.o[k] !== undefined
          return (k > 0 ? '<span class="p1-inf">&lt;</span>' : '') + '<span class="p1-ordre-case' + (plein ? ' p1-plein' : '') + '">' + (plein ? esc(vals[e.o[k]]) : '…') + '</span>'
        }).join('') + '</div>' +
          '<div class="p1-puces">' + vals.map(function (v, j) { return puce(v, e.o.indexOf(j) >= 0, 'ExamenP1.toucher(' + i + ',\'ordre\',' + j + ')', actif) }).join('') + '</div>' +
          '<button type="button" class="p1-effacer"' + (actif ? '' : ' disabled') + ' onclick="ExamenP1.toucher(' + i + ',\'effacer\',0)">Effacer</button>'
        break
      }
      case 'encadre':
        h = '<div class="p1-ligne p1-grand">' + champ(i, 'bas', e.bas, 'numeric', 'p1-case-courte', 'Entier inférieur', actif) +
          '<span>&lt;</span><span>' + esc(d.milieu || '') + '</span><span>&lt;</span>' +
          champ(i, 'haut', e.haut, 'numeric', 'p1-case-courte', 'Entier supérieur', actif) + '</div>'
        break
      case 'deux':
        h = '<div class="p1-deux">' +
          '<div class="p1-ligne p1-grand"><span class="p1-x">𝑥 =</span>' + boutonPm(i, 'na', e.na, actif) + champ(i, 'a', (e.na ? '−' : '') + e.a, 'decimal', '', 'Première solution', actif) + '</div>' +
          '<div class="p1-ou">ou</div>' +
          '<div class="p1-ligne p1-grand"><span class="p1-x">𝑥 =</span>' + boutonPm(i, 'nb', e.nb, actif) + champ(i, 'b', (e.nb ? '−' : '') + e.b, 'decimal', '', 'Deuxième solution', actif) + '</div></div>'
        break
      case 'coord':
        h = '<div class="p1-ligne p1-grand p1-coord"><span>' + esc(d.nom_point || '') + '(</span>' +
          boutonPm(i, 'na', e.na, actif, 'Changer le signe de l\'abscisse') + champ(i, 'a', (e.na ? '−' : '') + e.a, 'decimal', 'p1-case-courte', 'Abscisse', actif) +
          '<span>;</span>' +
          boutonPm(i, 'nb', e.nb, actif, 'Changer le signe de l\'ordonnée') + champ(i, 'b', (e.nb ? '−' : '') + e.b, 'decimal', 'p1-case-courte', 'Ordonnée', actif) +
          '<span>)</span></div>'
        break
      case 'trous': {
        var choix = d.choix || []
        var expr = String(d.expression || '').split(/([①②③])/).filter(function (z) { return z !== '' }).map(function (z) {
          var k = SLOTS.indexOf(z)
          if (k < 0) return '<span class="p1-texte">' + esc(z) + '</span>'
          var plein = e.t[k] !== undefined && e.t[k] !== null
          return '<span class="p1-trou' + (plein ? ' p1-plein' : '') + '">' + (plein ? esc(choix[k][e.t[k]]) : z) + '</span>'
        }).join('')
        h = '<div class="p1-expression">' + expr + '</div>' + choix.map(function (rang, k) {
          return '<div class="p1-rang"><span class="p1-rang-num">' + SLOTS[k] + '</span><div class="p1-rang-puces" style="grid-template-columns:repeat(' + rang.length + ',minmax(0,1fr))">' +
            rang.map(function (o, j) { return puce(o, e.t[k] === j, 'ExamenP1.toucher(' + i + ',\'trou\',' + j + ',' + k + ')', actif) }).join('') + '</div></div>'
        }).join('')
        break
      }
      case 'choix':
        h = '<div class="p1-puces">' + (d.options || []).map(function (o) {
          return puce(o, e.c === o, 'ExamenP1.toucher(' + i + ',\'choix\',\'' + esc(o) + '\')', actif)
        }).join('') + '</div>'
        break
      default:
        h = '<div class="p1-ligne p1-grand">' + (d.pre ? '<span>' + esc(d.pre) + '</span>' : '') +
          (d.signe ? boutonPm(i, 'neg', e.neg, actif) : '') +
          champ(i, 'v', (e.neg ? '−' : '') + e.v, 'decimal', '', 'Réponse', actif) +
          (d.suf ? '<span>' + esc(d.suf) + '</span>' : '') + '</div>'
    }
    return h + apercuBloc(q, e, i)
  }

  // ── Figures propres à la Partie 1 ────────────────────────────────
  // Diagramme en barres (DONN, donnees.affichage = 'barres') : tableau d'une
  // ligne d'effectifs entiers. Rien d'affiché si le tableau est mal formé.
  function svgBarres(t) {
    if (!t || !Array.isArray(t.headers) || !Array.isArray(t.rows) || !t.rows[0]) return ''
    var noms = t.headers.slice(1), vals = t.rows[0].slice(1).map(Number)
    if (!noms.length || noms.length !== vals.length || vals.some(function (v) { return !Number.isInteger(v) || v < 0 })) return ''
    var max = Math.max.apply(null, vals.concat([1])), haut = Math.ceil(max / 2) * 2 + (max % 2 === 0 ? 2 : 0)
    var W = 300, H = 210, ml = 34, mb = 30, mt = 12, larg = (W - ml - 10) / noms.length, hu = (H - mb - mt) / haut
    var s = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Diagramme en barres" xmlns="http://www.w3.org/2000/svg" style="max-width:100%;height:auto">'
    for (var g = 0; g <= haut; g++) {
      var y = H - mb - g * hu
      s += '<line x1="' + ml + '" y1="' + y + '" x2="' + (W - 10) + '" y2="' + y + '" stroke="' + (g === 0 ? '#1a1a1a' : '#e0e0d8') + '" stroke-width="1"/>'
      if (g % (haut > 12 ? 2 : 1) === 0) s += '<text x="' + (ml - 6) + '" y="' + (y + 4) + '" font-size="11" text-anchor="end" fill="#555">' + g + '</text>'
    }
    s += '<line x1="' + ml + '" y1="' + mt + '" x2="' + ml + '" y2="' + (H - mb) + '" stroke="#1a1a1a" stroke-width="1"/>'
    noms.forEach(function (n, k) {
      var x = ml + k * larg + larg * 0.2, h = vals[k] * hu
      s += '<rect x="' + x + '" y="' + (H - mb - h) + '" width="' + (larg * 0.6) + '" height="' + h + '" fill="#3730a3" fill-opacity="0.75"/>'
      s += '<text x="' + (x + larg * 0.3) + '" y="' + (H - mb + 17) + '" font-size="12" text-anchor="middle" fill="#1a1a1a">' + esc(n) + '</text>'
    })
    return s + '</svg>'
  }
  function tableauHtml(t) {
    if (!t || !Array.isArray(t.headers) || !Array.isArray(t.rows)) return ''
    var h = '<div class="p1-tableau-wrap"><table class="p1-tableau"><tbody><tr>' + t.headers.map(function (c) { return '<th>' + esc(c) + '</th>' }).join('') + '</tr>'
    t.rows.forEach(function (r) { h += '<tr>' + r.map(function (c, j) { return j === 0 ? '<th>' + esc(c) + '</th>' : '<td>' + esc(c) + '</td>' }).join('') + '</tr>' })
    return h + '</tbody></table></div>'
  }
  // renderFigure : celle de la page (types grille, script, courbe, pythagore…).
  function figureHtml(q, renderFigure) {
    var d = q.donnees || {}, h = ''
    if (q.figure && renderFigure) h += renderFigure(q.figure)
    if (q.figure_url && /^\/img\/[a-z0-9\-/]+\.svg$/.test(q.figure_url)) h += '<div class="q-figure"><img src="' + esc(q.figure_url) + '" alt="Figure de la question" class="p1-image"></div>'
    if (d.tableau) h += d.affichage === 'barres' ? '<div class="q-figure">' + svgBarres(d.tableau) + '</div>' : tableauHtml(d.tableau)
    return h
  }

  // ── État du module (examen en cours) ─────────────────────────────
  var Q = [], E = [], options = { onChange: function () {}, peutModifier: function () { return true }, renderFigure: null }

  function init(questions, reponsesStockees, opts) {
    Q = questions || []
    options = Object.assign({ onChange: function () {}, peutModifier: function () { return true }, renderFigure: null }, opts || {})
    var parId = {}
    ;(reponsesStockees || []).forEach(function (r) { if (r && r.id !== undefined) parId[r.id] = r.reponse })
    E = Q.map(function (q) { return depuisReponse(q, parId[q.id]) })
  }
  function nbRepondues() { return Q.reduce(function (n, q, i) { return n + (estRepondue(q, E[i]) ? 1 : 0) }, 0) }
  function reponses() { return Q.map(function (q, i) { return { id: q.id, reponse: versReponse(q, E[i]) } }) }

  function majApercu(i) {
    var el = typeof document !== 'undefined' && document.getElementById('p1-apercu-' + i)
    if (!el) return
    var a = apercu(Q[i], E[i])
    el.hidden = !a
    el.className = 'p1-apercu' + (a === MAUVAIS ? ' p1-apercu-mauvais' : '')
    el.innerHTML = 'Ta réponse : <strong>' + a + '</strong>'
  }
  function majZone(i) {
    var el = typeof document !== 'undefined' && document.getElementById('p1-zone-' + i)
    if (el) el.innerHTML = zoneSaisie(Q[i], E[i], i, options.peutModifier())
  }

  // Saisie dans une case. Pour les cases qui affichent leur signe (nombre avec
  // ±, exposant, solutions, coordonnées), un « - » tapé au clavier vaut le
  // bouton ± ; pour le numérateur d'une fraction, il bascule le signe placé
  // devant la barre. La valeur gardée en mémoire est toujours sans signe.
  function saisir(i, nom, input) {
    if (!options.peutModifier()) { majZone(i); return }
    var q = Q[i], e = E[i], d = q.donnees || {}, v = String(input.value || '')
    var drapeau = { v: 'neg', e: 'neg', a: 'na', b: 'nb' }[nom]
    var signeDansCase = (nom === 'v' && d.signe) || nom === 'e' || ((nom === 'a' || nom === 'b') && (q.format === 'deux' || q.format === 'coord'))
    if (signeDansCase) {
      e[drapeau] = aSigne(v)
      v = sansSigne(v)
      var affiche = (e[drapeau] ? '\u2212' : '') + v
      if (input.value !== affiche) input.value = affiche
      majBoutons(i)
    } else if (nom === 'num' && d.signe && aSigne(v)) {
      e.neg = !e.neg
      v = sansSigne(v)
      input.value = v
      var fs = typeof document !== 'undefined' && document.getElementById('p1-fsigne-' + i)
      if (fs) fs.textContent = e.neg ? '\u2212' : ''
      majBoutons(i)
    }
    e[nom] = v
    majApercu(i)
    options.onChange(i)
  }
  function majBoutons(i) {
    if (typeof document === 'undefined') return
    var zone = document.getElementById('p1-zone-' + i)
    if (!zone) return
    var e = E[i]
    zone.querySelectorAll('.p1-pm,.p1-pm-exposant').forEach(function (b) {
      var m = /basculer\(\d+,'(\w+)'\)/.exec(b.getAttribute('onclick') || '')
      var on = m ? !!e[m[1]] : false
      b.classList.toggle('p1-on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false')
    })
  }
  function basculer(i, drapeau) {
    if (!options.peutModifier()) return
    E[i][drapeau] = !E[i][drapeau]
    majZone(i)
    options.onChange(i)
  }
  function toucher(i, quoi, j, k) {
    if (!options.peutModifier()) return
    var e = E[i]
    if (quoi === 'ordre') { if (e.o.indexOf(j) < 0 && e.o.length < (Q[i].donnees.valeurs || []).length) e.o.push(j) }
    else if (quoi === 'effacer') e.o = []
    else if (quoi === 'trou') { e.t = e.t.slice(); e.t[k] = e.t[k] === j ? null : j }
    else if (quoi === 'choix') e.c = e.c === j ? null : j
    majZone(i)
    options.onChange(i)
  }

  // ── Écran de l'examen ────────────────────────────────────────────
  function htmlQuestion(q, i, total) {
    var actif = options.peutModifier()
    return '<div class="card p1-carte" id="p1-q-' + i + '">' +
      '<div class="q-meta"><span class="q-num">Question ' + (i + 1) + '/' + total + '</span></div>' +
      '<p class="q-text">' + exp(insec(q.enonce)) + '</p>' +
      (q.consigne ? '<p class="p1-consigne">' + exp(insec(q.consigne)) + '</p>' : '') +
      figureHtml(q, options.renderFigure) +
      '<div class="p1-zone" id="p1-zone-' + i + '">' + zoneSaisie(q, E[i], i, actif) + '</div>' +
      '</div>'
  }
  function htmlConsignes() {
    var avecSigne = Q.some(function (q) { return q.donnees && q.donnees.signe })
    return '<div class="p1-consignes"><p>Écris seulement le résultat : aucune justification n\'est demandée. Sans calculatrice.</p>' +
      (avecSigne ? '<p>Quand le résultat peut être négatif, un bouton <strong>±</strong> est proposé : tape le nombre, puis touche ±.</p>' : '') + '</div>'
  }
  function htmlQuestions() {
    return htmlConsignes() + Q.map(function (q, i) { return htmlQuestion(q, i, Q.length) }).join('')
  }

  // ── Intro ────────────────────────────────────────────────────────
  function htmlIntro(historique) {
    var items = (historique || []).map(function (e) {
      var date = new Date(e.created_at).toLocaleDateString('fr-FR')
      var p1 = e.epreuve === 'partie1'
      return '<div class="historique-item' + (p1 ? '' : ' p1-ancien') + '"><span>' + esc(date) + '</span><span>' +
        (p1 ? '<strong>' + e.score + ' bonnes</strong> sur ' + e.total + (R.estReussi(e.score, e.total) ? ' <span class="p1-coche" aria-label="objectif atteint">✓</span>' : '') : e.score + ' bonnes sur ' + e.total + ' · ancien format') + '</span></div>'
    }).join('')
    return '<div class="intro-card">' +
      '<div class="intro-icon">📝</div>' +
      '<div class="intro-title">Examen blanc type Brevet</div>' +
      '<div class="p1-etiquette">Partie 1 · Automatismes</div>' +
      '<div class="intro-deroulement"><p>📋 <strong>Comme la Partie 1 du Brevet :</strong> 9 questions courtes, sans calculatrice. Tu écris seulement le résultat, sans justifier.</p></div>' +
      '<div class="intro-rules">' +
      '<li>⏱️ <strong>20 minutes</strong> pour les 9 questions</li>' +
      '<li>✍️ <strong>Tu écris ta réponse</strong> : aucun choix n\'est proposé</li>' +
      '<li>🧮 <strong>Sans calculatrice</strong> : prends une feuille de brouillon</li>' +
      '<li>✅ Une réponse ne compte que si elle est <strong>entièrement</strong> bonne</li>' +
      '<li>🔕 <strong>Pas de correction</strong> pendant l\'examen</li>' +
      '<li>🔔 Des rappels à <strong>5 et 1 minute</strong> de la fin</li>' +
      '</div>' +
      '<p class="p1-mention">Cet examen reprend la Partie 1 du Brevet (6 points sur 20). La Partie 2, les problèmes, n\'est pas proposée ici.</p>' +
      (items ? '<div class="p1-historique"><p class="p1-historique-titre">📊 Mes derniers examens</p>' + items + '</div>' : '') +
      '<button class="btn btn-primary btn-full p1-gros-bouton" onclick="demarrerExamen()">🚀 Commencer l\'examen</button>' +
      '</div>'
  }

  // ── Résultat ─────────────────────────────────────────────────────
  function dureeTxt(s) {
    s = Math.max(0, Math.round(Number(s) || 0))
    var m = Math.floor(s / 60), r = s % 60
    return (m ? m + ' min ' : '') + (r || !m ? r + ' s' : '').trim()
  }
  function pastilles(correction) {
    return '<div class="p1-pastilles">' + Q.map(function (q, i) {
      var ok = correction[q.id] && correction[q.id].juste
      return '<button type="button" class="p1-pastille ' + (ok ? 'p1-ok' : 'p1-ko') + '" aria-label="Question ' + (i + 1) + (ok ? ', bonne réponse' : ', à revoir') + '" onclick="voirCorrection(' + i + ')">' + (i + 1) + '</button>'
    }).join('') + '</div>'
  }
  // Repère du 16/12/2026 : mêmes mots et mêmes couleurs que la fin d'une
  // session de quiz (« Session réussie ! » / « Score insuffisant cette fois. »).
  function repereHtml(nbOk, total) {
    var min = R.minimumReussi(total)
    return R.estReussi(nbOk, total)
      ? '<div class="p1-repere p1-repere-ok"><strong>✅ Examen réussi !</strong><br>Au moins ' + min + ' bonnes réponses sur\u00a0' + total + '.</div>'
      : '<div class="p1-repere p1-repere-info"><strong>💪 Score insuffisant cette fois.</strong><br>Objectif : au moins ' + min + ' bonnes réponses sur\u00a0' + total + '.</div>'
  }
  // « À revoir » : une étiquette par question fausse, dans l'ordre des
  // questions ; elle ouvre la correction de cette question. Rien si 9/9.
  function aRevoirHtml(correction) {
    var items = []
    Q.forEach(function (q, i) {
      if (correction[q.id] && correction[q.id].juste) return
      items.push('<button type="button" class="p1-revoir" onclick="voirCorrection(' + i + ')" aria-label="Question ' + (i + 1) + ', ' + esc(FAMILLES[q.famille] || '') + ' : voir la correction">' +
        '<span class="p1-revoir-num">Q' + (i + 1) + '</span>' + esc(FAMILLES[q.famille] || 'Question ' + (i + 1)) + ' <span class="p1-revoir-fleche">›</span></button>')
    })
    if (!items.length) return ''
    return '<div class="p1-arevoir"><p class="p1-sous-titre">À revoir</p><div class="p1-revoir-liste">' + items.join('') + '</div></div>'
  }
  function htmlResultat(r) {
    // r = { nbOk, total, tempsSecondes, dureeS, correction, enregistre, soumisAuto }
    var correction = r.correction || {}
    var blocs = BLOCS.map(function (b) {
      var qs = Q.filter(function (q) { return q.bloc === b.cle })
      if (!qs.length) return ''
      var ok = qs.filter(function (q) { return correction[q.id] && correction[q.id].juste }).length
      return '<div class="theme-score"><div class="theme-score-num">' + ok + '/' + qs.length + '</div><div class="theme-score-label">' + b.nom + '</div></div>'
    }).join('')
    var h = r.soumisAuto ? '<div class="alerte-ecoule">⏰ Temps écoulé : ta copie a été rendue automatiquement.</div>' : ''
    h += '<div class="results-screen">' +
      '<div class="p1-resultat-titre">PARTIE 1 · AUTOMATISMES</div>' +
      '<div class="results-score-big">' + r.nbOk + ' <span class="p1-sur">/ ' + r.total + '</span></div>' +
      '<div class="p1-bonnes">bonnes réponses</div>' +
      '<div class="results-temps">⏱️ ' + dureeTxt(r.tempsSecondes) + ' sur ' + Math.round((r.dureeS || 1200) / 60) + ' min</div>'
    if (r.enregistre) {
      h += repereHtml(r.nbOk, r.total) + aRevoirHtml(correction)
      h += '<p class="p1-sous-titre">Tes ' + Q.length + ' questions</p>' + pastilles(correction) +
        '<p class="p1-aide">Touche un numéro pour voir sa correction.</p>' +
        '<div class="themes-recap p1-blocs">' + blocs + '</div>' +
        '<div class="p1-enregistre">✅ Résultats enregistrés</div>' +
        '<div class="results-btns">' +
        '<button class="btn btn-primary btn-full p1-gros-bouton" onclick="voirCorrection()">📋 Voir la correction</button>' +
        '<button class="btn btn-green btn-full" onclick="demarrerExamen()">🔄 Faire un nouvel examen</button>'
    } else {
      h += '<div class="p1-erreur">⚠️ Une erreur est survenue, tes résultats n\'ont peut-être pas été enregistrés.</div>' +
        '<div class="results-btns">' +
        '<button class="btn btn-green btn-full" onclick="reessayerEnregistrement()">🔄 Réessayer l\'enregistrement</button>'
    }
    return h + '<a href="quiz.html" class="btn btn-outline btn-full">← Retour à l\'accueil</a></div></div>'
  }

  // ── Correction ───────────────────────────────────────────────────
  function boite(txt, etat, cls) {
    return '<span class="p1-boite p1-' + etat + (cls ? ' ' + cls : '') + '">' + txt + '</span>'
  }
  function etatCase(cases, k) { return cases[k] ? 'ok' : 'ko' }
  // Réponse de l'élève, chaque case colorée selon le détail du serveur.
  function taReponseHtml(q, e, cases, attendu) {
    var d = q.donnees || {}
    switch (q.format) {
      case 'fraction':
        return (e.neg ? '<span class="p1-frac-signe">−</span>' : '') +
          '<span class="p1-frac">' + boite(esc(nombreFr(e.num) || '…'), etatCase(cases, 0)) + '<span class="p1-frac-barre"></span>' + boite(esc(nombreFr(e.den) || '…'), etatCase(cases, 1)) + '</span>'
      case 'sci':
        return '<span class="p1-puissance-cor">' + boite(esc(nombreFr(e.m) || e.m || '…'), etatCase(cases, 0)) + '<span class="p1-fois-cor">× 10</span>' + boite(signeTxt(e.neg) + esc(e.e || '…'), etatCase(cases, 1), 'p1-boite-exp') + '</span>'
      case 'p10':
        return '<span class="p1-puissance-cor"><span class="p1-fois-cor">10</span>' + boite(signeTxt(e.neg) + esc(e.e || '…'), etatCase(cases, 0), 'p1-boite-exp') + '</span>'
      case 'ordre':
        return (d.valeurs || []).map(function (_, k) { return boite(e.o[k] !== undefined ? esc(d.valeurs[e.o[k]]) : '…', etatCase(cases, k)) }).join('<span class="p1-inf">&lt;</span>')
      case 'encadre':
        return boite(esc(e.bas || '…'), etatCase(cases, 0)) + '<span class="p1-inf">&lt; ' + esc(d.milieu || '') + ' &lt;</span>' + boite(esc(e.haut || '…'), etatCase(cases, 1))
      case 'deux': {
        // Les solutions sont acceptées dans n'importe quel ordre : chaque case
        // est verte si sa valeur est l'une des solutions attendues.
        var att = ((attendu && attendu.valeurs) || []).map(canon)
        var restantes = att.slice()
        var c1 = canon(sansSigne(e.a) ? (e.na ? '-' : '') + e.a : ''), k1 = c1 === null ? -1 : restantes.indexOf(c1)
        if (k1 >= 0) restantes.splice(k1, 1)
        var c2 = canon(sansSigne(e.b) ? (e.nb ? '-' : '') + e.b : ''), k2 = c2 === null ? -1 : restantes.indexOf(c2)
        return '<span class="p1-x">𝑥 =</span>' + boite(signeTxt(e.na) + esc(nombreFr(e.a) || '…'), k1 >= 0 ? 'ok' : 'ko') +
          '<span class="p1-ou-cor">ou</span><span class="p1-x">𝑥 =</span>' + boite(signeTxt(e.nb) + esc(nombreFr(e.b) || '…'), k2 >= 0 ? 'ok' : 'ko')
      }
      case 'coord':
        return '<span>' + esc(d.nom_point || '') + '(</span>' + boite(signeTxt(e.na) + esc(nombreFr(e.a) || '…'), etatCase(cases, 0)) + '<span>;</span>' + boite(signeTxt(e.nb) + esc(nombreFr(e.b) || '…'), etatCase(cases, 1)) + '<span>)</span>'
      case 'trous':
        return expressionTrous(d, function (k) { return e.t[k] !== undefined && e.t[k] !== null ? d.choix[k][e.t[k]] : '…' }, function (k) { return etatCase(cases, k) })
      case 'choix':
        return boite(esc(e.c || '…'), etatCase(cases, 0))
      default:
        return (d.pre ? '<span>' + esc(d.pre) + '</span>' : '') + boite(signeTxt(e.neg) + esc(nombreFr(e.v) || e.v || '…'), etatCase(cases, 0)) + (d.suf ? '<span>' + esc(d.suf) + '</span>' : '')
    }
  }
  function expressionTrous(d, valeur, etat) {
    return '<span class="p1-expression-cor">' + String(d.expression || '').split(/([①②③])/).filter(function (z) { return z !== '' }).map(function (z) {
      var k = SLOTS.indexOf(z)
      return k < 0 ? '<span class="p1-texte">' + esc(z) + '</span>' : boite(esc(valeur(k)), etat(k), 'p1-boite-trou')
    }).join('') + '</span>'
  }
  // Bonne réponse, à partir de la réponse attendue renvoyée par le serveur.
  function bonneReponseHtml(q, att) {
    var d = q.donnees || {}
    if (!att) return ''
    switch (att.type) {
      case 'fraction':
        return (Number(att.num) < 0 ? '<span class="p1-frac-signe">−</span>' : '') + '<span class="p1-frac">' + boite(esc(valeurFr(Math.abs(att.num))), 'ok') + '<span class="p1-frac-barre"></span>' + boite(esc(valeurFr(att.den)), 'ok') + '</span>'
      case 'sci':
        return '<span class="p1-puissance-cor">' + boite(esc(valeurFr(att.mantisse)), 'ok') + '<span class="p1-fois-cor">× 10</span>' + boite(esc(valeurFr(att.exposant)), 'ok', 'p1-boite-exp') + '</span>'
      case 'p10':
        return '<span class="p1-puissance-cor"><span class="p1-fois-cor">10</span>' + boite(esc(valeurFr(att.exposant)), 'ok', 'p1-boite-exp') + '</span>'
      case 'ordre':
        return (att.ordre || []).map(function (j) { return boite(esc((d.valeurs || [])[j]), 'ok') }).join('<span class="p1-inf">&lt;</span>')
      case 'encadre':
        return boite(esc(att.bas), 'ok') + '<span class="p1-inf">&lt; ' + esc(d.milieu || '') + ' &lt;</span>' + boite(esc(att.haut), 'ok')
      case 'ensemble':
        return (att.valeurs || []).map(function (v) { return '<span class="p1-x">𝑥 =</span>' + boite(esc(valeurFr(v)), 'ok') }).join('<span class="p1-ou-cor">ou</span>')
      case 'coord':
        return '<span>' + esc(d.nom_point || '') + '(</span>' + boite(esc(valeurFr(att.x)), 'ok') + '<span>;</span>' + boite(esc(valeurFr(att.y)), 'ok') + '<span>)</span>'
      case 'trous':
        return expressionTrous(d, function (k) { return (d.choix[k] || [])[att.indices[k]] }, function () { return 'ok' })
      case 'choix':
        return boite(esc(att.valeur), 'ok')
      default: {
        var vals = att.valeurs || []
        if (vals.length > 1) {
          var l = vals.map(valeurFr)
          return '<span class="p1-parmi">Une réponse parmi : ' + esc(l.slice(0, -1).join(', ') + ' ou ' + l[l.length - 1]) + esc(suffixe(d.suf)) + '</span>'
        }
        return (d.pre ? '<span>' + esc(d.pre) + '</span>' : '') + boite(esc(valeurFr(vals[0])), 'ok') + (d.suf ? '<span>' + esc(d.suf) + '</span>' : '')
      }
    }
  }
  var NOMS_CASES = {
    fraction: ['le numérateur', 'le dénominateur'],
    sci: ['le nombre décimal', 'l\'exposant'],
    encadre: ['le nombre de gauche', 'le nombre de droite'],
    coord: ['l\'abscisse', 'l\'ordonnée'],
    trous: ['le trou ①', 'le trou ②', 'le trou ③']
  }
  // « Le nombre décimal est bon, l'exposant ne l'est pas. » quand une partie
  // seulement de la réponse est bonne.
  function phrasePartielle(q, cases) {
    var noms = NOMS_CASES[q.format]
    if (!noms || cases.length < 2 || cases.every(Boolean) || !cases.some(Boolean)) return ''
    var bons = [], mauvais = []
    cases.forEach(function (c, k) { (c ? bons : mauvais).push(noms[k]) })
    var maj = function (s) { return s.charAt(0).toUpperCase() + s.slice(1) }
    return '<p class="p1-partiel">' + esc(maj(bons.join(' et ')) + (bons.length > 1 ? ' sont bons, ' : ' est bon, ') +
      mauvais.join(' et ') + (mauvais.length > 1 ? ' ne le sont pas.' : ' ne l\'est pas.')) + '</p>'
  }
  function htmlCorrection(correction) {
    correction = correction || {}
    var h = '<div class="p1-retour"><button class="btn btn-outline" onclick="renderResultats()">← Retour au résultat</button></div>' +
      '<div class="card">' + pastilles(correction) + '</div>'
    Q.forEach(function (q, i) {
      var c = correction[q.id] || { juste: false, cases: [] }
      var e = E[i], repondu = estRepondue(q, e)
      var large = q.format === 'trous' ? ' p1-cor-ligne-large' : ''
      var badge = c.juste ? '<span class="p1-badge p1-badge-ok">✓ Bravo !</span>'
        : (repondu ? '<span class="p1-badge p1-badge-ko">✗ Pas tout à fait</span>' : '<span class="p1-badge p1-badge-ko">Pas de réponse</span>')
      h += '<div class="card p1-carte" id="p1-cor-' + i + '">' +
        '<div class="q-meta"><span class="p1-cor-num">Question ' + (i + 1) + '/' + Q.length + '</span>' + badge + '</div>' +
        '<div class="p1-famille">' + esc(FAMILLES[q.famille] || '') + '</div>' +
        '<p class="q-text">' + exp(insec(q.enonce)) + '</p>' +
        figureHtml(q, options.renderFigure) +
        '<div class="p1-cor-lignes">' +
        '<div class="p1-cor-ligne' + large + '"><span class="p1-cor-lib ' + (c.juste ? 'p1-vert' : 'p1-rouge') + '">Ta réponse</span><span class="p1-cor-val">' +
        (repondu ? taReponseHtml(q, e, c.cases || [], c.reponse) : '<span class="p1-vide">pas de réponse</span>') + '</span></div>' +
        (c.juste ? '' : '<div class="p1-cor-ligne' + large + '"><span class="p1-cor-lib p1-vert">La bonne réponse</span><span class="p1-cor-val">' + bonneReponseHtml(q, c.reponse) + '</span></div>') +
        (repondu && !c.juste ? phrasePartielle(q, c.cases || []) : '') +
        '</div>' +
        '<div class="explication p1-explication">' + expl(c.explication || '') + '</div>' +
        '</div>'
    })
    return h + '<a href="quiz.html" class="btn btn-outline btn-full" style="margin-bottom:2rem">← Retour à l\'accueil</a>'
  }

  var api = {
    FAMILLES: FAMILLES, MAUVAIS: MAUVAIS, repereHtml: repereHtml,
    nombreFr: nombreFr, valeurFr: valeurFr, canon: canon,
    etatVide: etatVide, estRepondue: estRepondue, versReponse: versReponse, depuisReponse: depuisReponse, apercu: apercu,
    zoneSaisie: zoneSaisie, svgBarres: svgBarres, phrasePartielle: phrasePartielle, bonneReponseHtml: bonneReponseHtml, taReponseHtml: taReponseHtml,
    init: init, nbRepondues: nbRepondues, reponses: reponses, etat: function (i) { return E[i] },
    saisir: saisir, basculer: basculer, toucher: toucher,
    htmlQuestions: htmlQuestions, htmlIntro: htmlIntro, htmlResultat: htmlResultat, htmlCorrection: htmlCorrection, dureeTxt: dureeTxt
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  if (typeof window !== 'undefined') window.ExamenP1 = api
})()
