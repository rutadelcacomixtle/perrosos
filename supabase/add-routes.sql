-- Varias rutas por evento.
--
-- Reemplaza a gpx_url/gpx_track (add-gpx.sql), que solo daban para una. Las
-- carreras de comunidad casi siempre traen dos o tres distancias y cada una
-- tiene su propio archivo, su distancia y su desnivel.
--
-- Es un arreglo jsonb y no una tabla aparte porque las rutas nunca se consultan
-- solas: se leen y se escriben siempre junto con su evento. Una tabla obligaria
-- a un segundo fetch, sus propias policies de RLS y su propio canal de realtime
-- para no ganar nada.
--
-- Forma de cada elemento:
--   {
--     "name":        "Larga",
--     "url":         "https://.../<evento>-<sufijo>.gpx",
--     "track":       [[lat, lng, ele], ...],   -- ~120 puntos
--     "distance_km": 58.2,
--     "elevation_m": 1240                      -- null si el GPX no trae altitud
--   }
--
-- Los eventos de equipo guardan como maximo una; lo impone la interfaz, no la
-- base, porque una restriccion aqui obligaria a migrar si algun dia el equipo
-- organiza una rodada con dos opciones.

alter table public.eventos
  add column if not exists routes jsonb not null default '[]'::jsonb;

comment on column public.eventos.routes is
  'Rutas del evento: [{name, url, track, distance_km, elevation_m}]. Comunidad admite varias, equipo una.';

-- ORDEN DE DESPLIEGUE
-- 1. Correr este archivo.  El codigo viejo sigue funcionando: no conoce `routes`
--    pero su default la deja bien formada.
-- 2. Empujar el codigo nuevo y esperar a que Vercel termine.
-- 3. Correr drop-gpx-columns.sql.
--
-- Al reves se rompe: si se borran las columnas viejas antes del despliegue, el
-- codigo que sigue vivo manda gpx_url en el insert y el alta de eventos falla.
