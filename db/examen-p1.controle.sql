-- Étape 3 : contrôle (lecture seule) — chaque ligne doit afficher OK
select controle, valeur, attendu, case when valeur = attendu then 'OK' else 'ÉCART' end as verdict from (
select 'total' as controle, count(*)::text as valeur, '79' as attendu from public.examen_p1_questions
union all select 'brouillons', count(*)::text, '79' from public.examen_p1_questions where statut = 'brouillon'
union all select 'calcul / geometrie / autres', string_agg(n::text, ' / ' order by o), '35 / 20 / 24' from (select bloc, count(*) n, case bloc when 'calcul' then 1 when 'geometrie' then 2 else 3 end o from public.examen_p1_questions group by bloc) b
union all select 'familles', count(distinct famille)::text, '16' from public.examen_p1_questions
union all select 'a 2 etapes', count(*)::text, '13' from public.examen_p1_questions where etapes = 2
union all select 'avec figure', count(*)::text, '15' from public.examen_p1_questions where figure is not null or figure_url is not null
union all select 'retours chariot', count(*)::text, '0' from public.examen_p1_questions where enonce || coalesce(consigne,'') || explication like '%' || chr(13) || '%'
union all select 'empreinte', md5(string_agg(md5(famille||'¦'||bloc||'¦'||format||'¦'||enonce||'¦'||coalesce(consigne,'')||'¦'||donnees::text||'¦'||coalesce(figure::text,'')||'¦'||coalesce(figure_url,'')||'¦'||reponse::text||'¦'||etapes||'¦'||explication), ',' order by md5(famille||'¦'||bloc||'¦'||format||'¦'||enonce||'¦'||coalesce(consigne,'')||'¦'||donnees::text||'¦'||coalesce(figure::text,'')||'¦'||coalesce(figure_url,'')||'¦'||reponse::text||'¦'||etapes||'¦'||explication) collate "C")), 'dcb67fba7cdea437053dd0a9e7fa06cd' from public.examen_p1_questions
) t;
