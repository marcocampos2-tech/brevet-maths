-- Retour arrière (à n'exécuter que si on abandonne) : supprime la table et rétablit les contraintes d'avant.
-- Échoue (sans rien changer) si une ligne de questions_vues, examens_blancs ou examens_progression utilise déjà une valeur de la Partie 2.
begin;
drop table if exists public.examen_p2_exercices;
alter table public.questions_vues drop constraint if exists questions_vues_source_check;
alter table public.questions_vues add constraint questions_vues_source_check check (source in ('banque','examen','examen_p1'));
alter table public.examens_blancs drop constraint if exists examens_blancs_epreuve_check;
alter table public.examens_blancs add constraint examens_blancs_epreuve_check check (epreuve in ('complet','partie1'));
alter table public.examens_progression drop constraint if exists examens_progression_epreuve_check;
alter table public.examens_progression add constraint examens_progression_epreuve_check check (epreuve in ('complet','partie1'));
commit;
