-- Contrôle de db/examen-p2-contenu.sql (lecture seule) : chaque ligne doit afficher OK
select controle, valeur, attendu, case when valeur = attendu then 'OK' else 'ÉCART' end as verdict from (
select 'total' as controle, count(*)::text as valeur, '28' as attendu from public.examen_p2_exercices
union all select 'brouillons', count(*)::text, '28' from public.examen_p2_exercices where statut = 'brouillon'
union all select 'parties', sum(nb_parties)::text, '139' from public.examen_p2_exercices
union all select 'trous', sum(nb_trous)::text, '428' from public.examen_p2_exercices
union all select 'trous maximum par exercice', max(nb_trous)::text, '28' from public.examen_p2_exercices
union all select 'barèmes mixte / résultat / démonstration', (select string_agg(n::text, ' / ' order by o) from (select p->>'bareme' b, count(*) n, case p->>'bareme' when 'mixte' then 1 when 'resultat' then 2 else 3 end o from public.examen_p2_exercices, jsonb_array_elements(reponses->'parties') p group by 1) x), '91 / 40 / 8'
union all select 'réponses absentes du sujet', count(*)::text, '0' from public.examen_p2_exercices where sujet::text ~ '"(bon|bons|acceptes|attendu|min|max|hyp|cotes|facteurs|resultats|valeurs|operations|termes)"'
union all select 'sauvegarde', (select count(*) from public.backup_examen_p2_exercices_20261224)::text || ' / ' || (select md5(string_agg(md5(code||'¦'||theme||'¦'||modele||'¦'||sujet::text||'¦'||reponses::text||'¦'||corrections::text||'¦'||nb_parties||'¦'||nb_trous), ',' order by code collate "C")) from public.backup_examen_p2_exercices_20261224), '28 / bee22dd8c2ca66a04cef87dac675a26b'
union all select 'empreinte', (select md5(string_agg(md5(code||'¦'||theme||'¦'||modele||'¦'||sujet::text||'¦'||reponses::text||'¦'||corrections::text||'¦'||nb_parties||'¦'||nb_trous), ',' order by code collate "C")) from public.examen_p2_exercices), '04b4049628bbda751cf90e2128e5498b'
) t;
