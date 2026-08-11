-- Ruta GPX en los eventos.
--
-- Son dos columnas y no una a proposito:
--
--   gpx_url    apunta al archivo .gpx completo en Storage. Es lo unico que sirve
--              para cargar la ruta en un Garmin o un Wahoo, y puede pesar megas.
--
--   gpx_track  guarda la misma ruta remuestreada a ~120 puntos [lat, lng, ele].
--              La usan el mapa del detalle y el perfil de elevacion del cartel.
--              Sin esta columna habria que bajar y parsear el .gpx entero cada
--              vez que alguien abre un evento; asi son ~3 kB que ya vienen en el
--              mismo select que el resto del evento.
--
-- Ninguna es obligatoria: los eventos de comunidad casi nunca traen ruta.

alter table public.eventos
  add column if not exists gpx_url text,
  add column if not exists gpx_track jsonb;

comment on column public.eventos.gpx_url is
  'URL publica del .gpx original en el bucket event-images (archivo <id>.gpx).';
comment on column public.eventos.gpx_track is
  'Ruta remuestreada a ~120 puntos [lat, lng, ele] para el mapa y el cartel.';

-- El bucket event-images se creo sin allowed_mime_types, asi que acepta el .gpx
-- tal cual y las policies existentes (por bucket_id) ya lo cubren. No hace falta
-- tocar storage.
