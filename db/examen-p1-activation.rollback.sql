-- Retour arrière de db/examen-p1-activation.sql : les 79 questions repassent en
-- brouillon (réservées au compte prof). À exécuter seulement APRÈS avoir remis
-- P1_POUR_TOUS à false en production, sinon les élèves tombent sur « banque
-- insuffisante ». Le contenu des questions n'est pas touché.
update public.examen_p1_questions set statut = 'brouillon' where statut = 'actif';
