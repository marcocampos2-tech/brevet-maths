-- Retour arrière (à n'exécuter que si on abandonne) : supprime la table et rétablit les contraintes d'origine
begin;
drop table if exists public.examen_p1_questions;
alter table public.questions_vues drop constraint if exists questions_vues_source_check;
alter table public.questions_vues add constraint questions_vues_source_check check (source in ('banque','examen'));
alter table public.examens_blancs drop constraint if exists examens_blancs_epreuve_check;
alter table public.examens_blancs drop column if exists epreuve;
alter table public.examens_progression drop constraint if exists examens_progression_epreuve_check;
alter table public.examens_progression drop column if exists epreuve;
commit;
