import { memoireQuestionsVues, contexteEleve, noterEchec, journaliserEchec } from '../lib/questions-vues.js'
import { corrigerExamen } from '../lib/examen-score.js'
import { melanger } from '../lib/tirage-familles.js'
import { verifierGateEleve } from '../lib/auth-eleve.js'
import { verifierToken, verifierProf } from '../lib/auth-token.js'
import { apresBascule, estVerrouille } from '../lib/gating.js'
import { DUREE_P1_S, DUREE_P1_MS, tirerPartie1, corrigerPartie1, questionPourClient } from '../lib/examen-partie1.js'
import { DUREE_EXO_S, PLAFOND_EXO_S, tirerExercice, sujetPourClient, corrigerExercice, saisiesDepuisListe, correctionPourClient, resumePourBase } from '../lib/examen-partie2.js'

const ACTIONS_VALIDES = ['demarrer', 'progression', 'reprise', 'enregistrer']
const DUREE_EXAMEN_MS = 40 * 60 * 1000
const DUREE_EXAMEN_S = 40 * 60
// Marge de grâce après heure_fin (21/11/2026) : jusqu'à heure_fin + 60 s, le
// serveur accepte encore des réponses (latence réseau, appli qui se réveille
// d'une veille juste avant l'échéance). Passé ce délai, 'progression' refuse
// toute nouvelle réponse et 'enregistrer' ne compte que celles déjà stockées.
const MARGE_GRACE_S = 60
const MARGE_GRACE_MS = MARGE_GRACE_S * 1000

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (req.method === 'OPTIONS') { res.status(200).end(); return }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée' })

  const SUPA_URL = 'https://vkkgadwqumqqwpaayjac.supabase.co'
  const SUPA_KEY = process.env.SUPABASE_SERVICE_KEY
  const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${SUPA_KEY}`, 'apikey': SUPA_KEY }

  const { action } = req.body
  if (!ACTIONS_VALIDES.includes(action)) return res.status(400).json({ error: 'Action inconnue' })

  // ── Authentification — commune aux 4 actions ─────────────────────────
  // examens_progression n'a AUCUNE policy RLS côté client (cf. db/policies.sql) :
  // sa seule protection est ici. Le user_id du corps de la requête n'est donc
  // plus jamais utilisé comme identité — on vérifie le jeton auprès de
  // Supabase Auth, même mécanisme que api/stripe-checkout.js (fetch
  // /auth/v1/user avec Bearer <token>). Avant ce chantier, 'enregistrer'
  // faisait confiance au user_id du body (cf. docs/TODO.md, item 27, pour le
  // même angle mort probable sur api/quiz-resultat.js, non traité ici).
  const userId = await verifierToken(req.body.access_token, SUPA_URL, SUPA_KEY)
  if (!userId) return res.status(401).json({ error: 'Session invalide' })

  // Un console.log par requête — action/tentative_id/abandonne — pour que
  // deux requêtes concurrentes (ex. reprise + abandon pagehide tardif)
  // soient distinguables dans les logs Vercel. Absent avant l'incident du
  // 22/09/2026 (F5, expiration) : impossible de savoir a posteriori laquelle
  // des deux requêtes loggées correspondait à quelle action.
  // Épreuve : 'partie1' (automatismes, 20 min, table examen_p1_questions) ou
  // l'ancien examen complet (par défaut). Pour reprise, progression et
  // enregistrer, l'épreuve fait foi telle qu'écrite par 'demarrer' dans
  // examens_progression, jamais telle qu'envoyée par le client.
  // 'partie2_exo' : Partie 2, « Un exercice » (réservée au compte prof tant que
  // les écrans ne sont pas prêts). 'partie2' (Partie 2 complète) n'existe pas encore.
  const epreuveDemandee = ['partie1', 'partie2_exo', 'partie2'].includes(req.body.epreuve) ? req.body.epreuve : 'complet'

  console.log('[examen]', action, 'epreuve=' + epreuveDemandee, 'user=' + userId, 'tentative_id=' + (req.body.tentative_id || '-'), 'abandonne=' + (req.body.abandonne === undefined ? '-' : req.body.abandonne))

  // ═══════════════════════════════════════════
  // DEMARRER — sélectionne 20 questions, SANS answer ni explication
  // ═══════════════════════════════════════════
  if (action === 'demarrer') {
    // Verrou Accompagné (lot 2, STRICT) : après la bascule du 01/01/2027, seul
    // un élève Accompagné démarre un examen blanc. Une tentative déjà en cours
    // se reprend et se termine (reprise/progression/enregistrer non verrouillés).
    if (await examenVerrouille(userId, req.body.access_token, req.body.simuler_bascule === true, SUPA_URL, SUPA_KEY, headers)) {
      return res.status(403).json({ success: false, code: 'offre_requise', error: "L'examen blanc type Brevet est disponible avec l'offre Accompagné." })
    }
    if (epreuveDemandee === 'partie1') return demarrerPartie1(req, res, userId, SUPA_URL, SUPA_KEY, headers)
    if (epreuveDemandee === 'partie2_exo') return demarrerPartie2Exo(req, res, userId, SUPA_URL, SUPA_KEY, headers)
    if (epreuveDemandee === 'partie2') return res.status(400).json({ success: false, code: 'epreuve_indisponible', error: "La Partie 2 complète n'est pas encore disponible." })
    try {
      const parties = [1, 2, 3, 4]
      const pools = {}

      for (const partie of parties) {
        const r = await fetch(`${SUPA_URL}/rest/v1/examen_questions?partie=eq.${partie}&select=${COLONNES_QUESTION_CLIENT}`, { headers })
        if (!r.ok) {
          console.error('[demarrer] lecture examen_questions refusée, partie', partie, ':', r.status, await r.text())
          throw new Error('Questions partie ' + partie + ' introuvables')
        }
        const data = await r.json()
        if (!Array.isArray(data) || data.length === 0) throw new Error('Questions partie ' + partie + ' introuvables')
        pools[partie] = data
      }

      // ── Filtrage des questions déjà vues, partie par partie ──────
      const diag = { actif: false, raison: 'anonyme' }
      const etats = {}
      const contexte = contexteEleve(req.body.access_token)
      const ctx = contexte.ctx

      if (!ctx) {
        diag.raison = contexte.raison
      } else {
        try {
          const idsTous = parties.reduce((acc, p) => acc.concat(pools[p].map(q => q.id)), [])
          const dejaVues = await vues.lire(ctx, idsTous)

          // Rien n'est appliqué aux pools tant que la purge n'a pas abouti :
          // en cas d'échec on repart des pools complets, jamais d'un état moitié
          // filtré moitié non.
          const selection = {}
          const nonVuesParPartie = {}
          const idsAPurger = []

          for (const partie of parties) {
            const pool = pools[partie]
            if (pool.length < SEUIL_REBOUCLE) {
              // Le découpage en tiers ne rend 5 questions qu'à partir de 6.
              // Sous ce seuil, filtrer ne pourrait que dégrader un tirage déjà
              // incomplet — on laisse la partie intacte.
              etats[partie] = 'pool_insuffisant'
              continue
            }
            const nonVues = pool.filter(q => !dejaVues.has(q.id))
            nonVuesParPartie[partie] = nonVues.length
            if (nonVues.length >= SEUIL_REBOUCLE) {
              etats[partie] = 'filtre'
              selection[partie] = nonVues
            } else {
              // Épuisement de CETTE partie : purge de ses seuls ids, les trois
              // autres parties ne sont pas dans la liste et survivent.
              etats[partie] = 'reboucle'
              idsAPurger.push(...pool.map(q => q.id))
            }
          }

          // Purge AVANT tirage et marquage, sinon on effacerait ce qu'on sert.
          if (idsAPurger.length > 0) await vues.purger(ctx, idsAPurger)

          for (const partie of parties) {
            if (selection[partie]) pools[partie] = selection[partie]
          }
          diag.actif = true
          diag.raison = 'applique'
          diag.parties = etats
          diag.non_vues = nonVuesParPartie
        } catch (e) {
          // Tirage non filtré plutôt qu'un examen cassé — mais tracé des deux côtés.
          diag.actif = false
          diag.raison = 'non_filtre'
          noterEchec(diag, e)
          journaliserEchec('filtrage impossible, tirage non filtré', e)
        }
      }

      let toutesLesQuestions = []
      for (const partie of parties) {
        const data = pools[partie]
        const total = data.length
        const tiers = Math.floor(total / 3)
        const shuffled = melanger(data)
        const acc = melanger(shuffled.slice(0, tiers)).slice(0, 2)
        const std = melanger(shuffled.slice(tiers, tiers * 2)).slice(0, 2)
        const exp = melanger(shuffled.slice(tiers * 2)).slice(0, 1)
        toutesLesQuestions = toutesLesQuestions.concat(acc).concat(std).concat(exp)
      }

      // ── Marquage des questions servies ───────────────────────────
      if (ctx && diag.actif) {
        try {
          // Une partie sous le seuil n'est ni lue ni purgée : la marquer
          // créerait des lignes que rien ne viendrait jamais nettoyer.
          const idsAMarquer = toutesLesQuestions
            .filter(q => etats[q.partie] !== 'pool_insuffisant')
            .map(q => q.id)
          await vues.marquer(ctx, idsAMarquer)
          diag.marquees = idsAMarquer.length
        } catch (e) {
          // `raison` garde l'état du tirage : une reboucle réussie suivie d'un
          // marquage refusé doit rester lisible comme telle.
          noterEchec(diag, e)
          journaliserEchec('marquage impossible', e)
        }
      }

      const questionsFinales = melanger(toutesLesQuestions).map(mapperQuestionPourClient)

      // ── Progression : bootstrap d'une nouvelle tentative ──────────
      // tentative_id/heure_fin ne sont plus jamais modifiables par le client
      // ensuite (cf. 'progression'). Upsert sur user_id (clé primaire) :
      // écrase silencieusement une tentative précédente abandonnée, comme
      // voulu. Best-effort et fail-open : un échec d'écriture ici ne doit pas
      // empêcher l'examen de démarrer, seulement priver cette tentative de
      // la reprise si une coupure survient (dégradation vers le comportement
      // d'avant ce chantier, pas un blocage).
      const tentativeId = crypto.randomUUID()
      const heureFin = new Date(Date.now() + DUREE_EXAMEN_MS).toISOString()
      try {
        const rProg = await fetch(`${SUPA_URL}/rest/v1/examens_progression?on_conflict=user_id`, {
          method: 'POST',
          headers: { ...headers, 'Prefer': 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify({
            user_id: userId,
            tentative_id: tentativeId,
            // Toujours écrit : l'upsert ne touche que les colonnes présentes, une
            // ancienne ligne 'partie1' garderait sinon son épreuve.
            epreuve: 'complet',
            question_ids: questionsFinales.map(q => q.id),
            reponses: [],
            heure_fin: heureFin,
            updated_at: new Date().toISOString()
          })
        })
        if (!rProg.ok) console.error('[examens_progression] écriture demarrer refusée:', rProg.status, await rProg.text())
      } catch (e) {
        console.error('[examens_progression] écriture demarrer échouée:', e.message)
      }

      return res.status(200).json({ success: true, questions: questionsFinales, vues: diag, tentative_id: tentativeId, heure_fin: heureFin, duree_s: DUREE_EXAMEN_S, maintenant_serveur: Date.now() })
    } catch (e) {
      console.error('[demarrer] échec inattendu:', e.message)
      return res.status(500).json({ error: e.message })
    }
  }

  // ═══════════════════════════════════════════
  // PROGRESSION — sauvegarde best-effort des réponses en cours, appelée à
  // chaque pick(). Ne touche jamais heure_fin ni question_ids (absents du
  // payload envoyé : rien à "refuser" explicitement, ils ne sont simplement
  // jamais dans la clause PATCH).
  // ═══════════════════════════════════════════
  if (action === 'progression') {
    try {
      const { tentative_id, reponses } = req.body
      if (!tentative_id || !Array.isArray(reponses)) return res.status(400).json({ error: 'Paramètres manquants' })

      // Échéance imposée par le serveur : le filtre heure_fin >= maintenant − marge
      // est dans le PATCH lui-même (une seule requête atomique, aucune lecture
      // préalable). Passé heure_fin + MARGE_GRACE_S, aucune ligne ne correspond :
      // les réponses stockées restent figées.
      const limiteIso = new Date(Date.now() - MARGE_GRACE_MS).toISOString()
      const r = await fetch(`${SUPA_URL}/rest/v1/examens_progression?user_id=eq.${userId}&tentative_id=eq.${tentative_id}&heure_fin=gte.${encodeURIComponent(limiteIso)}&select=tentative_id`, {
        method: 'PATCH',
        headers: { ...headers, 'Prefer': 'return=representation' },
        body: JSON.stringify({ reponses, updated_at: new Date().toISOString() })
      })
      if (!r.ok) {
        journaliserEchecProgression('patch', r.status, await r.text())
        return res.status(500).json({ error: 'Sauvegarde échouée' })
      }
      const modifiees = await r.json().catch(() => null)
      if (Array.isArray(modifiees) && modifiees.length === 0) {
        // Aucune ligne modifiée : échéance dépassée, ou ligne absente (tentative
        // remplacée, écriture de 'demarrer' ratée) — ce dernier cas reste un
        // succès silencieux comme avant ce contrôle.
        const prog = await lireProgression(userId, SUPA_URL, headers, tentative_id)
        if (prog && Date.now() > limiteReponsesMs(prog.heure_fin)) {
          return res.status(409).json({ success: false, code: 'echeance_depassee', error: "Temps écoulé : cette réponse n'est plus enregistrée." })
        }
      }
      return res.status(200).json({ success: true })
    } catch (e) {
      console.error('[progression] échec inattendu:', e.message)
      return res.status(500).json({ error: e.message })
    }
  }

  // ═══════════════════════════════════════════
  // REPRISE — état de la tentative en cours du user (questions sans answer
  // ni explication, comme 'demarrer', + reponses déjà enregistrées +
  // heure_fin), ou soumission automatique si heure_fin est dépassé.
  // ═══════════════════════════════════════════
  if (action === 'reprise') {
    try {
      const prog = await lireProgression(userId, SUPA_URL, headers)
      if (!prog) return res.status(200).json({ success: true, encours: false })
      if (prog.epreuve === 'partie1') return reprisePartie1(req, res, userId, prog, SUPA_URL, headers)
      if (prog.epreuve === 'partie2_exo') return reprisePartie2Exo(req, res, userId, prog, SUPA_URL, headers)

      const finMs = new Date(prog.heure_fin).getTime()
      const reponsesStockees = Array.isArray(prog.reponses) ? prog.reponses : []
      const questionIds = Array.isArray(prog.question_ids) ? prog.question_ids : []

      if (questionIds.length === 0) {
        // Ligne corrompue/vide (ne devrait pas arriver : 'demarrer' écrit
        // toujours 20 ids) — id=in.() est un filtre invalide pour PostgREST,
        // traité comme "rien à reprendre" plutôt que de planter dessus.
        console.error('[reprise] question_ids vide/invalide pour la tentative', prog.tentative_id, '— traité comme aucune tentative en cours')
        return res.status(200).json({ success: true, encours: false })
      }

      // Questions complètes, RÉORDONNÉES exactement selon question_ids : cet
      // ordre conditionne l'indexation answers[i] côté client (construireReponses()
      // s'appuie sur la position dans le tableau `questions`), il ne doit
      // jamais être re-mélangé ici comme au tirage initial.
      const idsStr = questionIds.join(',')
      const rq = await fetch(`${SUPA_URL}/rest/v1/examen_questions?id=in.(${idsStr})&select=${COLONNES_QUESTION_CLIENT}`, { headers })
      if (!rq.ok) {
        console.error('[reprise] lecture examen_questions refusée:', rq.status, await rq.text())
        return res.status(500).json({ error: 'Lecture des questions échouée' })
      }
      const data = await rq.json()
      if (!Array.isArray(data)) {
        console.error('[reprise] réponse examen_questions inattendue (pas un tableau):', JSON.stringify(data).slice(0, 500))
        return res.status(500).json({ error: 'Réponse inattendue' })
      }
      const qMap = {}
      data.forEach(q => { qMap[q.id] = q })
      const questionsFinales = questionIds.map(id => qMap[id]).filter(Boolean).map(mapperQuestionPourClient)

      if (questionsFinales.length !== questionIds.length) {
        console.error('[reprise] questions manquantes pour la tentative', prog.tentative_id, ': demandées=' + questionIds.length, 'trouvées=' + questionsFinales.length)
      }

      if (Date.now() >= finMs) {
        // Temps écoulé pendant l'absence : soumission automatique des
        // réponses enregistrées jusqu'ici — pas un abandon à 0, même chemin
        // que le timeout normal côté client.
        const reponsesValides = filtrerReponsesValides(reponsesStockees, questionIds)
        const { nbOk, themes, questionsRatees, correction } = await corrigerExamen({ reponses: reponsesValides, supabaseUrl: SUPA_URL, headers })
        // Durée = jusqu'à la dernière activité de l'élève (updated_at), pas 40:00
        // d'office : un élève parti à 12 min n'a pas passé 40 min sur l'examen.
        const tempsAuto = dureeJusquaDerniereActivite(prog)

        const result = await enregistrerExamen({
          user_id: userId, email: req.body.email || '', prenom: req.body.prenom || '',
          score: nbOk, total: 20, scores_themes: themes, questions_ratees: questionsRatees,
          questions_posees: reponsesValides.map(r => r.id),
          temps_secondes: tempsAuto,
          tentative_id: prog.tentative_id, abandonne: false
        })
        if (result.error) {
          console.error('[reprise] soumission automatique échouée:', result.error)
          return res.status(500).json({ error: result.error })
        }

        await supprimerProgression(userId, prog.tentative_id, SUPA_URL, headers)

        return res.status(200).json({
          success: true, encours: true, soumisAuto: true,
          questions: questionsFinales, reponses: reponsesStockees,
          score: nbOk, total: 20, correction, themes, questionsRatees, temps_secondes: tempsAuto,
          duree_s: DUREE_EXAMEN_S, maintenant_serveur: Date.now()
        })
      }

      return res.status(200).json({
        success: true, encours: true,
        questions: questionsFinales, reponses: reponsesStockees,
        heure_fin: prog.heure_fin, tentative_id: prog.tentative_id,
        duree_s: DUREE_EXAMEN_S, // source unique de la durée : le client n'en code aucune
        // Heure du serveur à l'envoi : le client en déduit son décalage d'horloge
        // (cf. examen.html, decalageHorloge) pour afficher et déclencher l'échéance
        // sur l'heure du serveur, pas sur celle de l'appareil.
        maintenant_serveur: Date.now()
      })
    } catch (e) {
      console.error('[reprise] échec inattendu:', e.message)
      return res.status(500).json({ error: e.message })
    }
  }

  // ═══════════════════════════════════════════
  // ENREGISTRER — persiste le résultat final (fin normale, soumission
  // manuelle, ou abandon). Transposition de api/quiz-resultat.js pour
  // examens_blancs, fusionnée ici plutôt qu'un fichier api/examen-resultat.js
  // séparé : le plan Vercel Hobby plafonne à 12 fonctions serverless sous
  // api/, déjà atteint — même contrainte, même résolution que
  // stripe-checkout.js (action 'portal' fusionnée depuis stripe-portal.js,
  // cf. CLAUDE.md).
  //
  // tentative_id (colonne + contrainte UNIQUE côté examens_blancs) est
  // désormais la clé d'upsert : une soumission finale écrase un abandon déjà
  // écrit pour la même tentative, mais jamais l'inverse (cf. transition
  // ci-dessous). client_key reste une colonne à part pour l'idempotence
  // HTTP, sans fusion avec tentative_id comme cible de conflit.
  // ═══════════════════════════════════════════
  if (action === 'enregistrer') {
    try {
      const { tentative_id, email, prenom, reponses, temps_secondes, abandonne, definitif, client_key } = req.body
      if (!tentative_id) return res.status(400).json({ error: 'Paramètres manquants' })

      const prog = await lireProgression(userId, SUPA_URL, headers, tentative_id)
      // Épreuve : celle de la ligne de progression ; sans ligne (fail-open), celle
      // du corps.
      if ((prog ? prog.epreuve : epreuveDemandee) === 'partie1') return enregistrerPartie1(req, res, userId, prog, SUPA_URL, headers)
      if ((prog ? prog.epreuve : epreuveDemandee) === 'partie2_exo') return enregistrerPartie2Exo(req, res, userId, prog, SUPA_URL, headers)

      // Le temps est calculé côté serveur à partir de heure_fin quand la
      // ligne de progression est disponible — jamais d'après le
      // temps_secondes envoyé par le client. Fail-open sur le temps client
      // si la ligne est absente (échec d'écriture au démarrage, ou tentative
      // remplacée par un "Recommencer" lancé dans un autre onglet).
      let tempsSecondesServeur = temps_secondes || 0
      if (prog && prog.heure_fin) {
        const finMs = new Date(prog.heure_fin).getTime()
        tempsSecondesServeur = Math.max(0, Math.min(DUREE_EXAMEN_S, Math.floor((DUREE_EXAMEN_MS - Math.max(0, finMs - Date.now())) / 1000)))
      }

      if (abandonne) {
        // Transition interdite : un abandon ne doit jamais écraser un
        // résultat déjà terminé (retry tardif du beacon pagehide après une
        // soumission réussie, ou course avec la soumission automatique de
        // 'reprise'). Auparavant appliquée ici par une lecture puis une
        // écriture séparées — non atomique, donc battable par une écriture
        // concurrente entre la lecture et l'écriture, quel que soit l'écart
        // observé entre deux requêtes dans les logs (incident F5+expiration
        // du 22/09/2026, score réel écrasé par un abandon malgré ce garde).
        // La garantie est désormais dans enregistrerExamen() elle-même,
        // portée par le WHERE de l'écriture, pas par une lecture préalable.
        const result = await enregistrerExamen({
          user_id: userId, email: email || '', prenom: prenom || '',
          score: 0, total: 20, scores_themes: {}, questions_ratees: [],
          questions_posees: Array.isArray(reponses) ? reponses.map(r => r.id) : [],
          temps_secondes: tempsSecondesServeur, client_key, tentative_id, abandonne: true
        })
        if (result.error) {
          console.error('[enregistrer] abandon échoué:', result.error)
          return res.status(500).json({ error: result.error })
        }

        // Abandon explicite et confirmé (retourAccueil()/logout(), après le
        // confirm() qui prévient l'élève qu'il perd sa progression) : la
        // tentative est définitivement close, la ligne de progression est
        // supprimée — cohérent avec le message déjà affiché, écran d'intro à
        // la prochaine visite. Un abandon incertain (pagehide : F5, onglet
        // fermé, crash) la CONSERVE, pour que la reprise reste possible.
        if (definitif) await supprimerProgression(userId, tentative_id, SUPA_URL, headers)

        return res.status(200).json({ success: true, score: 0, total: 20 })
      }

      if (!reponses || !Array.isArray(reponses)) return res.status(400).json({ error: 'Réponses manquantes' })

      // Soumission au-delà de heure_fin + MARGE_GRACE_S : seules comptent les
      // réponses déjà stockées dans examens_progression (que 'progression'
      // refuse de modifier après cette limite), jamais celles du corps. Dans la
      // marge, ou sans ligne de progression (fail-open, comme pour le temps),
      // le corps est pris tel quel.
      const apresLimite = !!(prog && prog.heure_fin && Date.now() > limiteReponsesMs(prog.heure_fin))
      const reponsesSoumises = apresLimite ? (Array.isArray(prog.reponses) ? prog.reponses : []) : reponses
      if (apresLimite) console.log('[enregistrer] soumission après heure_fin + marge : réponses stockées seules, tentative_id=' + tentative_id)

      // Écarte les ids absents de question_ids (tentative falsifiée) et les
      // doublons — garde la première occurrence (répéter l'id d'une question
      // facile pour gonfler le score). Fail-open (reponses non filtrées) si
      // la ligne de progression est absente : même compromis que pour le
      // temps ci-dessus.
      const reponsesValides = prog && Array.isArray(prog.question_ids)
        ? filtrerReponsesValides(reponsesSoumises, prog.question_ids)
        : reponsesSoumises

      const { nbOk, themes, questionsRatees, correction } = await corrigerExamen({ reponses: reponsesValides, supabaseUrl: SUPA_URL, headers })

      const result = await enregistrerExamen({
        user_id: userId, email: email || '', prenom: prenom || '',
        score: nbOk, total: 20, scores_themes: themes, questions_ratees: questionsRatees,
        questions_posees: reponsesValides.map(r => r.id),
        temps_secondes: tempsSecondesServeur, client_key, tentative_id, abandonne: false
      })
      if (result.error) {
        console.error('[enregistrer] soumission finale échouée:', result.error)
        return res.status(500).json({ error: result.error })
      }

      // Suppression uniquement à la soumission finale réussie — jamais sur
      // abandon (cf. ci-dessus).
      await supprimerProgression(userId, tentative_id, SUPA_URL, headers)

      return res.status(200).json({ success: true, score: nbOk, total: 20, correction, themes, questionsRatees, temps_secondes: tempsSecondesServeur, ...(apresLimite ? { hors_delai: true } : {}) })
    } catch (e) {
      console.error('[enregistrer] échec inattendu:', e.message)
      return res.status(500).json({ error: e.message })
    }
  }
}

// Verrou de l'examen : true = refuser. Avant la bascule (et sans simulation en
// aperçu) : aucune lecture, aucun coût. Après : lecture du profil de l'élève
// (clé service). Sans ligne profils : seul le compte prof est exempté (pour
// pouvoir tester), tout autre compte est verrouillé. Lecture en échec :
// FAIL-OPEN avec console.error, conformément à la convention du dépôt (bloquer
// un élève Accompagné qui paie est pire que laisser passer ponctuellement un
// élève Libre).
async function examenVerrouille(userId, accessToken, simulerBascule, supaUrl, serviceKey, headers) {
  if (!apresBascule(new Date(), simulerBascule)) return false
  try {
    const r = await fetch(`${supaUrl}/rest/v1/profils?user_id=eq.${userId}&select=plan_actif,cours_particuliers_actif,acces_offert_jusqu&limit=1`, { headers })
    if (!r.ok) throw new Error('statut ' + r.status)
    const lignes = await r.json()
    if (!Array.isArray(lignes)) throw new Error('réponse inattendue')
    if (lignes.length === 0) return (await verifierProf(accessToken, supaUrl, serviceKey)) !== 'ok'
    return estVerrouille(lignes[0], { simulerBascule })
  } catch (e) {
    console.error('[examen][offre] lecture du profil impossible, accès laissé (fail-open) :', e.message)
    return false
  }
}

// verifierToken est désormais partagé — cf. lib/auth-token.js (docs/TODO.md,
// item 27 : même besoin apparu sur api/quiz-resultat.js et
// api/email.js/recap-journalier-user).

// Colonnes réelles de examen_questions (information_schema, vérifié le
// 21/09/2026) : id, numero, theme, question, opts, answer, explication,
// annee, partie, chapitre, figure, figure_url. Pas de colonne "tableau".
//
// Liste UNIQUE utilisée par 'demarrer' (fetch par partie) ET 'reprise'
// (fetch par question_ids) : deux listes tenues à la main avaient fini par
// diverger — c'est exactement l'origine du 500 constaté sur F5 (colonne
// "tableau" demandée explicitement par 'reprise' seule, jamais par
// 'demarrer' qui utilisait select=*, donc jamais vérifiée par ce chemin-là).
// N'inclut jamais answer/explication (réponse correcte, jamais envoyée
// avant la fin de l'examen) ni numero/annee/figure_url (colonnes réelles
// mais non consommées par mapperQuestionPourClient).
const COLONNES_QUESTION_CLIENT = 'id,question,opts,theme,chapitre,partie,figure'

// Forme envoyée au client : jamais answer/explication avant la fin de
// l'examen. Partagée par 'demarrer' et 'reprise' pour rester identique dans
// les deux cas — mêmes noms de champs que ceux attendus par renderExamen()
// côté client (examen.html).
function mapperQuestionPourClient(q) {
  return {
    id: q.id,
    q: q.question,
    opts: typeof q.opts === 'string' ? JSON.parse(q.opts) : q.opts,
    theme: q.theme,
    chapitre: q.chapitre,
    partie: q.partie,
    figure: q.figure ? (typeof q.figure === 'string' ? JSON.parse(q.figure) : q.figure) : null,
    // Aucune colonne "tableau" dans examen_questions (cf. ci-dessus) :
    // toujours null, comme c'était déjà le cas de fait via demarrer avant
    // ce correctif (select=* n'exposait jamais une colonne qui n'existe
    // pas). Champ conservé dans la forme renvoyée : renderTableau(q.tableau)
    // côté client l'attend, null y est un no-op sans effet visible.
    tableau: null
  }
}

// Écarte les ids absents de questionIds et les doublons (garde la première
// occurrence) — défense contre une tentative de gonfler le score en
// répétant l'id d'une question facile dans les réponses soumises.
function filtrerReponsesValides(reponses, questionIds) {
  if (!Array.isArray(questionIds)) return reponses
  const valides = new Set(questionIds)
  const vues = new Set()
  return reponses.filter(function (r) {
    if (!valides.has(r.id) || vues.has(r.id)) return false
    vues.add(r.id)
    return true
  })
}

// Instant (ms) au-delà duquel plus aucune réponse n'est acceptée : heure_fin +
// marge de grâce. NaN si heure_fin est illisible, ce qui rend toute comparaison
// fausse : un échec de lecture n'applique jamais l'échéance (fail-open).
function limiteReponsesMs(heureFin) {
  return dateUTCms(heureFin) + MARGE_GRACE_MS
}

// Date lue comme UTC même si la colonne n'a pas de fuseau (« 2026-11-21T10:00:00.123 »
// sans Z ni décalage) : sans cela, new Date() la prendrait pour une heure locale.
function dateUTCms(valeur) {
  const t = typeof valeur === 'string' && /T/.test(valeur) && !/(Z|[+-]\d{2}(:?\d{2})?)$/.test(valeur) ? valeur + 'Z' : valeur
  return new Date(t).getTime()
}

// Durée à enregistrer pour une soumission automatique de 'reprise' : du début
// (heure_fin − durée) à la dernière activité (examens_progression.updated_at,
// écrit par 'demarrer' puis par chaque 'progression'), bornée à 0–40:00.
// Date de dernière activité illisible ou absente : 40:00 comme avant.
function dureeJusquaDerniereActivite(prog, dureeS = DUREE_EXAMEN_S) {
  const fin = dateUTCms(prog.heure_fin)
  const activite = dateUTCms(prog.updated_at)
  if (!Number.isFinite(fin) || !Number.isFinite(activite)) return dureeS
  return Math.max(0, Math.min(dureeS, Math.floor((activite - (fin - dureeS * 1000)) / 1000)))
}

function journaliserEchecProgression(operation, statut, corps) {
  console.error('[examens_progression]', operation, statut, corps)
}

async function lireProgression(userId, SUPA_URL, headers, tentativeId) {
  try {
    let url = `${SUPA_URL}/rest/v1/examens_progression?user_id=eq.${userId}`
    if (tentativeId) url += `&tentative_id=eq.${tentativeId}`
    url += '&select=*'
    const r = await fetch(url, { headers })
    if (!r.ok) { journaliserEchecProgression('lecture', r.status, await r.text()); return null }
    const data = await r.json()
    return Array.isArray(data) && data.length > 0 ? data[0] : null
  } catch (e) {
    journaliserEchecProgression('lecture', null, e.message)
    return null
  }
}

async function supprimerProgression(userId, tentativeId, SUPA_URL, headers) {
  try {
    const r = await fetch(`${SUPA_URL}/rest/v1/examens_progression?user_id=eq.${userId}&tentative_id=eq.${tentativeId}`, {
      method: 'DELETE',
      headers: { ...headers, 'Prefer': 'return=minimal' }
    })
    if (!r.ok) journaliserEchecProgression('suppression', r.status, await r.text())
  } catch (e) {
    journaliserEchecProgression('suppression', null, e.message)
  }
}

async function enregistrerExamen({ user_id, email, prenom, score, total, scores_themes, questions_ratees, questions_posees, temps_secondes, client_key, tentative_id, abandonne, epreuve }) {
  try {
    const SUPABASE_URL = 'https://vkkgadwqumqqwpaayjac.supabase.co'
    const SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY
    const headersEcriture = { 'apikey': SERVICE_KEY, 'Authorization': `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' }

    // Gate comptes orphelins + email_parent : voir lib/auth-eleve.js,
    // partagé avec api/quiz-resultat.js.
    const gate = await verifierGateEleve(user_id, SUPABASE_URL, SERVICE_KEY)
    if (!gate.ok) return { error: 'Compte sans profil élève.' }

    // abandonne est TOUJOURS envoyé explicitement dans le corps (jamais
    // omis) : PostgREST, sur un merge/patch, ne touche que les colonnes
    // présentes dans le payload — l'omettre laisserait un abandonne
    // antérieur inchangé.
    const corps = {
      user_id, email: email || '', prenom: prenom || '', email_parent: gate.email_parent,
      score, total, temps_secondes,
      scores_themes, questions_ratees, questions_posees,
      client_key: client_key || null,
      tentative_id: tentative_id || null,
      abandonne: !!abandonne,
      epreuve: ['partie1', 'partie2_exo', 'partie2'].includes(epreuve) ? epreuve : 'complet'
    }

    if (abandonne) {
      // Transition interdite (jamais terminé → abandon) garantie par le
      // WHERE d'une écriture atomique côté base — PAS par une lecture puis
      // une écriture séparées (ancien garde, retiré : lireExamenParTentative
      // + vérification applicative, battable par toute écriture concurrente
      // entre la lecture et l'écriture, quel que soit l'écart de temps
      // observé entre deux requêtes — incident F5+expiration du 22/09/2026).
      //
      // 1. PATCH filtré sur abandonne=eq.true : ne modifie la ligne QUE si
      // elle existe déjà ET est elle-même un abandon (rejoue un F5 après un
      // F5) — Postgres évalue le WHERE et écrit en une seule opération, il
      // n'existe aucune fenêtre entre "lire" et "écrire" à l'intérieur de
      // cette seule requête.
      const rPatch = await fetch(`${SUPABASE_URL}/rest/v1/examens_blancs?tentative_id=eq.${tentative_id}&abandonne=eq.true`, {
        method: 'PATCH',
        headers: { ...headersEcriture, 'Prefer': 'return=representation' },
        body: JSON.stringify(corps)
      })
      if (!rPatch.ok) return { error: await rPatch.text() }
      const patched = await rPatch.json()
      if (Array.isArray(patched) && patched.length > 0) return { success: true }

      // 2. Rien modifié par le PATCH : soit la ligne n'existe pas encore,
      // soit elle est déjà terminée (abandonne=false) — un INSERT
      // ignore-duplicates est sûr dans les deux cas : crée la ligne si
      // absente, ne touche RIEN si elle existe déjà, quelle que soit sa
      // valeur d'abandonne (si c'était un abandon, le PATCH l'aurait déjà
      // pris ; si c'est un résultat réel, ignore-duplicates ne l'écrase
      // jamais — contrairement à merge-duplicates).
      const rInsert = await fetch(`${SUPABASE_URL}/rest/v1/examens_blancs?on_conflict=tentative_id`, {
        method: 'POST',
        headers: { ...headersEcriture, 'Prefer': 'return=minimal,resolution=ignore-duplicates' },
        body: JSON.stringify(corps)
      })
      if (!rInsert.ok) return { error: await rInsert.text() }
      return { success: true }
    }

    // Soumission finale (abandonne=false) : toujours autorisée à écraser un
    // éventuel abandon de la même tentative, jamais l'inverse (cf.
    // ci-dessus) — merge-duplicates reste correct ici sans garde
    // supplémentaire, une soumission finale gagne toujours.
    const res = await fetch(`${SUPABASE_URL}/rest/v1/examens_blancs?on_conflict=tentative_id`, {
      method: 'POST',
      headers: { ...headersEcriture, 'Prefer': 'return=minimal,resolution=merge-duplicates' },
      body: JSON.stringify(corps)
    })
    if (!res.ok) return { error: await res.text() }
    return { success: true }
  } catch (e) {
    return { error: e.message }
  }
}

// ═══════════════════════════════════════════════════════════════
// MÉMOIRE DES QUESTIONS VUES (source = 'examen')
// ═══════════════════════════════════════════════════════════════
// Socle commun (contexte élève, lecture, purge, marquage, étanchéité des
// erreurs) dans lib/questions-vues.js. Ce qui suit est propre à l'examen.
//
// SEUIL_REBOUCLE vaut 6 et non 5 : le découpage en tiers du tirage ne rend
// 5 questions qu'à partir d'un pool de 6 (à 5, floor(5/3)=1 donne 1+1+1=3).
// Tirer dans un pool filtré descendu à 5 produirait un examen à 17 questions
// noté sur 20 — le 20 est codé en dur dans examen.html (total des insert
// examens_blancs, pourcentage de l'email parent, libellés). Le seuil à 6
// garantit qu'on ne tire jamais dans un ensemble incapable de rendre un
// tirage complet. NE PAS l'aligner sur les 5 de api/generer.js « par
// cohérence » : ce sont deux contraintes différentes.
//
// Une partie qui compte nativement moins de 6 questions est laissée
// entièrement de côté : ni lue, ni purgée, ni marquée. Son tirage incomplet
// est un défaut préexistant que le filtrage ne doit ni aggraver ni masquer,
// et ne pas la marquer évite des lignes que rien ne viendrait jamais
// nettoyer, puisque cette partie ne reboucle pas.
//
// Trois requêtes au maximum, quel que soit le nombre de parties concernées :
// une lecture groupée, une purge groupée (bornée aux ids des seules parties
// en reboucle), un marquage groupé des questions servies.

const SEUIL_REBOUCLE = 6

// Source liée une seule fois pour tout le fichier — voir lib/questions-vues.js.
const vues = memoireQuestionsVues('examen')

// ═══════════════════════════════════════════════════════════════
// EXAMEN BLANC TYPE BREVET — PARTIE 1 (automatismes, 20 minutes)
// ═══════════════════════════════════════════════════════════════
// Décisions de CM des 14 et 15/12/2026 : 9 questions tirées dans
// examen_p1_questions (4 calcul, 2 géométrie, 3 autres, une par famille),
// réponses saisies (jamais de QCM), correction en tout ou rien par le serveur,
// nombre de bonnes réponses (aucune note sur 6 : décision du 15/12/2026, comme
// le quiz, seulement des faits). Tirage, normalisation et correction : lib/examen-partie1.js.
// Mêmes garanties que l'examen complet : échéance imposée par le serveur
// (heure_fin, marge de grâce), reprise, transition abandon → terminé interdite.
//
// Statut des questions : un élève ne reçoit que les questions 'actif' ; le
// compte prof reçoit aussi les 'brouillon', pour tester en préversion avant la
// bascule sans rien montrer aux élèves.

const vuesP1 = memoireQuestionsVues('examen_p1')

// Colonnes envoyables au client : jamais reponse ni explication.
const COLONNES_P1_CLIENT = 'id,famille,bloc,format,enonce,consigne,donnees,figure,figure_url,etapes'

async function demarrerPartie1(req, res, userId, SUPA_URL, SUPA_KEY, headers) {
  try {
    const prof = (await verifierProf(req.body.access_token, SUPA_URL, SUPA_KEY)) === 'ok'
    const filtreStatut = prof ? 'statut=in.(actif,brouillon)' : 'statut=eq.actif'
    const r = await fetch(`${SUPA_URL}/rest/v1/examen_p1_questions?${filtreStatut}&select=${COLONNES_P1_CLIENT}`, { headers })
    if (!r.ok) {
      console.error('[demarrer][partie1] lecture examen_p1_questions refusée:', r.status, await r.text())
      return res.status(500).json({ error: 'Lecture des questions échouée' })
    }
    const pool = await r.json()
    if (!Array.isArray(pool)) return res.status(500).json({ error: 'Réponse inattendue' })

    // Mémoire des questions vues (source 'examen_p1'), reboucle par famille.
    // Fail-open : une panne donne un tirage non filtré, jamais un examen refusé.
    const diag = { actif: false, raison: 'anonyme' }
    const contexte = contexteEleve(req.body.access_token)
    const ctx = contexte.ctx
    let dejaVues = new Set()
    if (!ctx) {
      diag.raison = contexte.raison
    } else {
      try {
        dejaVues = await vuesP1.lire(ctx, pool.map(q => q.id))
        diag.actif = true
        diag.raison = 'applique'
      } catch (e) {
        diag.raison = 'non_filtre'
        noterEchec(diag, e)
        journaliserEchec('[partie1] lecture impossible, tirage non filtré', e)
      }
    }

    const { questions, idsAPurger, etatsFamilles } = tirerPartie1(pool, dejaVues)
    if (questions.length < 9) {
      console.error('[demarrer][partie1] banque insuffisante :', questions.length, 'questions tirées sur 9, pool =', pool.length)
      return res.status(503).json({ success: false, code: 'banque_insuffisante', error: "L'examen blanc type Brevet n'est pas encore disponible. Réessaie plus tard." })
    }
    if (diag.actif) diag.familles = etatsFamilles

    // Ordre imposé : purge → (tirage déjà fait) → marquage. Une purge ratée
    // n'empêche pas l'examen ; on ne marque pas, pour ne rien créer qu'une
    // purge future ne viendrait nettoyer.
    if (ctx && diag.actif) {
      try {
        if (idsAPurger.length > 0) await vuesP1.purger(ctx, idsAPurger)
        await vuesP1.marquer(ctx, questions.map(q => q.id))
        diag.marquees = questions.length
      } catch (e) {
        noterEchec(diag, e)
        journaliserEchec('[partie1] purge ou marquage impossible', e)
      }
    }

    const tentativeId = crypto.randomUUID()
    const heureFin = new Date(Date.now() + DUREE_P1_MS).toISOString()
    try {
      const rProg = await fetch(`${SUPA_URL}/rest/v1/examens_progression?on_conflict=user_id`, {
        method: 'POST',
        headers: { ...headers, 'Prefer': 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          user_id: userId,
          tentative_id: tentativeId,
          epreuve: 'partie1',
          question_ids: questions.map(q => q.id),
          reponses: [],
          heure_fin: heureFin,
          updated_at: new Date().toISOString()
        })
      })
      if (!rProg.ok) console.error('[examens_progression][partie1] écriture demarrer refusée:', rProg.status, await rProg.text())
    } catch (e) {
      console.error('[examens_progression][partie1] écriture demarrer échouée:', e.message)
    }

    return res.status(200).json({
      success: true, epreuve: 'partie1',
      questions: questions.map(questionPourClient), total: questions.length,
      vues: diag, tentative_id: tentativeId, heure_fin: heureFin,
      duree_s: DUREE_P1_S, maintenant_serveur: Date.now()
    })
  } catch (e) {
    console.error('[demarrer][partie1] échec inattendu:', e.message)
    return res.status(500).json({ error: 'Démarrage impossible' })
  }
}

// Lignes complètes (avec reponse et explication), pour la correction seulement.
async function lireQuestionsP1Completes(ids, SUPA_URL, headers) {
  if (!ids.length) return []
  const r = await fetch(`${SUPA_URL}/rest/v1/examen_p1_questions?id=in.(${ids.join(',')})&select=*`, { headers })
  if (!r.ok) {
    console.error('[partie1] lecture des questions complètes refusée:', r.status, await r.text())
    throw new Error('Lecture des questions échouée')
  }
  const data = await r.json()
  if (!Array.isArray(data)) throw new Error('Réponse inattendue')
  return data
}

// Correction de toutes les questions servies : une question sans réponse est
// comptée fausse, et sa correction est renvoyée quand même (l'élève voit la
// bonne réponse et l'explication).
async function corrigerTentativeP1(reponsesValides, questionIds, SUPA_URL, headers) {
  const ids = Array.isArray(questionIds) && questionIds.length ? questionIds : reponsesValides.map(r => r.id)
  const parId = {}
  reponsesValides.forEach(r => { parId[r.id] = r.reponse })
  const toutes = ids.map(id => ({ id, reponse: parId[id] === undefined ? null : parId[id] }))
  const questions = await lireQuestionsP1Completes(ids, SUPA_URL, headers)
  return { ...corrigerPartie1(toutes, questions), total: ids.length }
}

async function reprisePartie1(req, res, userId, prog, SUPA_URL, headers) {
  try {
    const questionIds = Array.isArray(prog.question_ids) ? prog.question_ids : []
    if (questionIds.length === 0) {
      console.error('[reprise][partie1] question_ids vide pour la tentative', prog.tentative_id)
      return res.status(200).json({ success: true, encours: false })
    }
    const rq = await fetch(`${SUPA_URL}/rest/v1/examen_p1_questions?id=in.(${questionIds.join(',')})&select=${COLONNES_P1_CLIENT}`, { headers })
    if (!rq.ok) {
      console.error('[reprise][partie1] lecture refusée:', rq.status, await rq.text())
      return res.status(500).json({ error: 'Lecture des questions échouée' })
    }
    const data = await rq.json()
    if (!Array.isArray(data)) return res.status(500).json({ error: 'Réponse inattendue' })
    const qMap = {}
    data.forEach(q => { qMap[q.id] = q })
    // Ordre exact de question_ids : jamais re-mélangé à la reprise.
    const questions = questionIds.map(id => qMap[id]).filter(Boolean).map(questionPourClient)
    const reponsesStockees = Array.isArray(prog.reponses) ? prog.reponses : []

    if (Date.now() >= dateUTCms(prog.heure_fin)) {
      // Temps écoulé pendant l'absence : soumission automatique des réponses
      // déjà enregistrées.
      const reponsesValides = filtrerReponsesValides(reponsesStockees, questionIds)
      const c = await corrigerTentativeP1(reponsesValides, questionIds, SUPA_URL, headers)
      const tempsAuto = dureeJusquaDerniereActivite(prog, DUREE_P1_S)
      const result = await enregistrerExamen({
        user_id: userId, email: req.body.email || '', prenom: req.body.prenom || '',
        score: c.nbOk, total: c.total, scores_themes: c.familles, questions_ratees: c.questionsRatees,
        questions_posees: questionIds, temps_secondes: tempsAuto,
        tentative_id: prog.tentative_id, abandonne: false, epreuve: 'partie1'
      })
      if (result.error) {
        console.error('[reprise][partie1] soumission automatique échouée:', result.error)
        return res.status(500).json({ error: 'Enregistrement échoué' })
      }
      await supprimerProgression(userId, prog.tentative_id, SUPA_URL, headers)
      return res.status(200).json({
        success: true, encours: true, soumisAuto: true, epreuve: 'partie1',
        questions, reponses: reponsesStockees,
        score: c.nbOk, total: c.total,
        correction: c.correction, familles: c.familles, temps_secondes: tempsAuto,
        duree_s: DUREE_P1_S, maintenant_serveur: Date.now()
      })
    }

    return res.status(200).json({
      success: true, encours: true, epreuve: 'partie1',
      questions, reponses: reponsesStockees, total: questionIds.length,
      heure_fin: prog.heure_fin, tentative_id: prog.tentative_id,
      duree_s: DUREE_P1_S, maintenant_serveur: Date.now()
    })
  } catch (e) {
    console.error('[reprise][partie1] échec inattendu:', e.message)
    return res.status(500).json({ error: 'Reprise impossible' })
  }
}

async function enregistrerPartie1(req, res, userId, prog, SUPA_URL, headers) {
  try {
    const { tentative_id, email, prenom, reponses, temps_secondes, abandonne, definitif, client_key } = req.body
    const questionIds = prog && Array.isArray(prog.question_ids) ? prog.question_ids : null

    // Temps calculé par le serveur depuis heure_fin, borné à 20:00 ; temps du
    // client seulement sans ligne de progression (fail-open).
    let tempsServeur = Number.isFinite(temps_secondes) ? Math.max(0, Math.min(DUREE_P1_S, Math.floor(temps_secondes))) : 0
    if (prog && prog.heure_fin) {
      const finMs = dateUTCms(prog.heure_fin)
      tempsServeur = Math.max(0, Math.min(DUREE_P1_S, Math.floor((DUREE_P1_MS - Math.max(0, finMs - Date.now())) / 1000)))
    }

    if (abandonne) {
      const total = questionIds ? questionIds.length : 9
      const result = await enregistrerExamen({
        user_id: userId, email: email || '', prenom: prenom || '',
        score: 0, total, scores_themes: {}, questions_ratees: [],
        questions_posees: questionIds || (Array.isArray(reponses) ? reponses.map(r => r.id) : []),
        temps_secondes: tempsServeur, client_key, tentative_id, abandonne: true, epreuve: 'partie1'
      })
      if (result.error) {
        console.error('[enregistrer][partie1] abandon échoué:', result.error)
        return res.status(500).json({ error: 'Enregistrement échoué' })
      }
      if (definitif) await supprimerProgression(userId, tentative_id, SUPA_URL, headers)
      return res.status(200).json({ success: true, score: 0, total })
    }

    if (!Array.isArray(reponses)) return res.status(400).json({ error: 'Réponses manquantes' })

    // Après heure_fin + marge : seules les réponses déjà stockées comptent.
    const apresLimite = !!(prog && prog.heure_fin && Date.now() > limiteReponsesMs(prog.heure_fin))
    const soumises = apresLimite ? (Array.isArray(prog.reponses) ? prog.reponses : []) : reponses
    const reponsesValides = questionIds ? filtrerReponsesValides(soumises, questionIds) : filtrerReponsesValides(soumises, soumises.map(r => r.id))

    const c = await corrigerTentativeP1(reponsesValides, questionIds, SUPA_URL, headers)
    const result = await enregistrerExamen({
      user_id: userId, email: email || '', prenom: prenom || '',
      score: c.nbOk, total: c.total, scores_themes: c.familles, questions_ratees: c.questionsRatees,
      questions_posees: questionIds || reponsesValides.map(r => r.id),
      temps_secondes: tempsServeur, client_key, tentative_id, abandonne: false, epreuve: 'partie1'
    })
    if (result.error) {
      console.error('[enregistrer][partie1] soumission finale échouée:', result.error)
      return res.status(500).json({ error: 'Enregistrement échoué' })
    }
    await supprimerProgression(userId, tentative_id, SUPA_URL, headers)

    return res.status(200).json({
      success: true, epreuve: 'partie1',
      score: c.nbOk, total: c.total,
      correction: c.correction, familles: c.familles, temps_secondes: tempsServeur,
      ...(apresLimite ? { hors_delai: true } : {})
    })
  } catch (e) {
    console.error('[enregistrer][partie1] échec inattendu:', e.message)
    return res.status(500).json({ error: 'Enregistrement échoué' })
  }
}

// ═══════════════════════════════════════════════════════════════
// EXAMEN BLANC TYPE BREVET — PARTIE 2, « UN EXERCICE » (epreuve 'partie2_exo')
// ═══════════════════════════════════════════════════════════════
// Décisions de CM des 20-23/12/2026 : un exercice à rédaction à trous tiré
// dans examen_p2_exercices, 35 min conseillées SANS rendu automatique, plafond
// de 1 h (PLAFOND_EXO_S) : au-delà, plus aucune réponse enregistrée et la
// reprise rend l'exercice avec les réponses déjà saisies. Correction par le
// serveur seul (barème B, demi-points), logique pure dans lib/examen-partie2.js.
//
// Réservée au compte prof tant que les écrans ne sont pas prêts (PR 3) : le
// prof reçoit les exercices 'actif' et 'brouillon' et peut choisir un exercice
// par son code (« G7 ») pour les tester un par un.
//
// heure_fin (examens_progression) = départ + plafond : les règles existantes
// (progression refusée après heure_fin + marge, reprise après heure_fin)
// s'appliquent telles quelles. Le départ se déduit : heure_fin − plafond.
// reponses = liste [{ partie, n, valeur }] envoyée par le navigateur.

const vuesP2 = memoireQuestionsVues('examen_p2')
const COLONNES_P2 = 'id,code,theme,sujet,reponses,corrections'

function debutTentativeMs(prog) {
  return dateUTCms(prog.heure_fin) - PLAFOND_EXO_S * 1000
}

async function lireExerciceP2(id, SUPA_URL, headers) {
  const r = await fetch(`${SUPA_URL}/rest/v1/examen_p2_exercices?id=eq.${Number(id)}&select=${COLONNES_P2}`, { headers })
  if (!r.ok) {
    console.error('[partie2] lecture de l\'exercice refusée:', r.status, await r.text())
    throw new Error('Lecture de l\'exercice échouée')
  }
  const data = await r.json()
  if (!Array.isArray(data) || data.length === 0) throw new Error('Exercice introuvable')
  return data[0]
}

async function demarrerPartie2Exo(req, res, userId, SUPA_URL, SUPA_KEY, headers) {
  try {
    const prof = (await verifierProf(req.body.access_token, SUPA_URL, SUPA_KEY)) === 'ok'
    if (!prof) return res.status(403).json({ success: false, code: 'reserve_prof', error: "La Partie 2 n'est pas encore disponible." })

    let url = `${SUPA_URL}/rest/v1/examen_p2_exercices?statut=in.(actif,brouillon)&select=${COLONNES_P2}`
    const code = typeof req.body.code === 'string' && /^[GCFSPV][1-9]$/.test(req.body.code) ? req.body.code : null
    if (code) url += `&code=eq.${code}`
    const r = await fetch(url, { headers })
    if (!r.ok) {
      console.error('[demarrer][partie2] lecture examen_p2_exercices refusée:', r.status, await r.text())
      return res.status(500).json({ error: 'Lecture des exercices échouée' })
    }
    const pool = await r.json()
    if (!Array.isArray(pool)) return res.status(500).json({ error: 'Réponse inattendue' })
    if (pool.length === 0) {
      return res.status(code ? 404 : 503).json({ success: false, code: code ? 'exercice_introuvable' : 'banque_insuffisante', error: code ? 'Exercice introuvable.' : "La Partie 2 n'est pas encore disponible." })
    }

    // Mémoire des exercices vus (source 'examen_p2') : fail-open, comme la Partie 1.
    const diag = { actif: false, raison: 'anonyme' }
    const contexte = contexteEleve(req.body.access_token)
    const ctx = contexte.ctx
    let dejaVus = new Set()
    if (!ctx) diag.raison = contexte.raison
    else if (!code) {
      try {
        dejaVus = await vuesP2.lire(ctx, pool.map(e => e.id))
        diag.actif = true
        diag.raison = 'applique'
      } catch (e) {
        diag.raison = 'non_filtre'
        noterEchec(diag, e)
        journaliserEchec('[partie2] lecture impossible, tirage non filtré', e)
      }
    } else diag.raison = 'choix_prof'
    const { exercice, reboucle } = tirerExercice(pool, dejaVus)
    if (diag.actif) {
      diag.reboucle = reboucle
      try {
        if (reboucle) await vuesP2.purger(ctx, pool.map(e => e.id))
        await vuesP2.marquer(ctx, [exercice.id])
      } catch (e) {
        noterEchec(diag, e)
        journaliserEchec('[partie2] purge ou marquage impossible', e)
      }
    }

    // La ligne de progression est indispensable (reprise, remise) : sans elle,
    // pas de démarrage.
    const tentativeId = crypto.randomUUID()
    const debut = Date.now()
    const heureFin = new Date(debut + PLAFOND_EXO_S * 1000).toISOString()
    const rProg = await fetch(`${SUPA_URL}/rest/v1/examens_progression?on_conflict=user_id`, {
      method: 'POST',
      headers: { ...headers, 'Prefer': 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        user_id: userId, tentative_id: tentativeId, epreuve: 'partie2_exo',
        question_ids: [exercice.id], reponses: [], heure_fin: heureFin, updated_at: new Date().toISOString()
      })
    })
    if (!rProg.ok) {
      console.error('[examens_progression][partie2] écriture demarrer refusée:', rProg.status, await rProg.text())
      return res.status(500).json({ error: 'Démarrage impossible' })
    }

    return res.status(200).json({
      success: true, epreuve: 'partie2_exo',
      exercice: sujetPourClient(exercice, tentativeId), tentative_id: tentativeId, vues: diag,
      heure_debut: new Date(debut).toISOString(), heure_fin: heureFin,
      duree_conseillee_s: DUREE_EXO_S, plafond_s: PLAFOND_EXO_S, maintenant_serveur: Date.now()
    })
  } catch (e) {
    console.error('[demarrer][partie2] échec inattendu:', e.message)
    return res.status(500).json({ error: 'Démarrage impossible' })
  }
}

// Correction + écriture dans examens_blancs. Renvoie { correction, temps } ou { error }.
async function corrigerEtEnregistrerP2(userId, prog, exercice, liste, { email, prenom, client_key }) {
  const resultat = corrigerExercice(exercice, saisiesDepuisListe(liste, exercice))
  const resume = resumePourBase(exercice, resultat)
  const temps = Math.max(0, Math.min(PLAFOND_EXO_S, Math.floor((Date.now() - debutTentativeMs(prog)) / 1000)))
  const ecrit = await enregistrerExamen({
    user_id: userId, email: email || '', prenom: prenom || '',
    score: resultat.points, total: resultat.max,
    scores_themes: resume.scores_themes, questions_ratees: resume.questions_ratees,
    questions_posees: [exercice.id], temps_secondes: temps,
    client_key, tentative_id: prog.tentative_id, abandonne: false, epreuve: 'partie2_exo'
  })
  if (ecrit.error) return { error: ecrit.error }
  return { correction: correctionPourClient(exercice, resultat), temps }
}

async function reprisePartie2Exo(req, res, userId, prog, SUPA_URL, headers) {
  try {
    const id = Array.isArray(prog.question_ids) ? prog.question_ids[0] : null
    if (!id) {
      console.error('[reprise][partie2] question_ids vide pour la tentative', prog.tentative_id)
      return res.status(200).json({ success: true, encours: false })
    }
    const exercice = await lireExerciceP2(id, SUPA_URL, headers)
    const stockees = Array.isArray(prog.reponses) ? prog.reponses : []

    if (Date.now() >= dateUTCms(prog.heure_fin)) {
      // Plafond dépassé pendant l'absence : rendu avec les réponses déjà enregistrées.
      const c = await corrigerEtEnregistrerP2(userId, prog, exercice, stockees, {})
      if (c.error) {
        console.error('[reprise][partie2] soumission automatique échouée:', c.error)
        return res.status(500).json({ error: 'Enregistrement échoué' })
      }
      await supprimerProgression(userId, prog.tentative_id, SUPA_URL, headers)
      return res.status(200).json({
        success: true, encours: true, soumisAuto: true, epreuve: 'partie2_exo',
        tentative_id: prog.tentative_id, exercice: sujetPourClient(exercice, prog.tentative_id),
        reponses: stockees, correction: c.correction, temps_secondes: c.temps
      })
    }
    return res.status(200).json({
      success: true, encours: true, epreuve: 'partie2_exo',
      tentative_id: prog.tentative_id, exercice: sujetPourClient(exercice, prog.tentative_id),
      reponses: stockees, heure_debut: new Date(debutTentativeMs(prog)).toISOString(), heure_fin: prog.heure_fin,
      duree_conseillee_s: DUREE_EXO_S, plafond_s: PLAFOND_EXO_S, maintenant_serveur: Date.now()
    })
  } catch (e) {
    console.error('[reprise][partie2] échec inattendu:', e.message)
    return res.status(500).json({ error: 'Reprise impossible' })
  }
}

async function enregistrerPartie2Exo(req, res, userId, prog, SUPA_URL, headers) {
  try {
    const { tentative_id, email, prenom, reponses, abandonne, definitif, client_key } = req.body
    // Sans ligne de progression, l'exercice servi est inconnu : rien à corriger
    // (déjà rendu, ou tentative remplacée par une autre).
    if (!prog) return res.status(409).json({ success: false, code: 'tentative_introuvable', error: 'Cette tentative est déjà terminée.' })
    const id = Array.isArray(prog.question_ids) ? prog.question_ids[0] : null
    const exercice = await lireExerciceP2(id, SUPA_URL, headers)

    if (abandonne) {
      const temps = Math.max(0, Math.min(PLAFOND_EXO_S, Math.floor((Date.now() - debutTentativeMs(prog)) / 1000)))
      const total = exercice.reponses.parties.length
      const result = await enregistrerExamen({
        user_id: userId, email: email || '', prenom: prenom || '',
        score: 0, total, scores_themes: { code: exercice.code, theme: exercice.theme, parties: [] }, questions_ratees: [],
        questions_posees: [exercice.id], temps_secondes: temps,
        client_key, tentative_id, abandonne: true, epreuve: 'partie2_exo'
      })
      if (result.error) {
        console.error('[enregistrer][partie2] abandon échoué:', result.error)
        return res.status(500).json({ error: 'Enregistrement échoué' })
      }
      if (definitif) await supprimerProgression(userId, tentative_id, SUPA_URL, headers)
      return res.status(200).json({ success: true, score: 0, total })
    }

    if (!Array.isArray(reponses)) return res.status(400).json({ error: 'Réponses manquantes' })
    // Après le plafond + marge : seules les réponses déjà stockées comptent.
    const apresLimite = Date.now() > limiteReponsesMs(prog.heure_fin)
    const liste = apresLimite ? (Array.isArray(prog.reponses) ? prog.reponses : []) : reponses
    const c = await corrigerEtEnregistrerP2(userId, prog, exercice, liste, { email, prenom, client_key })
    if (c.error) {
      console.error('[enregistrer][partie2] remise échouée:', c.error)
      return res.status(500).json({ error: 'Enregistrement échoué' })
    }
    await supprimerProgression(userId, tentative_id, SUPA_URL, headers)
    return res.status(200).json({
      success: true, epreuve: 'partie2_exo', correction: c.correction, temps_secondes: c.temps,
      ...(apresLimite ? { hors_delai: true } : {})
    })
  } catch (e) {
    console.error('[enregistrer][partie2] échec inattendu:', e.message)
    return res.status(500).json({ error: 'Enregistrement échoué' })
  }
}
