-- Examen blanc type Brevet, Partie 1 : activation des 79 questions (bascule, 16/12/2026).
-- À exécuter AVANT la mise en production de la PR qui passe P1_POUR_TOUS à true
-- (examen.html) : sinon les élèves tomberaient sur « banque insuffisante ».
-- Tant que cette PR n'est pas en ligne, l'activation ne change rien pour les
-- élèves (la page leur sert l'ancien examen) ; le compte prof recevait déjà les
-- brouillons.
-- Un seul bloc, gardé : refuse de s'exécuter si l'empreinte du contenu n'est pas
-- celle de la correction n°1 (785c42a1…), si les 79 questions ne sont pas toutes
-- en brouillon, ou si le nombre de lignes modifiées n'est pas 79. Le contenu des
-- questions n'est pas touché : seule la colonne statut change.
-- Contrôle : db/examen-p1-activation.controle.sql ; retour arrière :
-- db/examen-p1-activation.rollback.sql.
do $$
declare
  n integer;
  empreinte text;
begin
  select md5(string_agg(md5(famille||'¦'||bloc||'¦'||format||'¦'||enonce||'¦'||coalesce(consigne,'')||'¦'||donnees::text||'¦'||coalesce(figure::text,'')||'¦'||coalesce(figure_url,'')||'¦'||reponse::text||'¦'||etapes||'¦'||explication), ',' order by md5(famille||'¦'||bloc||'¦'||format||'¦'||enonce||'¦'||coalesce(consigne,'')||'¦'||donnees::text||'¦'||coalesce(figure::text,'')||'¦'||coalesce(figure_url,'')||'¦'||reponse::text||'¦'||etapes||'¦'||explication) collate "C")) into empreinte from public.examen_p1_questions;
  if empreinte is distinct from '785c42a1853bcceb6d83b374fbf61477' then
    raise exception 'Contenu inattendu (empreinte %), rien n''est modifié', empreinte;
  end if;
  select count(*) into n from public.examen_p1_questions where statut = 'brouillon';
  if n <> 79 or (select count(*) from public.examen_p1_questions) <> 79 then
    raise exception 'État inattendu : % question(s) en brouillon sur %, rien n''est modifié', n, (select count(*) from public.examen_p1_questions);
  end if;
  update public.examen_p1_questions set statut = 'actif' where statut = 'brouillon';
  get diagnostics n = row_count;
  if n <> 79 then raise exception 'Activation : % ligne(s) au lieu de 79', n; end if;
end $$;
