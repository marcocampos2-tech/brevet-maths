-- Étape 4 : tests de sécurité. Chaque bloc s'exécute SEUL et finit par un rollback.
-- Test 1 — un élève connecté ne lit rien (attendu : 0)
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
select count(*) as lignes_vues_par_un_eleve from public.examen_p2_exercices;
rollback;

-- Test 2 — le prof lit les 28 exercices (attendu : 28)
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"fe4403c8-7a22-49be-8fcd-3fca73326977","role":"authenticated","app_metadata":{"role":"prof"}}';
select count(*) as lignes_vues_par_le_prof from public.examen_p2_exercices;
rollback;

-- Test 3 — anon n'a aucun droit (attendu : erreur « permission denied for table examen_p2_exercices »)
begin;
set local role anon;
select count(*) from public.examen_p2_exercices;
rollback;
