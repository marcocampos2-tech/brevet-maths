-- Examen blanc type Brevet, Partie 1 — correction n°1 (15/12/2026, validée par CM)
-- 1. Explications réécrites (validées par CM le 15/12/2026, après un test sur
--    téléphone : « la réponse d'algo doit être plus claire, pas trop serré pour
--    l'algèbre ») : une étape par ligne pour 6 scripts (ALGO, le script suivi
--    tour par tour, avec une vérification pour celui du 37) et 4 questions
--    d'algèbre (LITT, EQ) ; variable 𝑥 en italique (U+1D465) dans les
--    explications de 7𝑥 + 5 = −23 et 6𝑥 − 7 = 11 (jamais « x » droit, qui se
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
     set explication = replace($n$On multiplie 3 par chaque terme de la parenthèse :§NL§3 × 2𝑥 = 6𝑥§NL§3 × (−5) = −15§NL§Donc 3(2𝑥 − 5) = 6𝑥 − 15.§NL§Attention : on multiplie aussi le deuxième terme, 3(2𝑥 − 5) ne fait pas 6𝑥 − 5.$n$, '§NL§', chr(10))
   where famille = 'LITT' and enonce = $e$Développe 3(2𝑥 − 5). Complète chaque trou.$e$ and explication = replace($o$On multiplie 3 par chaque terme de la parenthèse.§NL§3 × 2𝑥 = 6𝑥 et 3 × (−5) = −15.§NL§Donc 3(2𝑥 − 5) = 6𝑥 − 15.§NL§Attention : on multiplie aussi le deuxième terme, 3(2𝑥 − 5) ne fait pas 6𝑥 − 5.$o$, '§NL§', chr(10));
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Explication LITT : % ligne(s) au lieu de 1', n; end if;

  update public.examen_p1_questions
     set explication = replace($n$On multiplie chaque terme de la 1re parenthèse par chaque terme de la 2e :§NL§𝑥 × 𝑥 = 𝑥²§NL§𝑥 × (−5) = −5𝑥§NL§3 × 𝑥 = 3𝑥§NL§3 × (−5) = −15§NL§On réduit les termes en 𝑥 : −5𝑥 + 3𝑥 = −2𝑥.§NL§Donc (𝑥 + 3)(𝑥 − 5) = 𝑥² − 2𝑥 − 15.§NL§Attention : 3 × (−5) donne −15, pas −2.$n$, '§NL§', chr(10))
   where famille = 'LITT' and enonce = $e$Développe et réduis (𝑥 + 3)(𝑥 − 5). Complète chaque trou.$e$ and explication = replace($o$𝑥 × 𝑥 = 𝑥², 𝑥 × (−5) = −5𝑥, 3 × 𝑥 = 3𝑥, 3 × (−5) = −15.§NL§On réduit : −5𝑥 + 3𝑥 = −2𝑥.§NL§Donc (𝑥 + 3)(𝑥 − 5) = 𝑥² − 2𝑥 − 15.§NL§Attention : 3 × (−5) donne −15, pas −2.$o$, '§NL§', chr(10));
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Explication LITT : % ligne(s) au lieu de 1', n; end if;

  update public.examen_p1_questions
     set explication = replace($n$Un produit est nul si l'un de ses facteurs est nul.§NL§𝑥 − 2 = 0 donne 𝑥 = 2.§NL§𝑥 + 5 = 0 donne 𝑥 = −5.§NL§Attention : la deuxième solution est −5, pas 5.$n$, '§NL§', chr(10))
   where famille = 'EQ' and enonce = $e$Résous l’équation (𝑥 − 2)(𝑥 + 5) = 0.$e$ and explication = replace($o$Un produit est nul si l'un de ses facteurs est nul.§NL§x − 2 = 0 donne 𝑥 = 2, et 𝑥 + 5 = 0 donne 𝑥 = −5.§NL§Attention : la deuxième solution est −5, pas 5.$o$, '§NL§', chr(10));
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Explication EQ : % ligne(s) au lieu de 1', n; end if;

  update public.examen_p1_questions
     set explication = replace($n$On développe : 2𝑥 − 6 = 𝑥 + 4.§NL§On regroupe les 𝑥 : 2𝑥 − 𝑥 = 𝑥.§NL§On regroupe les nombres : 4 + 6 = 10.§NL§Donc 𝑥 = 10.§NL§Attention : 2(𝑥 − 3) donne 2𝑥 − 6, pas 2𝑥 − 3.$n$, '§NL§', chr(10))
   where famille = 'EQ' and enonce = $e$Résous l’équation 2(𝑥 − 3) = 𝑥 + 4.$e$ and explication = replace($o$On développe : 2𝑥 − 6 = 𝑥 + 4.§NL§2𝑥 − 𝑥 = 4 + 6, donc 𝑥 = 10.§NL§Attention : 2(𝑥 − 3) donne 2𝑥 − 6, pas 2𝑥 − 3.$o$, '§NL§', chr(10));
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Explication EQ : % ligne(s) au lieu de 1', n; end if;

  update public.examen_p1_questions
     set explication = replace($n$Départ : n = 3.§NL§1er tour : 3 + 5 = 8.§NL§2e tour : 8 + 5 = 13.§NL§3e tour : 13 + 5 = 18.§NL§4e tour : 18 + 5 = 23.§NL§Le lutin dit 23.§NL§Attention : la valeur de départ compte, n ne vaut pas 20.$n$, '§NL§', chr(10))
   where famille = 'ALGO' and enonce = $e$Voici un script. Quel nombre le lutin dit-il à la fin ?$e$ and explication = replace($o$On part de n = 3.§NL§La boucle ajoute 5 quatre fois : 3 + 4 × 5 = 23.§NL§Attention : la valeur de départ compte, n ne vaut pas 20.$o$, '§NL§', chr(10));
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Explication ALGO : % ligne(s) au lieu de 1', n; end if;

  update public.examen_p1_questions
     set explication = replace($n$Départ : a = 2.§NL§1er tour : 2 × 3 = 6.§NL§2e tour : 6 × 3 = 18.§NL§3e tour : 18 × 3 = 54.§NL§Le lutin dit 54.§NL§Attention : on multiplie par 3 trois fois, on n'ajoute pas 3.$n$, '§NL§', chr(10))
   where famille = 'ALGO' and enonce = $e$Voici un script. Quel nombre le lutin dit-il à la fin ?$e$ and explication = replace($o$a vaut 2, puis 6, puis 18, puis 54.§NL§Le lutin dit 54.§NL§Attention : on multiplie par 3 trois fois, on n'ajoute pas 3.$o$, '§NL§', chr(10));
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Explication ALGO : % ligne(s) au lieu de 1', n; end if;

  update public.examen_p1_questions
     set explication = replace($n$À la fin, n doit valoir 37.§NL§La boucle ajoute 7 trois fois : elle ajoute 3 × 7 = 21 en tout.§NL§On part donc de 37 − 21 = 16.§NL§Vérification : 16 + 7 = 23, puis 23 + 7 = 30, puis 30 + 7 = 37.§NL§Attention : on retire 21 (les trois ajouts), pas seulement 7.$n$, '§NL§', chr(10))
   where famille = 'ALGO' and enonce = $e$On veut que le lutin dise 37. Quel nombre faut-il écrire à la place des pointillés ?$e$ and explication = replace($o$La boucle ajoute 7 trois fois, soit 21 en tout.§NL§Il faut donc partir de 37 − 21 = 16.§NL§Attention : on retire 21, pas 7.$o$, '§NL§', chr(10));
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Explication ALGO : % ligne(s) au lieu de 1', n; end if;

  update public.examen_p1_questions
     set explication = replace($n$Départ : nombre = 7.§NL§Le test « nombre > 10 » est faux, car 7 est plus petit que 10.§NL§Le script passe donc par « sinon » : 7 × 2 = 14.§NL§Le lutin dit 14.§NL§Attention : la condition « nombre > 10 » est fausse pour 7.$n$, '§NL§', chr(10))
   where famille = 'ALGO' and enonce = $e$Voici un script. Quel nombre le lutin dit-il à la fin ?$e$ and explication = replace($o$7 n'est pas plus grand que 10 : le script passe par « sinon ».§NL§Le lutin dit 7 × 2 = 14.§NL§Attention : la condition « nombre > 10 » est fausse pour 7.$o$, '§NL§', chr(10));
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Explication ALGO : % ligne(s) au lieu de 1', n; end if;

  update public.examen_p1_questions
     set explication = replace($n$Départ : (0 ; 0), le lutin regarde vers la droite.§NL§Il avance de 50 vers la droite : il arrive en (50 ; 0).§NL§Il tourne à gauche : il regarde maintenant vers le haut.§NL§Il avance de 30 vers le haut : il arrive en (50 ; 30).§NL§Attention : en tournant à gauche, le lutin regarde vers le haut, pas vers le bas.$n$, '§NL§', chr(10))
   where famille = 'ALGO' and enonce = $e$Le lutin part du point (0 ; 0), orienté vers la droite. Quelles sont ses coordonnées à la fin du script ?$e$ and explication = replace($o$Le lutin avance de 50 vers la droite : il arrive en (50 ; 0).§NL§Il tourne à gauche, donc vers le haut, puis avance de 30 : il arrive en (50 ; 30).§NL§Attention : en tournant à gauche, le lutin regarde vers le haut, pas vers le bas.$o$, '§NL§', chr(10));
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Explication ALGO : % ligne(s) au lieu de 1', n; end if;

  update public.examen_p1_questions
     set explication = replace($n$Départ : n = 1.§NL§À chaque tour, n est multiplié par 2 : 2, 4, 8, 16, 32.§NL§À 16, le test « n > 20 » est faux : la boucle continue. À 32, il est vrai : elle s'arrête.§NL§Le lutin dit 32.§NL§Attention : 16 ne dépasse pas encore 20, la boucle continue une fois.$n$, '§NL§', chr(10))
   where famille = 'ALGO' and enonce = $e$Voici un script. Quel nombre le lutin dit-il à la fin ?$e$ and explication = replace($o$n prend les valeurs 1, 2, 4, 8, 16, puis 32.§NL§La boucle s'arrête dès que n dépasse 20 : le lutin dit 32.§NL§Attention : 16 ne dépasse pas encore 20, la boucle continue une fois.$o$, '§NL§', chr(10));
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Explication ALGO : % ligne(s) au lieu de 1', n; end if;

  update public.examen_p1_questions
     set explication = replace($n$7𝑥 = −23 − 5 = −28.§NL§𝑥 = −28 ÷ 7 = −4.§NL§Attention : la solution est négative : tape 4 puis touche ±.$n$, '§NL§', chr(10))
   where famille = 'EQ' and enonce = $e$Résous l’équation 7𝑥 + 5 = −23.$e$ and explication = replace($o$7𝑥 = −23 − 5 = −28.§NL§x = −28 ÷ 7 = −4.§NL§Attention : la solution est négative : tape 4 puis touche ±.$o$, '§NL§', chr(10));
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Explication EQ : % ligne(s) au lieu de 1', n; end if;

  update public.examen_p1_questions
     set explication = replace($n$6𝑥 = 11 + 7 = 18.§NL§𝑥 = 18 ÷ 6 = 3.§NL§Attention : quand −7 change de membre, il devient +7.$n$, '§NL§', chr(10))
   where famille = 'EQ' and enonce = $e$Résous l’équation 6𝑥 − 7 = 11.$e$ and explication = replace($o$6𝑥 = 11 + 7 = 18.§NL§x = 18 ÷ 6 = 3.§NL§Attention : quand −7 change de membre, il devient +7.$o$, '§NL§', chr(10));
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Explication EQ : % ligne(s) au lieu de 1', n; end if;

  update public.examen_p1_questions
     set figure = jsonb_set(figure, '{points,1,lab}', '"haut_gauche"')
   where famille = 'TRANSF' and figure->'points'->1->>'nom' = 'N' and figure->'points'->1->'pos' = '[12, 3]'::jsonb;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'TRANSF point N : % ligne(s) au lieu de 1', n; end if;
end $$;
