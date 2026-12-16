-- Contrôle de la correction n°1 (lecture seule) — chaque ligne (9) doit afficher OK
select controle, valeur, attendu, case when valeur = attendu then 'OK' else 'ÉCART' end as verdict from (
select 'total' as controle, count(*)::text as valeur, '79' as attendu from public.examen_p1_questions
union all select 'x droit en début de ligne', count(*)::text, '0' from public.examen_p1_questions where explication ~ ('(^|' || chr(10) || ')x ')
union all select '𝑥 italique corrigés', count(*)::text, '3' from public.examen_p1_questions where famille = 'EQ' and explication ~ (chr(10) || '𝑥 (= −28|= 18|− 2 = 0)')
union all select 'scripts suivis pas à pas', count(*)::text, '5' from public.examen_p1_questions where famille = 'ALGO' and explication like 'Départ :%'
union all select 'script du 37 avec vérification', count(*)::text, '1' from public.examen_p1_questions where famille = 'ALGO' and explication like '%Vérification : 16 + 7 = 23%'
union all select 'algèbre un calcul par ligne', count(*)::text, '2' from public.examen_p1_questions where famille = 'LITT' and explication like ('%' || chr(10) || '3 × (−5) = −15' || chr(10) || '%')
union all select 'retours chariot', count(*)::text, '0' from public.examen_p1_questions where explication like '%' || chr(13) || '%'
union all select 'point N à gauche', count(*)::text, '1' from public.examen_p1_questions where famille = 'TRANSF' and figure->'points'->1->>'lab' = 'haut_gauche'
union all select 'empreinte', md5(string_agg(md5(famille||'¦'||bloc||'¦'||format||'¦'||enonce||'¦'||coalesce(consigne,'')||'¦'||donnees::text||'¦'||coalesce(figure::text,'')||'¦'||coalesce(figure_url,'')||'¦'||reponse::text||'¦'||etapes||'¦'||explication), ',' order by md5(famille||'¦'||bloc||'¦'||format||'¦'||enonce||'¦'||coalesce(consigne,'')||'¦'||donnees::text||'¦'||coalesce(figure::text,'')||'¦'||coalesce(figure_url,'')||'¦'||reponse::text||'¦'||etapes||'¦'||explication) collate "C")), '785c42a1853bcceb6d83b374fbf61477' from public.examen_p1_questions
) t;
