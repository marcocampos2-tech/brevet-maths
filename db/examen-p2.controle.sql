-- Étape 3 : contrôle (lecture seule) — chaque ligne doit afficher OK
select controle, valeur, attendu, case when valeur = attendu then 'OK' else 'ÉCART' end as verdict from (
select 'total' as controle, count(*)::text as valeur, '28' as attendu from public.examen_p2_exercices
union all select 'brouillons', count(*)::text, '28' from public.examen_p2_exercices where statut = 'brouillon'
union all select 'G / C / F / S / P / V', string_agg(n::text, ' / ' order by o), '8 / 5 / 5 / 4 / 3 / 3' from (select theme, count(*) n, case theme when 'Géométrie' then 1 when 'Calcul littéral et programmes' then 2 when 'Fonctions' then 3 when 'Statistiques et pourcentages' then 4 when 'Probabilités' then 5 when 'Volumes et grandeurs' then 6 end o from public.examen_p2_exercices group by theme) b
union all select 'parties', sum(nb_parties)::text, '139' from public.examen_p2_exercices
union all select 'trous', sum(nb_trous)::text, '345' from public.examen_p2_exercices
union all select 'barèmes mixte / résultat / démonstration', (select string_agg(n::text, ' / ' order by o) from (select p->>'bareme' b, count(*) n, case p->>'bareme' when 'mixte' then 1 when 'resultat' then 2 else 3 end o from public.examen_p2_exercices, jsonb_array_elements(reponses->'parties') p group by 1) x), '70 / 61 / 8'
union all select 'réponses absentes du sujet', count(*)::text, '0' from public.examen_p2_exercices where sujet::text ~ '"(bon|acceptes|attendu|min|max|hyp|cotes|facteurs|resultats)"'
union all select 'retours chariot', count(*)::text, '0' from public.examen_p2_exercices where (sujet::text || reponses::text || corrections::text) like '%\\r%' or modele like '%' || chr(13) || '%'
union all select 'empreinte', md5(string_agg(md5(code||'¦'||theme||'¦'||modele||'¦'||sujet::text||'¦'||reponses::text||'¦'||corrections::text||'¦'||nb_parties||'¦'||nb_trous), ',' order by code collate "C")), 'bee22dd8c2ca66a04cef87dac675a26b' from public.examen_p2_exercices
) t;
