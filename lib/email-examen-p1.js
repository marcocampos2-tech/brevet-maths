// /lib/email-examen-p1.js
//
// Email au parent après la Partie 1 de l'examen blanc type Brevet (maquette
// validée par CM le 16/12/2026). Des faits seulement : nombre de bonnes
// réponses, durée, repère « objectif atteint » (au moins 70 %, même règle
// qu'une session de quiz : 7 sur 9), résultats par domaine, notions à revoir.
// Ni pourcentage, ni mention, ni « a réussi son examen ».
//
// Le résultat vient de examens_blancs, relu par le serveur à partir de
// l'identifiant de la tentative (api/email.js, type « brevet-blanc »,
// epreuve « partie1 ») : aucune valeur de score ne vient du navigateur.
//
// Fonctions pures (aucun accès réseau). Tests : node lib/email-examen-p1.manual-test.js

const Repere = require('../js/examen-repere.js')
const { formater: formaterPrenom } = require('../js/prenom.js')

const URL_ESPACE_PARENT = 'https://www.academika.fr/espace-parent.html'
const DUREE_P1_MIN = 20

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

function entier(v) {
  const n = Number(v)
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0
}

// « 14 min 05 s », « 45 s », « 20 min »
function dureeTxt(s) {
  s = entier(s)
  const m = Math.floor(s / 60), r = s % 60
  if (!m) return r + ' s'
  return r ? m + ' min ' + String(r).padStart(2, '0') + ' s' : m + ' min'
}

// « mercredi 16 décembre 2026 », jour de Paris (année demandée par CM le 16/12/2026) ; vide si la date est illisible.
function jourParis(iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  // « 1er janvier » et non « 1 janvier »
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' }).replace(/^(\S+) 1 /, '$1 1er ')
}

// resultat : ligne de examens_blancs { score, total, scores_themes, temps_secondes, created_at }
// lienDesabonnement : adresse placée dans le lien (celle du parent, ou l'adresse de test)
// test : true hors production (sujet [TEST] et bandeau)
// ordreFamilles (facultatif) : codes de famille dans l'ordre des questions de
// l'examen, pour que « À revoir » suive le même ordre que l'écran de l'élève.
function rendreEmailP1({ prenom, nom, resultat, lienDesabonnement, test, ordreFamilles }) {
  const p = formaterPrenom(prenom) || 'Votre enfant'
  const score = entier(resultat.score)
  const total = entier(resultat.total) || 9
  const reussi = Repere.estReussi(score, total)
  const min = Repere.minimumReussi(total)
  const blocs = Repere.blocs(resultat.scores_themes)
  const aRevoir = Repere.aRevoir(resultat.scores_themes, ordreFamilles)
  const jour = jourParis(resultat.created_at)
  const temps = resultat.temps_secondes == null ? '' : dureeTxt(resultat.temps_secondes) + ' sur ' + DUREE_P1_MIN + ' min'

  const sujet = (test ? '[TEST] ' : '') + `${p} a passé l'examen blanc type Brevet (Partie 1) — ACADEMIKA`

  const repere = reussi
    ? `<div style="margin-top:12px;background:#EAF6EF;border:1px solid #bbf7d0;color:#1f7a45;border-radius:8px;padding:9px 10px;font-size:14px">✅ <strong>Objectif atteint</strong>&nbsp;: au moins ${min} bonnes réponses sur&nbsp;${total}.</div>`
    : `<div style="margin-top:12px;background:#FBF4E4;border:1px solid #D4A23C;color:#8a6416;border-radius:8px;padding:9px 10px;font-size:14px">💪 <strong>Objectif pas encore atteint</strong>&nbsp;: il faut au moins ${min} bonnes réponses sur&nbsp;${total}.</div>`

  const lignesBlocs = blocs.map((b, i) =>
    `<tr><td style="padding:8px 0;border-bottom:1px solid #f0f0ec;font-size:14px;color:#444">${esc(b.long)}</td>` +
    `<td style="padding:8px 0;border-bottom:1px solid #f0f0ec;font-size:14px;font-weight:700;text-align:right;white-space:nowrap">${b.ok} / ${b.total}</td></tr>`
  ).join('')

  const html = `
    <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:20px;color:#1a1a1a;-webkit-text-size-adjust:100%">
      ${test ? '<div style="background:#FBF4E4;border:1px solid #D4A23C;color:#8a6416;border-radius:8px;padding:8px 10px;font-size:12px;margin-bottom:12px">Email de test (hors production)&nbsp;: il n\'a pas été envoyé au parent.</div>' : ''}
      <div style="text-align:center;padding:16px 0;border-bottom:2px solid #e8e8e4;margin-bottom:24px">
        <div style="font-size:28px;font-weight:800;">∑ ACADEMIKA</div>
        <div style="font-size:12px;color:#666;margin-top:4px">ACADEMIKA — Examen blanc type Brevet</div>
      </div>
      <p style="margin:0 0 6px;">Bonjour Madame, Monsieur,</p>
      <p style="margin:0 0 20px;color:#444;line-height:1.5">
        ${esc(p)}${nom ? ' ' + esc(nom) : ''} a passé la <strong>Partie 1 de l'examen blanc type Brevet</strong> (automatismes&nbsp;: 9 questions courtes, ${DUREE_P1_MIN} minutes)${jour ? ' le ' + esc(jour) : ''}.
      </p>
      <div style="background:#f5f5f0;border-radius:12px;padding:20px 14px;margin:0 0 20px;text-align:center">
        <div style="font-size:48px;font-weight:700;line-height:1;color:#1a1a1a">${score}<span style="font-size:24px;color:#999"> / ${total}</span></div>
        <div style="font-size:16px;font-weight:600;margin-top:6px">bonnes réponses</div>
        ${temps ? `<div style="font-size:13px;color:#666;margin-top:6px">⏱️ ${esc(temps)}</div>` : ''}
        ${repere}
      </div>
      ${lignesBlocs ? `<p style="margin:0 0 8px;font-weight:600;font-size:14px">Par domaine</p><table role="presentation" style="width:100%;border-collapse:collapse;margin-bottom:16px">${lignesBlocs}</table>` : ''}
      ${aRevoir.length ? `<p style="margin:0 0 6px;font-weight:600;font-size:14px">À revoir</p><p style="margin:0 0 20px;color:#444;font-size:14px;line-height:1.5">${aRevoir.map(esc).join(' · ')}</p>` : ''}
      <div style="text-align:center;margin:0 0 24px">
        <a href="${URL_ESPACE_PARENT}" style="display:inline-block;background:#1B2A4A;color:#fff;border-radius:8px;padding:12px 18px;font-size:14px;font-weight:600;text-decoration:none">Voir son espace parent →</a>
      </div>
      <div style="padding-top:16px;border-top:1px solid #e8e8e4;">
        <p style="color:#444;font-size:13px;margin:0 0 12px;">
          Pour toute question, contactez-nous&nbsp;:
          <a href="mailto:contact@academika.fr" style="color:#3730a3;text-decoration:none;font-weight:500">contact@academika.fr</a>
        </p>
        <p style="color:#444;font-size:13px;margin:0">Cordialement,<br><strong>L'équipe ACADEMIKA</strong></p>
      </div>
      <p style="color:#bbb;font-size:11px;text-align:center;margin-top:12px">
        <a href="https://academika.fr/desabonner.html?email=${encodeURIComponent(lienDesabonnement || '')}" style="color:#bbb">Se désabonner des emails automatiques</a>
      </p>
    </div>`

  return { sujet, html }
}

module.exports = { rendreEmailP1, dureeTxt, jourParis }
