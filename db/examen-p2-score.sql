-- Partie 2 : demi-points (barème B, 5,5 / 7). examens_blancs.score passe d'entier à décimal.
-- Exécuté par CM le 23/12/2026, après vérification qu'aucune vue ni fonction ne dépend de la colonne.
-- Contrôle fait : numeric(5,1), 10 lignes avant et après, aucun ancien score à virgule.
alter table public.examens_blancs alter column score type numeric(5,1);

-- Retour arrière (seulement si aucune ligne n'a de demi-point) :
-- alter table public.examens_blancs alter column score type integer using score::integer;
