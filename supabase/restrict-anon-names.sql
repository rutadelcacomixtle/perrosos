-- Quita a los visitantes sin cuenta el acceso a los nombres de las personas.
--
-- El calendario se ve sin sesion, pero quien va a una rodada solo lo ve quien
-- tiene cuenta. La interfaz ya no pide ni muestra los nombres a un visitante;
-- esto lo impone tambien en la base, porque la anon key viaja en el bundle y
-- cualquiera puede consultar la API con ella.
--
-- CORRER DESPUES DE DESPLEGAR el codigo que pide solo `event_id, user_id` sin
-- sesion. Al reves, el codigo viejo pide display_name como anon y la carga de
-- eventos falla.
--
-- Se puede correr mas de una vez.

begin;

-- Un GRANT de tabla completa gana sobre los de columna, asi que primero se quita.
revoke select on public.event_attendees from anon;
grant select (event_id, user_id) on public.event_attendees to anon;

-- La app nunca lee profiles sin sesion.
revoke select on public.profiles from anon;

commit;

-- Para revertir:
--   grant select on public.event_attendees, public.profiles to anon;
