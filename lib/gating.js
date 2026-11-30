// /lib/gating.js
//
// Fonctions de gating fonctionnalités gratuit/payant (offre Autonomie
// vs Suivi).

// FIN_OFFRE_LANCEMENT — source unique de la date de fin de l'offre de
// lancement, réutilisée par api/stripe-checkout.js (durée de l'essai
// Stripe) et api/email.js (recap-journalier-user : detailComplet = ... ||
// enPeriodeGratuite(), pendant le lancement tout le monde reçoit l'email
// détaillé). Ne PAS dupliquer une nouvelle fois ailleurs côté serveur —
// importer depuis ici. Exception : suivi-parent.html et examen.html ont chacun leur
// propre constante identique côté client (fichiers HTML statiques, pas de
// bundler pour importer ce module) — à garder synchronisées manuellement si
// cette date change.
const FIN_OFFRE_LANCEMENT = new Date('2027-01-01T00:00:00+01:00') // minuit heure de Paris, pas UTC

function enPeriodeGratuite() {
  return new Date() < FIN_OFFRE_LANCEMENT
}

// Date du jour à Paris, « AAAA-MM-JJ » (en-CA formate ainsi). Comparée en
// chaînes à acces_offert_jusqu (colonne date, renvoyée « AAAA-MM-JJ »).
function dateParis(maintenant) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(maintenant)
}

// Accompagné = abonnement payé OU cours particuliers en cours OU accès offert
// jusqu'à une date (incluse, heure de Paris). Même règle que la fonction SQL
// public.est_accompagne() (db/accompagne.sql) ; copie dans prof.html
// (statutOffre). Statut par élève (ligne profils). Pas encore branchée
// ailleurs (lot 2).
function estAccompagne(profil, maintenant = new Date()) {
  const p = profil || {}
  if (p.plan_actif === true || p.cours_particuliers_actif === true) return true
  return typeof p.acces_offert_jusqu === 'string' && p.acces_offert_jusqu.slice(0, 10) >= dateParis(maintenant)
}

// Après la bascule du 01/01/2027 ? Le drapeau de simulation (aperçu seulement)
// ne compte QUE si VERCEL_ENV vaut 'preview' : variable posée par la plateforme
// Vercel par déploiement, jamais par une requête. En production ('production'),
// hors Vercel ou sous 'vercel dev' ('development'), il est ignoré. Il ne peut
// de toute façon que RESTREINDRE l'accès, jamais l'ouvrir.
function apresBascule(maintenant = new Date(), simulerBascule = false) {
  return maintenant >= FIN_OFFRE_LANCEMENT || (simulerBascule === true && process.env.VERCEL_ENV === 'preview')
}

// Verrou unique des fonctions réservées à Accompagné (lot 2) :
// verrouillé = après la bascule ET NON Accompagné. Avant la bascule, ou pour un
// élève Accompagné : jamais verrouillé. Copie côté page dans suivi-parent.html
// (estVerrouille, sans simulation serveur).
function estVerrouille(profil, { maintenant = new Date(), simulerBascule = false } = {}) {
  return apresBascule(maintenant, simulerBascule) && !estAccompagne(profil, maintenant)
}

// Bilan de 21 jours (complet / tronqué) : choisirVersion() dans
// lib/bilan-email.js, qui s'appuie sur estAccompagne / apresBascule ci-dessus.
// (peutRecevoirBilanComplet, retirée au lot 3, ne regardait que le DERNIER bilan.)
function peutRecevoirEmailDetaille(profil) {
  return profil.plan_actif === true
}

function peutPasserExamenBlanc(profil, nbExamensDejaPasses = 0) {
  return profil.plan_actif === true
}

module.exports = { estAccompagne, apresBascule, estVerrouille, peutRecevoirEmailDetaille, peutPasserExamenBlanc, FIN_OFFRE_LANCEMENT, enPeriodeGratuite }
