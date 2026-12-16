-- Contrôle après db/examen-p1-activation.sql : 3 lignes, verdict OK attendu partout.
select controle, valeur, attendu, case when valeur = attendu then 'OK' else 'ÉCART' end as verdict from (
select 'actives' as controle, count(*)::text as valeur, '79' as attendu from public.examen_p1_questions where statut = 'actif'
union all select 'autres statuts', count(*)::text, '0' from public.examen_p1_questions where statut <> 'actif'
union all select 'empreinte du contenu (inchangée)', md5(string_agg(md5(famille||'¦'||bloc||'¦'||format||'¦'||enonce||'¦'||coalesce(consigne,'')||'¦'||donnees::text||'¦'||coalesce(figure::text,'')||'¦'||coalesce(figure_url,'')||'¦'||reponse::text||'¦'||etapes||'¦'||explication), ',' order by md5(famille||'¦'||bloc||'¦'||format||'¦'||enonce||'¦'||coalesce(consigne,'')||'¦'||donnees::text||'¦'||coalesce(figure::text,'')||'¦'||coalesce(figure_url,'')||'¦'||reponse::text||'¦'||etapes||'¦'||explication) collate "C")), '785c42a1853bcceb6d83b374fbf61477' from public.examen_p1_questions
) t;
