-- Tercer y ultimo paso del cambio a varias rutas (ver add-routes.sql).
--
-- Correr SOLO despues de que el codigo nuevo este desplegado en Vercel. Mientras
-- siga vivo el codigo viejo, borrar estas columnas rompe el alta de eventos.
--
-- No hay datos que rescatar: ningun evento llego a tener GPX con el esquema de
-- una sola ruta (verificado en produccion antes del cambio, 14 eventos, cero con
-- gpx_url). Si en tu copia si los hubiera, pasarlos a routes antes de correr
-- esto:
--
--   update public.eventos
--      set routes = jsonb_build_array(jsonb_build_object(
--            'name', 'Ruta', 'url', gpx_url, 'track', gpx_track,
--            'distance_km', nullif(distance, '')::numeric,
--            'elevation_m', nullif(elevation, '')::numeric))
--    where gpx_url is not null;

alter table public.eventos
  drop column if exists gpx_url,
  drop column if exists gpx_track;
