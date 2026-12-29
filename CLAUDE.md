# PerroSOS MTB — Calendario de rodadas

## Qué es
Mini web para un grupo de MTB en México (Puebla). Reemplaza la práctica de compartir
eventos como imagen suelta en WhatsApp con un calendario compartible por enlace. Dos
tipos de evento conviven en el mismo calendario:

- **Comunidad**: alguien comparte una imagen de un evento externo (carrera, rodada
  de otro grupo, etc.). Campos mínimos: título, imagen, lugar, hora, enlace al post
  original.
- **Equipo**: rodadas que organiza el propio equipo. Llevan título, lugar, hora,
  imagen opcional, y además distancia (km), desnivel (m) y dificultad
  (Facil/Moderada/Dificil). No llevan enlace al post original.

Los dos tipos se distinguen por color en toda la interfaz (acento **rojo** =
comunidad, acento **azul** = equipo) en vez de estar separados en pestañas.

En ambos tipos cualquiera puede confirmar asistencia con el botón "Asistiré", ligado
a su cuenta real (no texto libre).

## Estado actual
App completa en producción funcional: **Vite + React 19 + TypeScript estricto +
Tailwind v4 + Supabase** (auth por email/contraseña, Postgres con RLS, Storage para
imágenes y Realtime para sincronizar entre dispositivos).

`npm run dev` levanta en el puerto 5173. `npm run build` corre `tsc -b && vite build`;
ambos pasan limpios (el aviso de chunk > 500 kB es conocido, ver pendientes). No hay
tests ni ESLint configurado: **la única verificación automática es el build**, así que
los cambios de interfaz hay que mirarlos en el navegador.

### Rutas y navegación
No hay router. Todo es estado de `App.tsx` más dos hashes, que tampoco piden sesión:

| Hash | Pantalla | Cómo se llega |
|---|---|---|
| `#insignias` | `BadgeStudio` | solo escribiendo la URL (herramienta de administrador) |
| `#plan` | `TrainingPlan` | botón del portapapeles en el header |

El gesto "atrás" se maneja con una entrada centinela en el historial y un listener de
`popstate` que cierra la pantalla con hash, el login, el detalle, el perfil o el modal, y si no hay
nada abierto pide repetir el gesto para salir. **Cualquier pantalla nueva tiene que
sumarse a ese handler** (vía `stateRef`, y `SCREEN_HASHES` si lleva hash).

**Desde la interfaz, un hash se abre con `history.replaceState` + `setHash`, no con
`location.hash =`**: asignarlo también dispara `popstate`, y el handler lo contaría como
un gesto de salida.

**Cada evento tiene su enlace: `/?evento=<id>`** (`lib/eventLink.ts`). La barra sigue al
evento abierto con `replaceState`, así que copiarla o recargar funciona. Al entrar por un
enlace se espera a los datos con el splash (`linkedEventId`) y, si el evento ya no existe,
se avisa y queda el calendario. Va en la query porque el hash nunca llega al servidor y
una ruta `/evento/<id>` necesitaría un rewrite en Vercel.

### Vista previa de los enlaces
`middleware.ts`, en la raíz, corre en Vercel antes de servir `/`. A los robots de WhatsApp,
Telegram, Facebook y similares les contesta un HTML mínimo con etiquetas Open Graph (foto,
título, fecha y lugar del evento); a las personas las deja pasar.

- **No corre con `npm run dev`**: solo existe en Vercel. Se prueba en producción con
  `curl -A "WhatsApp/2.23" "https://perrosos.vercel.app/?evento=<id>"`.
- **Cualquier fallo deja pasar la petición o da la vista genérica.** Está delante de la
  página principal, así que un error sin atrapar tiraría la app entera.
- **No importa nada de `src/`**: se compila fuera de Vite, sin `import.meta.env`. Por eso
  repite el formato de fecha y hora de `lib/format.ts`. Lee las mismas `VITE_*` con
  `process.env`.
- **La foto pasa por el optimizador de Vercel** (`/_vercel/image`), porque WhatsApp
  descarta en silencio las muy pesadas y las nuestras llegan a 2 MB. El dominio permitido
  está en `vercel.json`: si cambia el proyecto de Supabase, hay que cambiarlo ahí.
- **WhatsApp guarda la vista previa** de un enlace ya compartido: tras editar un evento
  puede seguir saliendo la anterior.

### Con y sin cuenta
**El calendario se ve sin cuenta**; no hay muro de login. Un visitante ve eventos,
detalle, rutas, cartel y plan. `AuthScreen` solo aparece al hacer algo que la necesita:
`setLoginReason("...")` en `App.tsx` la abre con ese motivo como texto. No limpia el
resto del estado, así que al entrar se vuelve al mismo evento o al mismo día.

- **Quién asiste solo se ve con cuenta**; un visitante ve el número. La carga pide
  únicamente `event_id, user_id` sin sesión, y se repite al entrar o salir.
  `restrict-anon-names.sql` lo impone en la base: pedir `display_name` como `anon`
  hace fallar toda la carga.
- **`user` puede ser `null`** en `Header` y `EventDetail`: no asumir que hay sesión.
- Al tocar un día, un visitante ve `GuestDay` y un usuario ve `EventModal`.

### Correos de la cuenta y nombre
- **Recuperar contraseña**: "Olvidé mi contraseña" manda un enlace que vuelve a
  `/?recuperar=1` (más `evento=<id>` si había uno abierto) y abre `AuthScreen` en modo
  `new-password`. El enlace ya inicia sesión, así que saltarse ese paso deja a la persona
  dentro con la contraseña vieja.
- **`lib/authLink.ts` tiene que evaluarse antes de `createClient`**, que consume el hash.
  No se usa el evento `PASSWORD_RECOVERY` porque también llega a las demás pestañas.
- **El dominio debe estar permitido en Supabase** (Authentication > URL Configuration).
  Producción lo está (verificado); `localhost` no, así que un correo pedido desde local
  regresa a producción.
- **Sin SMTP propio, Supabase solo manda correos a los miembros del proyecto**, y unos
  pocos por hora. Aplica igual a los de confirmación de cuenta.
- **El nombre que ven los demás sale de `profiles`**; `event_attendees.display_name` es
  una copia de cuando se confirmó y solo sirve de respaldo. `ensureProfile` nunca pisa un
  perfil existente: otro dispositivo puede traer el nombre anterior en su sesión.
- Los errores de Supabase Auth llegan en inglés; `lib/authErrors.ts` los traduce por código.

### Estructura
```
src/
  main.tsx              entry
  App.tsx               estado global, fetch, realtime, lista de próximas rodadas
  index.css             @theme de Tailwind v4 + overrides de Leaflet
  lib/supabase.ts       cliente
  lib/upload.ts         compresión y subida de imágenes a Storage
  lib/eventFiles.ts     sube imagen y GPX de un evento ya guardado (alta y edición)
  lib/eventLink.ts      enlace propio de cada evento (?evento=<id>)
  lib/authLink.ts       lee los enlaces de correo de Supabase al cargar
  lib/authErrors.ts     errores de cuenta en español
  lib/profile.ts        nombre del usuario: leer, crear perfil, cambiar
  lib/attendance.ts     confirmar y cancelar asistencia
  lib/format.ts         todayKey, formatLongDate, formatTime12
  lib/googleMaps.ts     coordenadas y nombre desde un enlace de Google Maps
  lib/poster.ts         dibuja el cartel compartible en un canvas
  lib/qr.ts             código QR para el cartel
  lib/gpx.ts            parsea GPX, calcula distancia/desnivel y remuestrea
  lib/tiles.ts          teselas Leaflet: oscuras y Outdoors, casing y backdrop
  lib/routeStyle.ts     paleta de las rutas y orden por distancia
  lib/trainingPlan.ts   cálculo del plan de entrenamiento (funciones puras)
  lib/geolocation.ts    opciones del watch, errores y distancia a la traza
  lib/badges/catalog.ts catálogo declarativo de insignias y metales
  lib/badges/paw.ts     pata de oso y símbolos, dibujados en canvas
  lib/badges/render.ts  compone el sticker 512×512 y lo exporta a WebP
  types/index.ts        Event, EventAttendee, EventWithAttendees, Profile
  components/
    BadgeStudio.tsx     generador de insignias (ruta #insignias)
    TrainingPlan.tsx    calculadora de plan de entrenamiento (ruta #plan)
    AuthScreen.tsx      login, registro y recuperar contraseña
    Header.tsx          logo, título, botón del plan, avatar + ElevationDivider
    Calendar.tsx        grid mensual, swipe para cambiar de mes
    EventCard.tsx       Sticker (miniatura rotada) y TipoBadge
    GuestDay.tsx        eventos de un día para quien no tiene cuenta
    EventModal.tsx      alta de evento al tocar un día
    EventDetail.tsx     pantalla de detalle + edición + asistencia
    MapPicker.tsx       buscador Nominatim + mapa Leaflet compacto y fullscreen
    RouteFields.tsx     editor de rutas (alta y edición)
    RouteMap.tsx        mapa de las trazas, compacto + pantalla completa
    RouteSwatch.tsx     la línea de color de una ruta, para las leyendas
    SharePoster.tsx     vista previa del cartel + compartir / descargar
    ProfileScreen.tsx   perfil, editar nombre y cerrar sesión
img/                    trazado viejo del logo; nada lo usa
middleware.ts           vista previa de enlaces, corre en Vercel (ver abajo)
vercel.json             solo la configuración del optimizador de imágenes
supabase/*.sql          migración inicial + parches sueltos (ver abajo)
supabase/functions/     Edge Functions (resolve-maps-link)
tools/logo/             genera el logo y los iconos (ver su README)
```

El prototipo original de un solo archivo (`rodadas-calendario.jsx`) y el componente
huérfano `AttendeeList.tsx` se borraron; están en el historial de git si hicieran
falta.

## Stack y decisiones técnicas
- **React 19** con hooks nativos, sin librerías de estado externas.
- **TypeScript estricto**, incluido `noUncheckedIndexedAccess` — de ahí los `!` y
  `??` al indexar arreglos.
- **Tailwind v4** vía `@tailwindcss/vite` (sin archivo de config; el tema va en
  `@theme` dentro de `src/index.css`).
- **Convención de color heredada del prototipo**: todos los colores van en
  `style={{}}` inline con el hex literal. Las variables de `@theme` en `index.css`
  están definidas pero **ningún componente usa las de color todavía** (las de fuente
  sí). Al tocar un componente,
  respeta el estilo inline existente salvo que se decida migrar todo de una vez.
- **Leaflet** por npm (`leaflet` + `leaflet-rotate` para rotar con dos dedos en
  fullscreen), importado dinámicamente (`await import("leaflet")`) para que quede en
  su propio chunk. El CSS se importa desde el paquete en `index.css`.
- **Teselas**: Stadia Maps Alidade Smooth Dark si hay `VITE_STADIA_API_KEY`, con
  fallback automático a CARTO Dark Matter (gratis, sin key).
- **Geocodificación**: Nominatim (OpenStreetMap), sin key. Su política es de 1 req/s,
  así que ambas llamadas van con debounce: 450 ms el buscador, 700 ms la
  geocodificación inversa al mover el mapa. No quitarlos.
- **Imágenes**: si pasan de 2 MB se reescalan a 1600 px del lado largo y se
  recomprimen a JPEG en el cliente (canvas) antes de subirlas. `uploadEventImage`
  devuelve `{ url }` o `{ error }` — siempre hay que mostrar el error.
- **Si falla un archivo, el evento ya existe.** `saveEventFiles` devuelve lo que quedó
  pendiente y el formulario sigue abierto para reintentar solo eso; en el alta, el
  segundo intento actualiza (`savedId`) en vez de insertar otra vez.
- **Iconos**: `lucide-react`.
- **Fuentes**: Google Fonts por `<link>` en `index.html` — Barlow Condensed (display),
  Work Sans (body), Space Mono (mono/datos).

### Enlaces de Google Maps
Pegar un enlace de Maps en el buscador del punto de reunión pone el pin. Todo el
parseo vive en `lib/googleMaps.ts` (una sola copia de los regex) y la parte que
necesita servidor, en la Edge Function `resolve-maps-link`.

- **El orden de los patrones no es cosmético.** `!3d<lat>!4d<lng>`, dentro del
  blob de `data=`, es el pin real; `@lat,lng` es solo el centro del mapa y en un
  enlace de un lugar concreto puede estar a cientos de metros (medido: 280 m en
  el Zócalo de Puebla). Por eso `@` es el último recurso, después de `!3d!4d` y
  de los parámetros (`q`, `query`, `destination`, `daddr`, `center`, `ll`, `sll`,
  `viewpoint`, con o sin `loc:` y con la coma escapada como `%2C`).
- **`0,0` se descarta**: es el Golfo de Guinea, y en la práctica siempre viene de
  un parámetro vacío, no de un lugar.
- **Los enlaces cortos no se pueden resolver desde el navegador.** `maps.app.goo.gl`
  no manda ninguna cabecera CORS (verificado en la respuesta cruda), así que ni el
  redirect se sigue ni se lee el cuerpo. La Edge Function lo sigue del lado del
  servidor y devuelve la URL final; el cliente la parsea con los mismos regex.
- **Trampa del user agent, que es lo que costó encontrar:** con un UA de Chrome de
  escritorio, el acortador contesta una página intersticial de Firebase que **no
  trae las coordenadas por ningún lado**. Con cualquier otro UA (curl, móvil, o el
  de la función) manda un 302 limpio a la URL larga. Si algún día deja de
  funcionar, mirar esto antes que nada.
- **El redirect sale al dominio del país** (`www.google.com.mx`), no a `google.com`:
  tanto el filtro de hosts de la función como el del cliente aceptan los TLD por
  país. Ese filtro además evita que la función sea un proxy abierto.
- **El nombre del lugar sale de `/maps/place/<nombre>/`** y se usa como etiqueta del
  punto de reunión, en vez del genérico "Ubicación de Google Maps". Si el enlace trae
  nombre pero no coordenadas, se busca ese nombre en Nominatim en vez de fallar.

### Cartel compartible
Desde el detalle del evento, el botón de compartir abre `SharePoster`, que dibuja un
cartel con `lib/poster.ts` y lo manda a la hoja nativa de compartir
(`navigator.share` con archivo), con descarga como respaldo donde no exista. El enlace del
evento va como `text`, no como `url`, porque junto con un archivo varias apps ignoran
`url`. También hay un botón para copiar solo el enlace.

- **Se dibuja a mano con la API de canvas**, no con `html2canvas` ni
  `html-to-image`: son ~50 kB de dependencia, soportan CSS a medias, dan resultados
  distintos entre navegadores y fallan con imágenes cross-origin justo en el caso que
  importa (Safari en iPhone compartiendo a WhatsApp). No cambiar esto sin una razón
  fuerte.
- **Composición**: encabezado con logo y trazo de montañas, imagen enmarcada, panel de
  datos abajo. La altura del panel se mide primero y el marco de la imagen se queda con
  lo que sobra, para que los dos formatos se adapten solos.
- **El marco toma la proporción de la imagen** y se centra. Si fuera fijo, una imagen
  vertical dentro del formato cuadrado dejaría dos franjas negras enormes a los lados.
  Nada se recorta nunca.
- **Formatos**: 9:16 (1080×1920) para historias y estados, y 1:1 (1080×1080). El
  usuario elige en la vista previa.
- **QR con el enlace del evento**, abajo a la derecha (`lib/qr.ts`, sobre
  `qrcode-generator`, dentro del bundle principal para que no falte si hay un despliegue con
  la app abierta). Para que se siga leyendo: módulos de píxeles
  enteros, oscuro sobre blanco, y el margen blanco de 4 módulos, que es parte del código y
  no se recorta. Un logo encima exigiría subir la corrección de errores (hoy es L) y
  achicaría los módulos.
- El QR usa el dominio donde corre la app: **un cartel generado en local apunta a
  `localhost`**.
- **Sin imagen** (rodadas de equipo, y cualquier evento sin foto) se dibuja un perfil
  de elevación con el color de acento en lugar de la imagen. Si el evento trae GPX
  ese perfil es el **real** de la ruta; si no, el trazo decorativo de siempre.
- Tres cosas frágiles que ya están resueltas y conviene no romper: hay que esperar
  `document.fonts.load()` antes de dibujar o el cartel sale en Arial; la imagen se
  carga con `crossOrigin="anonymous"` o el canvas se contamina y no se puede exportar
  (Supabase Storage manda `access-control-allow-origin: *`, ya verificado); y el
  cartel se dibuja **antes** de que el usuario toque "Compartir", porque iOS exige que
  el gesto siga vivo al llamar a `navigator.share`.

### Rutas GPX
Un evento puede llevar varias rutas. Las carreras de comunidad casi siempre
ofrecen dos o tres distancias y cada una tiene su archivo; **las rodadas de
equipo llevan una sola**, y eso lo impone la interfaz (`max` de `RouteFields`),
no la base — una restricción en Postgres obligaría a migrar el día que el equipo
organice una rodada con dos opciones.

- **`eventos.routes` es un arreglo jsonb**, no una tabla aparte, porque las rutas
  nunca se consultan solas: se leen y se escriben siempre junto con su evento.
  Una tabla obligaría a un segundo fetch, sus propias policies y su propio canal
  de realtime sin ganar nada. Cada entrada es
  `{name, url, track, distance_km, elevation_m}`.
- **`url` apunta al `.gpx` completo en Storage** (lo único que sirve para cargar
  la ruta en un Garmin o un Wahoo, y pesa megas); **`track` son ~120 puntos**
  `[lat, lng, ele]`. El mapa y el cartel leen `track`, así que abrir un evento no
  baja ningún archivo. Son ~3 kB por ruta, medidos.
- **El nombre del archivo en Storage lleva un sufijo aleatorio**, no el índice de
  la ruta: con el índice, borrar la corta y subir otra reescribiría el archivo de
  la larga.
- **Nada de librerías de GPX**: es XML y `DOMParser` viene en el navegador.
- **Validar por extensión, no por MIME.** En iOS el `.gpx` sale de la app Archivos
  y llega con `type` vacío o `application/octet-stream`; filtrar por MIME rechaza
  archivos buenos justo en el teléfono, que es donde se usa.
- **El nombre de la ruta se propone desde el nombre del archivo**
  (`ruta-larga-60k.gpx` → "Ruta larga 60k") y queda editable: suele ser el mismo
  que usa el cartel de la carrera.
- **Las rutas se distinguen por color, todas con trazo sólido.** El color va por
  **distancia**, no por orden de subida: la más larga primero. `byDistanceDesc`
  ordena y `routeColor` asigna; con una sola ruta se usa el acento del evento, así
  que las rodadas de equipo conservan su azul en vez de salir rojas.

  | Puesto | Color | |
  |---|---|---|
  | Más larga | `#F3443F` | rojo del acento de comunidad |
  | 2ª | `#00A6A6` | teal |
  | 3ª | `#8B5CF6` | violeta |
  | 4ª | `#E0218A` | magenta |

  Es **una sola paleta para los dos fondos**. Si hubiera una por fondo, la misma
  ruta cambiaría de color al abrir el mapa grande y la leyenda dejaría de
  corresponder; lo que se invierte con las teselas es el contorno del trazo
  (`TILE_CASING`), y ese halo es lo que hace legible cualquier color encima de
  cualquier mapa. Descartados: la rampa de calor (el amarillo desaparece sobre
  fondo claro), el naranja (se confunde con las carreteras de Outdoors), el verde
  (parques) y el azul claro (agua). Rojo y teal es el par más robusto para el caso
  típico de dos rutas: distinto tono **y** distinta luminosidad, así que aguanta
  el daltonismo.
- **El mapa compacto es estático y se toca para abrirlo a pantalla completa.**
  Tiene que ser estático: vive en una pantalla que se scrollea con el dedo y si
  capturara el gesto no se podría pasar de largo. La pista "Ver mapa" existe
  justamente porque sin ella un mapa que no responde al arrastre se lee como roto.
- **El mapa grande usa teselas Outdoors (claras, con relieve)** en vez de las
  oscuras de la app: ahí lo que importa es ver dónde sube y dónde baja, no que
  combine. Requiere la key de Stadia; sin ella cae a CARTO Positron, claro pero
  plano. El fondo del contenedor (`TILE_BACKDROP`) también cambia, o asoman
  parches oscuros mientras cargan las teselas.
- **"Encontrarme" sigue tu posición sobre la ruta** en el mapa grande, con punto
  azul, círculo de precisión y un aviso de a cuántos metros del trazo vas.
  - **No es la ubicación en vivo de WhatsApp y no puede serlo**: una web app
    pierde el GPS al bloquear la pantalla o cambiar de app. Sirve para mirar
    dónde vas cuando sacas el teléfono, no para que te siga toda la rodada. Si
    algún día hace falta lo segundo, es app nativa, no hay atajo.
  - **El botón tiene tres estados**: apagado → siguiendo → libre. Mover el mapa a
    mano pasa a "libre" y deja de recentrar, porque seguir recentrando mientras
    alguien intenta mirar más adelante es pelearse con él; el botón vuelve a
    centrar. Estando en "siguiendo", tocarlo apaga y suelta el GPS.
  - **Hay que soltar el watch al cerrar el mapa.** Con `enableHighAccuracy` (que
    es obligatorio: en la sierra la triangulación por wifi se equivoca por
    kilómetros) el GPS se come la batería, y si no se llama a `clearWatch` sigue
    corriendo con el evento cerrado.
  - **El círculo de precisión no es decoración**: bajo los árboles o en una
    barranca el GPS se va decenas de metros y sin el círculo el punto aparenta
    una certeza que no tiene.
  - El azul `#2E7DFF` es el convencional de "yo" en cualquier mapa, y a propósito
    no es ninguno de los colores de las rutas ni el acento de equipo.
  - Un permiso denegado no se arregla reintentando, así que ese error apaga el
    seguimiento; los demás (un túnel, un primer fix lento) son pasajeros y el
    watch sigue vivo.
- **`leaflet-rotate` parchea Leaflet globalmente** al importarse para el mapa
  grande, y sus defaults se cuelan en cualquier mapa creado después. Por eso el
  compacto pasa `rotate: false, rotateControl: false`: sin eso, al cerrar el
  fullscreen reaparecía con una brújula encima.
- **Al abrir el mapa grande se destruye el compacto** (mismo patrón que
  `MapPicker`), para no tener dos instancias de Leaflet vivas sobre el mismo
  contenido.
- **Cuidado con el z-index sobre Leaflet**: sus paneles van en 400 y sus
  controles en 800, así que cualquier cosa encima del mapa necesita z-index
  propio. La pista "Ver mapa" lo lleva, y por eso hay que esconderla cuando el
  overlay de pantalla completa (`z-50`) está abierto: si no, flota encima de él.
- **En equipo la distancia y el desnivel se copian al evento** (columnas
  `distance`/`elevation`, que la tarjeta ya mostraba) y quedan editables. En
  comunidad no: ahí cada ruta lleva los suyos y un solo par de campos no podría
  representarlas.
- **El desnivel se suaviza antes de acumularlo.** Solo el umbral de 3 m no basta:
  si el ruido del altímetro oscila más de eso entre muestras, cada oscilación
  cuenta como subida y una rodada plana reporta cientos de metros. Se promedia con
  una ventana de 5 y luego se aplica histéresis. El suavizado se salta con menos de
  30 puntos, porque esos archivos vienen de un planificador y ya están limpios.
- **El `download` de un `<a>` no funciona cross-origin** y Storage es otro origen:
  sin el `?download=` de Supabase (ver `gpxDownloadUrl`) el `.gpx` se abre como XML
  en una pestaña en vez de descargarse.
- **Si falla la subida de un archivo se sigue con los demás.** La traza ya quedó
  guardada, así que esa ruta se ve en el mapa aunque no se pueda descargar; se
  avisa cuáles fallaron por nombre.
- **`App.tsx` normaliza `routes` a `[]`** al entrar los datos (fetch, realtime
  INSERT y UPDATE). Las filas viejas y los payloads sin la columna llegarían con
  `undefined` y cada componente tendría que defenderse por su cuenta.

### Sistema de insignias
Insignias tipo videojuego para el equipo. **Se reparten a mano**: la app no calcula
progreso ni muestra insignias a nadie. El generador dibuja los stickers, el
administrador los descarga y los manda por WhatsApp.

Eso es una decisión, no una etapa a medias. Repartir a mano evita el problema que
bloqueaba el cálculo automático: `event_attendees` guarda intención ("Asistiré"),
no asistencia real, así que la base no sabe quién fue de verdad a una rodada.

- **Se llega por la ruta `#insignias`**, que no cuelga de ningún botón de la
  interfaz. No necesita sesión: el generador no lee nada de Supabase.
- **`catalog.ts` es la única fuente de verdad**: 16 insignias × sus niveles = 34
  stickers. Agregar una es agregar una entrada al arreglo (y un símbolo en
  `paw.ts` si hace falta uno nuevo). `threshold` documenta la regla aunque hoy
  nada la evalúe; si algún día se automatiza, el umbral ya vive en un solo lugar.
- **Todas comparten la pata de oso**; lo único que cambia entre niveles es el
  relleno. Se rellena por piezas completas (nada → almohadilla → todo) en vez de
  recortar a la mitad con una línea: partir los dedos por la mitad se lee como un
  error de dibujo.
- **Lo que distingue una insignia de otra es el símbolo dentro de la almohadilla**
  más el nombre impreso. Sin el símbolo se verían todas idénticas, así que cada
  insignia tiene el suyo y no se repiten.
- **Los símbolos viven en una caja de 1×1 centrada en el origen** (coordenadas de
  −0.5 a 0.5) y el renderizador escala. Salirse de esa caja no da error: el
  símbolo se recorta en el sticker. Pasó con el laurel y solo se vio dibujándolo
  aparte en grande.
- **Un símbolo que en el editor parece obvio puede no leerse.** El laurel salió
  primero como un engranaje (arcos cerrados en anillo, hojas hacia dentro) y el
  colmillo como un triángulo plano (la curva no se nota a ese tamaño). La forma
  barata de comprobarlo es una página suelta que llame a `drawGlyph` a 260 px.
- **Formato: WebP 512×512 transparente**, que es lo que pide WhatsApp para
  stickers. Pesan ~16 kB contra un límite de 100 kB. Safari viejo no codifica WebP
  y devuelve PNG; `badgeToBlob` lo detecta y la interfaz lo avisa en vez de
  entregar un archivo que WhatsApp va a rechazar.
- Igual que el cartel: se dibuja a mano en canvas, hay que esperar
  `document.fonts.load()` o sale en Arial, y el sticker se dibuja **antes** de
  tocar "Compartir" porque iOS exige que el gesto siga vivo.
- **Al descargar, no revocar el object URL en la misma línea que el `click()`**:
  cancela la descarga cuando el navegador todavía no la empezó, y con las 34
  seguidas pasa siempre. El enlace además tiene que estar en el documento.

### Plan de entrenamiento
Calculadora en `#plan`: a partir de lo que ruedas hoy y de una meta (km, desnivel,
velocidad) arma bloques de 4 semanas. El cálculo son funciones puras en
`lib/trainingPlan.ts`; `TrainingPlan.tsx` solo pinta y guarda.

- **No toca la base.** Los valores y los bloques completados viven en `localStorage`
  (`mtbPlanInputs`, `mtbPlanProgress`): son por dispositivo, no por cuenta. El progreso
  se guarda junto con los inputs y se descarta si estos cambian.
- **Duración**: entre 12 y 28 semanas, en múltiplos de 4, según el salto más grande. La
  velocidad pesa 1.4 en esa comparación.
- **La meta se puede tomar de un evento próximo**: en equipo usa `distance`/`elevation`;
  en comunidad, la ruta más larga.
- **"Usar promedio de mis rodadas" promedia todas las rodadas de equipo** con datos,
  incluidas las futuras y aquellas a las que el usuario no fue. El nombre promete más de
  lo que hace, por la misma razón que las insignias: la base no guarda asistencia real.

### El logo
`public/perrosos-logo.svg`, `icon.svg` e `icon-maskable.svg` **se generan**, no se
editan a mano: `python3 tools/logo/build.py`, y los PNG con inkscape (ver
`tools/logo/README.md`). Los cuatro PNG de iconos salen de los dos SVG de icono,
así que tocar el logo obliga a regenerarlos todos o se quedan descuadrados.

El original era un autotrazado cuyas 2 285 curvas describían el ruido de la
imagen de partida, no la forma. Está redibujado a 1 120 curvas con un 97.3 % de
coincidencia de píxel; el 2.7 % restante es el ondulado que se quitó. A los
tamaños que usa la app (80–110 px) no se nota — la ganancia está en los iconos a
512, en cualquier impresión, y sobre todo en que ahora el SVG viene **partido en
piezas con `id`** (`silueta`, `escena`, `garras`, `puntas`, `pelaje`, `hocico`,
`ciclista`), que es lo que permite construir variantes recoloreando una parte.

Dos trampas anotadas en el README de `tools/logo`, que costaron encontrar:

- **El ciclista no es una pieza.** Su cuerpo rojo es el hueco que deja el borde
  de la ventana del cojín al rodearlo; lo que hay en `ciclista` son los vacíos
  de las ruedas y del cuadro. Tratarlos como si fueran el cuerpo lo rellena y lo
  deja como una mancha.
- **Un `file://` con `crossOrigin="anonymous"` no dibuja el SVG en canvas.** Da
  lienzo vacío sin lanzar error, y parece un problema de la máscara cuando no lo
  es. Sobre HTTP funciona; verificado que el cartel sigue saliendo bien.

### Variables de entorno
`.env` (ignorado por git, ver `.env.example`):
`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_STADIA_API_KEY`.
Las tres viajan en el bundle del cliente por diseño; la de Stadia debe tener el
dominio restringido en su panel.

## Base de datos (Supabase)
Tres tablas en `public`, todas con RLS activo (los límites de lectura sin cuenta los
pone `restrict-anon-names.sql`):
- **`profiles`** — se llena sola con el trigger `on_auth_user_created` sobre
  `auth.users`. Lectura solo con cuenta; cada quien actualiza e inserta la suya.
- **`eventos`** — lectura pública; insertar requiere `auth.uid() = created_by`;
  actualizar y borrar solo el creador.
- **`event_attendees`** — PK `(event_id, user_id)`, con `display_name` y `avatar_url`
  desnormalizados. Sin cuenta solo se leen `event_id` y `user_id`; cada quien inserta y borra su propia fila.

Bucket público `event-images` para las imágenes y también para los `.gpx`. Los dos se
nombran con el id del evento más un sufijo aleatorio (`<id>-3f9a1c22.jpg`): con nombre
fijo, reemplazar exigiría una policy de UPDATE en Storage, que los `.sql` no crean, y el
caché seguiría sirviendo la imagen vieja. Al reemplazar una imagen se borra la anterior.
El bucket se creó
sin `allowed_mime_types`, así que acepta el GPX sin tocar nada de storage — el
nombre del bucket se quedó corto, pero renombrarlo rompería las URLs ya
compartidas.

Realtime está habilitado en `eventos` y `event_attendees`; `App.tsx` se suscribe a
ambas. Alta y edición además aplican el cambio de forma optimista con `upsertEvent`,
que deduplica por id — así la app no depende de que el canal esté vivo.

> **Cuidado con las migraciones.** No se usa el CLI de Supabase para esto; los `.sql`
> se corren a mano en el SQL Editor. `migration.sql` por sí solo **no** reproduce la
> base actual. Orden para un proyecto nuevo:
>
> 1. `migration.sql`
> 2. `fix-attendees-columns.sql`: `display_name` y `avatar_url` en asistentes
> 3. `fix-auth.sql`: permisos de `profiles` y trigger recreado
> 4. `fix-profiles-insert.sql`: policy de insert
> 5. `fix-grants.sql`: sin estos GRANT, RLS no deja hacer nada
> 6. `enable-realtime.sql`: `migration.sql` ya agregó `eventos` a la publicación, así
>    que aquí esa línea falla por duplicada; correr solo la de `event_attendees`
> 7. `add-routes.sql`
> 8. `restrict-anon-names.sql`: quita a `anon` los nombres (después del código que ya
>    no los pide)
>
> `add-gpx.sql` y `drop-gpx-columns.sql` se cancelan entre sí y se pueden saltar.
> Producción ya tiene `routes` y ya no tiene `gpx_url` (verificado el 2026-12-28).
> Consolidar todo en un `schema.sql` idempotente es tarea pendiente.
>
> **Orden al desplegar columnas**: para agregar, el SQL va **antes** del push, porque el
> alta manda todas las columnas y falla si falta una. Para quitar, al revés: primero se
> despliega el código que ya no la usa y después se borra.

## Paleta de colores
| Uso | Hex |
|---|---|
| Fondo base | `#0e0f11` |
| Superficie | `#17181B` |
| Superficie clara / modal | `#1D1F23` |
| Borde sutil | `#24272B` |
| Borde marcado / inputs | `#34383D` |
| **Acento comunidad (rojo)** | `#F3443F` |
| **Acento equipo (azul)** | `#80C6FF` |
| Texto principal | `#EDEFF2` |
| Texto secundario | `#9BA3AC` |
| Texto apagado | `#6B747C` |
| Texto muy apagado | `#454B52` |
| Resalte "hoy" en calendario | `#182530` |
| Botón deshabilitado | `#2A2D31` |
| **Insignia bronce** | `#B87333` |
| **Insignia plata** | `#C0C0C0` |
| **Insignia oro** | `#F5C842` |

Extras: degradado rojo `linear-gradient(135deg, #F3443F, #c23a35)` para avatares y
el botón de login; banner de error `#2a1a1a` / `#ff6b6b`; banner de éxito
`#1a2a1a` / `#6bffb5`.

Sobre acento rojo el texto va **blanco** (`#EDEFF2`); sobre acento azul va **oscuro**
(`#0e0f11`).

## Decisiones de producto ya tomadas (no reabrir sin pedirlo)
- Semana inicia en **lunes**, termina en domingo.
- Un solo calendario con ambos tipos de evento (no pestañas separadas).
- Nombre de la app: **PerroSOS MTB** (esa capitalización exacta, no todo mayúsculas).
- Punto de reunión: autocompletado de texto **y** mapa con pin (no solo uno).
- Horas en formato 12 h con "a.m." / "p.m.".
- Las rodadas de equipo **pueden** llevar imagen, y es opcional: sin ella el sticker
  muestra el logo del equipo dentro de un pentágono. (El formulario de equipo no tuvo
  imagen entre `dd6c9e1` y este cambio; se reactivó a propósito.)
- El enlace al post original sigue siendo solo de comunidad.
- El **GPX es para los dos tipos**: una carrera de comunidad también tiene ruta.
  Pero **comunidad admite varias rutas y equipo solo una**, porque las carreras se
  anuncian con dos o tres distancias y las rodadas del equipo son una sola salida.
- La asistencia va ligada a la cuenta del usuario, no a texto libre.
- **El calendario se ve sin cuenta**; se pide solo para crear eventos, confirmar
  asistencia y ver los nombres de quienes van.
- El cartel compartible **lleva un QR** al evento, y el enlace se manda junto a la imagen.
- Compartir el cartel lo puede hacer cualquiera, no solo quien creó el evento.
- Las **insignias se asignan a mano** y la app no las muestra. El set es de 16 y
  está cerrado: no agregar más sin pedirlo.
- **El metal dice cuánto cuesta ganarla**, no de qué va: bronce para lo que le
  toca a cualquiera (Osezno) o para lo que no se gana (Hibernando); plata para
  los títulos de rol (Alma, Estrella, Influencer); oro para las dos cumbres
  (Alfa del mes, Leyenda de trayectoria).
- **Alfa y Leyenda no son la misma insignia**: Alfa es del mes y se renueva,
  Leyenda es de carrera y no se quita.
- **Colmillo (Moderada) y Garra Afilada (Dificil) usan la misma escalera** 1/5/15
  a propósito: son el escalón de en medio y el de arriba de lo mismo, y con
  umbrales distintos no se podrían comparar.
- **Hibernando va a contorno y en bronce**, no rellena: la pata vacía dice lo que
  hay que decir. Rellenarla premiaría la ausencia y ponerla en oro sería una
  burla. Es un "te extrañamos", no una regañina — si alguna vez se lee como
  castigo, quitarla antes que suavizarla.

## Problemas conocidos pendientes
Revisado contra el código el 2026-12-29.

1. **Sin ESLint**: los comentarios `eslint-disable-next-line` de `App.tsx` y
   `MapPicker.tsx` no hacen nada hasta que se configure.
2. **Sin tests** de ningún tipo. `trainingPlan.ts`, `googleMaps.ts` y `gpx.ts` son los
   candidatos obvios para empezar.
3. **Las variables de color de `@theme` solo las usa `index.css`**, no los componentes:
    decidir si se migra el color inline a clases o se queda así. Mientras tanto, no
    mezclar. Las de fuente sí se usan en todos lados.
4. **No se puede quitar una imagen ya subida**, solo reemplazarla. Quitar una ruta sí se
    puede, pero su `.gpx` se queda huérfano en Storage.
5. **`App.tsx` trae `routes` completo de todos los eventos**, pasados incluidos, con su
    `select("*")`. Son ~3 kB por ruta; con muchos eventos habrá que listar columnas y
    cargar las trazas al abrir el detalle.
6. **El chunk principal pesa ~573 kB** (~165 kB gzip). `BadgeStudio` y `TrainingPlan` se
    cargan siempre aunque casi nadie los abra; con `React.lazy` saldrían de ahí.
7. **Versiones mayores atrasadas**: vite, typescript, lucide-react, plugin-react y
    leaflet-rotate. La última es la delicada, porque parchea Leaflet globalmente.

## Despliegue
**Vercel está conectado al repo desde su panel**: no hay workflow en `.github/`, y
`vercel.json` solo configura imágenes. Producción es `https://perrosos.vercel.app`.
Un push a `main` despliega solo. Las migraciones **no** van
incluidas: el `.sql` se corre a mano en el SQL Editor y tiene que ir antes del
push cuando el código nuevo depende de columnas nuevas.

Las **Edge Functions tampoco viajan con el push a Vercel**: son de Supabase y se
despliegan aparte con el CLI, que sí se usa para esto (no para las migraciones).

```
supabase functions deploy resolve-maps-link --project-ref yqeynaclhnibouvkgpqk
```

Si `resolve-maps-link` no está desplegada, la app no se rompe: los enlaces largos
de Google Maps siguen funcionando y los cortos muestran el mensaje de error de
siempre.

## Contexto del autor
Proyecto personal/de equipo en México (Puebla), fuera del trabajo de FactoR[i]zando
(la plataforma educativa) y de Véloci (la PWA de la tienda de bicis de Charls) —
son tres proyectos distintos aunque comparten stack (React/Vite/Supabase).
