-- Examen blanc type Brevet, Partie 1 — correction n°1 (15/12/2026, validée par CM)
-- 1. Variable 𝑥 en italique (U+1D465) dans trois explications de la famille EQ,
--    comme dans les énoncés (règle de la maquette : jamais « x » droit, qui se
--    confond avec le signe ×).
-- 2. Question TRANSF de la translation : l'étiquette du point N, placé sur le
--    bord droit du quadrillage, était coupée ; elle passe à gauche du point
--    (« lab »: "haut_gauche", option prévue par js/figure-grille.js).
-- Une seule requête : refuse de s'exécuter (et ne change rien) si l'état de
-- départ n'est pas exactement celui de l'insertion du 15/12/2026.
-- Exécution : coller ce bloc seul, puis lancer db/examen-p1-correction-1.controle.sql.
do $$
declare
  n integer;
  empreinte text;
begin
  select md5(string_agg(md5(famille||'¦'||bloc||'¦'||format||'¦'||enonce||'¦'||coalesce(consigne,'')||'¦'||donnees::text||'¦'||coalesce(figure::text,'')||'¦'||coalesce(figure_url,'')||'¦'||reponse::text||'¦'||etapes||'¦'||explication), ',' order by md5(famille||'¦'||bloc||'¦'||format||'¦'||enonce||'¦'||coalesce(consigne,'')||'¦'||donnees::text||'¦'||coalesce(figure::text,'')||'¦'||coalesce(figure_url,'')||'¦'||reponse::text||'¦'||etapes||'¦'||explication) collate "C"))
    into empreinte from public.examen_p1_questions;
  if empreinte is distinct from 'dcb67fba7cdea437053dd0a9e7fa06cd' then
    raise exception 'État de départ inattendu (empreinte %), rien n''est modifié', empreinte;
  end if;

  update public.examen_p1_questions
     set explication = replace(explication, chr(10) || 'x = −28 ÷ 7', chr(10) || '𝑥 = −28 ÷ 7')
   where famille = 'EQ' and enonce = 'Résous l’équation 7𝑥 + 5 = −23.';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'EQ 7𝑥 + 5 = −23 : % ligne(s) au lieu de 1', n; end if;

  update public.examen_p1_questions
     set explication = replace(explication, chr(10) || 'x = 18 ÷ 6', chr(10) || '𝑥 = 18 ÷ 6')
   where famille = 'EQ' and enonce = 'Résous l’équation 6𝑥 − 7 = 11.';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'EQ 6𝑥 − 7 = 11 : % ligne(s) au lieu de 1', n; end if;

  update public.examen_p1_questions
     set explication = replace(explication, chr(10) || 'x − 2 = 0 donne', chr(10) || '𝑥 − 2 = 0 donne')
   where famille = 'EQ' and enonce = 'Résous l’équation (𝑥 − 2)(𝑥 + 5) = 0.';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'EQ (𝑥 − 2)(𝑥 + 5) = 0 : % ligne(s) au lieu de 1', n; end if;

  update public.examen_p1_questions
     set figure = jsonb_set(figure, '{points,1,lab}', '"haut_gauche"')
   where famille = 'TRANSF' and figure->'points'->1->>'nom' = 'N' and figure->'points'->1->'pos' = '[12, 3]'::jsonb;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'TRANSF point N : % ligne(s) au lieu de 1', n; end if;
end $$;
