-- Retour arrière de db/examen-p2-contenu.sql (à n'exécuter que si on abandonne le nouveau contenu) :
-- remet sujet, reponses, corrections et nb_trous des 28 exercices tels qu'ils étaient le 23/12,
-- depuis la sauvegarde. Ne fait rien si la sauvegarde n'est pas intacte (28 lignes, empreinte bee22dd8…).
-- La limite de 30 trous est laissée (elle ne gêne pas l'ancien contenu) ; la sauvegarde est gardée.
update public.examen_p2_exercices e
set sujet = s.sujet, reponses = s.reponses, corrections = s.corrections, nb_trous = s.nb_trous
from public.backup_examen_p2_exercices_20261224 s
where e.code = s.code
  and (select count(*) from public.backup_examen_p2_exercices_20261224) = 28
  and (select md5(string_agg(md5(code||'¦'||theme||'¦'||modele||'¦'||sujet::text||'¦'||reponses::text||'¦'||corrections::text||'¦'||nb_parties||'¦'||nb_trous), ',' order by code collate "C")) from public.backup_examen_p2_exercices_20261224) = 'bee22dd8c2ca66a04cef87dac675a26b';
-- Contrôle après retour arrière : db/examen-p2.controle.sql doit afficher OK partout.
