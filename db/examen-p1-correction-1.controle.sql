-- Contrôle de la correction n°1 (lecture seule) — chaque ligne doit afficher OK
select controle, valeur, attendu, case when valeur = attendu then 'OK' else 'ÉCART' end as verdict from (
select 'total' as controle, count(*)::text as valeur, '79' as attendu from public.examen_p1_questions
union all select 'x droit en début de ligne', count(*)::text, '0' from public.examen_p1_questions where explication ~ ('(^|' || chr(10) || ')x ')
union all select '𝑥 italique corrigés', count(*)::text, '3' from public.examen_p1_questions where famille = 'EQ' and explication ~ (chr(10) || '𝑥 (= −28|= 18|− 2 = 0)')
union all select 'point N à gauche', count(*)::text, '1' from public.examen_p1_questions where famille = 'TRANSF' and figure->'points'->1->>'lab' = 'haut_gauche'
union all select 'empreinte', md5(string_agg(md5(famille||'¦'||bloc||'¦'||format||'¦'||enonce||'¦'||coalesce(consigne,'')||'¦'||donnees::text||'¦'||coalesce(figure::text,'')||'¦'||coalesce(figure_url,'')||'¦'||reponse::text||'¦'||etapes||'¦'||explication), ',' order by md5(famille||'¦'||bloc||'¦'||format||'¦'||enonce||'¦'||coalesce(consigne,'')||'¦'||donnees::text||'¦'||coalesce(figure::text,'')||'¦'||coalesce(figure_url,'')||'¦'||reponse::text||'¦'||etapes||'¦'||explication) collate "C")), '5664cd2d6822f7f2282e9408720b2cf2' from public.examen_p1_questions
) t;
