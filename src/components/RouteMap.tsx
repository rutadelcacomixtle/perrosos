import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, LocateFixed, Locate } from "lucide-react";
import type L from "leaflet";
import {
  getTileLayer, TILE_CASING, TILE_BACKDROP, type TileStyle,
} from "../lib/tiles";
import { routeColor, byDistanceDesc } from "../lib/routeStyle";
import { RouteSwatch } from "./RouteSwatch";
import {
  WATCH_OPTIONS, geolocationErrorMessage, metersToTrack,
} from "../lib/geolocation";
import type { EventRoute } from "../types";

// Azul convencional de "yo estoy aqui", el mismo de cualquier mapa. A proposito
// no es ninguno de los colores de las rutas ni el acento de equipo.
const LOCATE_BLUE = "#2E7DFF";

/**
 * `off`       sin seguir la ubicacion
 * `following` el mapa se recentra en cada lectura
 * `free`      se sigue leyendo la ubicacion, pero el usuario movio el mapa y
 *             manda su encuadre hasta que vuelva a tocar el boton
 */
type LocateState = "off" | "following" | "free";

// Sobre el acento azul del equipo el texto va oscuro; sobre el rojo de
// comunidad va claro. Es la regla de contraste de la paleta.
const ACCENT_EQUIPO = "#80C6FF";
const textOnAccent = (accent: string) =>
  accent === ACCENT_EQUIPO ? "#0e0f11" : "#EDEFF2";

interface RouteMapProps {
  routes: EventRoute[];
  accent: string;
}

/**
 * Dibuja las trazas y devuelve los límites para encuadrar. Lo usan el mapa
 * compacto y el de pantalla completa: si cada uno pintara por su cuenta, un
 * cambio de grosor o de color se aplicaría solo a la mitad.
 */
function drawRoutes(
  L: typeof import("leaflet"),
  map: L.Map,
  routes: EventRoute[],
  accent: string,
  style: TileStyle
): L.LatLngBounds {
  const bounds = L.latLngBounds([]);
  const casing = TILE_CASING[style];

  routes.forEach((route, i) => {
    const color = routeColor(i, routes.length, accent);
    const latlngs = route.track.map(
      ([lat, lng]) => [lat, lng] as [number, number]
    );

    // Trazo doble: un contorno ancho abajo y el color encima. Sin ese halo la
    // línea se pierde sobre las carreteras del fondo, y es además lo que
    // permite usar la misma paleta sobre el mapa oscuro y el claro.
    L.polyline(latlngs, { color: casing, weight: 7, opacity: 0.9 }).addTo(map);
    L.polyline(latlngs, {
      color,
      weight: 3.5,
      lineJoin: "round",
      lineCap: "round",
    }).addTo(map);

    latlngs.forEach((p) => bounds.extend(p));

    // Solo la ruta más larga marca salida y meta. Con dos o tres rutas que
    // salen del mismo lugar, los puntos se encimarían sin aportar nada.
    if (i === 0) {
      L.circleMarker(latlngs[0]!, {
        radius: 5, color: casing, weight: 2, fillColor: color, fillOpacity: 1,
      }).addTo(map);
      L.circleMarker(latlngs[latlngs.length - 1]!, {
        radius: 5, color, weight: 2, fillColor: casing, fillOpacity: 1,
      }).addTo(map);
    }
  });

  return bounds;
}

/**
 * Mapa de las rutas del evento. Se dibuja desde `EventRoute.track` (los ~120
 * puntos que ya vienen con el evento), así que no baja ningún .gpx.
 *
 * El mapa compacto es estático a propósito: vive dentro de una pantalla que se
 * scrollea con el dedo, y si capturara el gesto no se podría pasar de largo.
 * Para mirar la ruta de cerca se toca y se abre a pantalla completa.
 */
export function RouteMap({ routes, accent }: RouteMapProps) {
  const compactRef = useRef<HTMLDivElement>(null);
  const fullRef = useRef<HTMLDivElement>(null);
  const compactMapRef = useRef<L.Map | null>(null);
  const fullMapRef = useRef<L.Map | null>(null);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [locateState, setLocateState] = useState<LocateState>("off");
  const [locError, setLocError] = useState<string | null>(null);
  const [offTrack, setOffTrack] = useState<number | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const locLayersRef = useRef<{ marker: L.Marker; halo: L.Circle } | null>(null);
  const lastPosRef = useRef<GeolocationPosition | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  // En un ref y no en estado: lo lee el callback del watch, que se registra una
  // sola vez y capturaria un valor viejo.
  const followRef = useRef(false);

  // Sin memo, `filter` devuelve un arreglo nuevo en cada render y los efectos
  // destruirían y recrearían el mapa sin parar.
  // Ordenadas de la más larga a la más corta: el color depende del puesto, no
  // del orden en que se subieron los archivos.
  const drawable = useMemo(
    () => byDistanceDesc(routes.filter((r) => r.track.length > 1)),
    [routes]
  );

  // Pinta o mueve el punto sobre el mapa grande. Se llama desde el watch y
  // tambien justo despues de crear el mapa, para que al reabrir no haya que
  // esperar a la siguiente lectura del GPS.
  const drawLocation = useCallback((pos: GeolocationPosition) => {
    const L = leafletRef.current;
    const map = fullMapRef.current;
    if (!L || !map) return;

    const { latitude, longitude, accuracy } = pos.coords;
    const latlng: [number, number] = [latitude, longitude];

    if (!locLayersRef.current) {
      // El circulo de precision no es decoracion: bajo los arboles o en una
      // barranca el GPS se va decenas de metros, y sin el circulo el punto
      // aparenta una certeza que no tiene.
      const halo = L.circle(latlng, {
        radius: accuracy,
        color: LOCATE_BLUE,
        weight: 1,
        opacity: 0.5,
        fillColor: LOCATE_BLUE,
        fillOpacity: 0.12,
      }).addTo(map);

      const marker = L.marker(latlng, {
        icon: L.divIcon({
          className: "",
          html: '<div class="perrosos-locate"><span class="perrosos-locate-pulse"></span><span class="perrosos-locate-dot"></span></div>',
          iconSize: [20, 20],
          iconAnchor: [10, 10],
        }),
        // Por encima de las trazas: saber donde estas importa mas que ver el
        // trozo de linea que el punto tapa.
        zIndexOffset: 1000,
        interactive: false,
      }).addTo(map);

      locLayersRef.current = { marker, halo };
    } else {
      locLayersRef.current.marker.setLatLng(latlng);
      locLayersRef.current.halo.setLatLng(latlng);
      locLayersRef.current.halo.setRadius(accuracy);
    }

    if (followRef.current) {
      map.setView(latlng, Math.max(map.getZoom(), 15), { animate: true });
    }

    // A que distancia de la ruta mas cercana esta. Sirve para el caso real:
    // saber si te saliste del trazo.
    const nearest = Math.min(
      ...drawable.map((r) => metersToTrack(latitude, longitude, r.track))
    );
    setOffTrack(Number.isFinite(nearest) ? Math.round(nearest) : null);
  }, [drawable]);

  const stopLocate = useCallback(() => {
    if (watchIdRef.current != null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    followRef.current = false;
    locLayersRef.current = null;
    lastPosRef.current = null;
    setLocateState("off");
    setOffTrack(null);
  }, []);

  function toggleLocate() {
    if (!("geolocation" in navigator)) {
      setLocError("Este navegador no puede dar tu ubicación.");
      return;
    }
    setLocError(null);

    if (locateState === "following") {
      // Ya te esta siguiendo: el siguiente toque apaga y suelta el GPS.
      stopLocate();
      return;
    }

    if (locateState === "free") {
      // Sigue leyendo, solo hay que volver a centrar.
      followRef.current = true;
      setLocateState("following");
      if (lastPosRef.current) drawLocation(lastPosRef.current);
      return;
    }

    followRef.current = true;
    setLocateState("following");
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        lastPosRef.current = pos;
        setLocError(null);
        drawLocation(pos);
      },
      (error) => {
        setLocError(geolocationErrorMessage(error));
        // Un permiso denegado no se arregla reintentando; los demas errores son
        // pasajeros (un tunel, un primer fix lento) y el watch sigue vivo.
        if (error.code === error.PERMISSION_DENIED) stopLocate();
      },
      WATCH_OPTIONS
    );
  }

  // Soltar el GPS al cerrar el mapa y al desmontar. Sin esto el watch sigue
  // corriendo con el evento cerrado y se come la bateria.
  useEffect(() => {
    if (!isFullScreen && watchIdRef.current != null) stopLocate();
  }, [isFullScreen, stopLocate]);

  useEffect(() => stopLocate, [stopLocate]);


  // Mapa compacto. Se desmonta al abrir el de pantalla completa para no tener
  // dos instancias de Leaflet vivas sobre el mismo contenido.
  useEffect(() => {
    if (!compactRef.current || isFullScreen || drawable.length === 0) return;
    let cancelled = false;

    import("leaflet").then((L) => {
      if (cancelled || !compactRef.current) return;

      const map = L.map(compactRef.current, {
        zoomControl: false,
        attributionControl: false,
        scrollWheelZoom: false,
        dragging: false,
        touchZoom: false,
        doubleClickZoom: false,
        keyboard: false,
        // leaflet-rotate parchea Leaflet globalmente al importarse para el mapa
        // grande, y sus defaults se cuelan en cualquier mapa creado despues. Sin
        // esto, al cerrar el fullscreen el compacto reaparece con una brujula.
        rotate: false,
        rotateControl: false,
      } as L.MapOptions);

      getTileLayer(L, "dark").addTo(map);
      map.fitBounds(drawRoutes(L, map, drawable, accent, "dark"), {
        padding: [18, 18],
      });

      compactMapRef.current = map;
      // El contenedor mide 0 px mientras el layout se asienta; sin esto el mapa
      // se inicializa con tamaño cero y salen teselas grises.
      setTimeout(() => map.invalidateSize(), 150);
    });

    return () => {
      cancelled = true;
      compactMapRef.current?.remove();
      compactMapRef.current = null;
    };
  }, [drawable, accent, isFullScreen]);

  // Pantalla completa: navegable, con zoom y rotación de dos dedos, igual que
  // el mapa grande de MapPicker.
  useEffect(() => {
    if (!isFullScreen || !fullRef.current || drawable.length === 0) return;
    let cancelled = false;

    import("leaflet").then(async (L) => {
      await import("leaflet-rotate");
      if (cancelled || !fullRef.current) return;

      const map = L.map(fullRef.current, {
        zoomControl: false,
        maxZoom: 19,
        rotate: true,
        touchRotate: true,
      } as L.MapOptions);

      // Fondo claro con relieve: en pantalla completa lo que importa es ver
      // dónde sube y dónde baja, no que el mapa combine con la app.
      getTileLayer(L, "outdoors").addTo(map);
      L.control.zoom({ position: "bottomright" }).addTo(map);
      map.fitBounds(drawRoutes(L, map, drawable, accent, "outdoors"), {
        padding: [28, 28],
      });

      // Mover el mapa a mano manda: seguir recentrando mientras el usuario
      // intenta mirar mas adelante es pelearse con el. Vuelve a seguir cuando
      // toque el boton otra vez.
      map.on("dragstart", () => {
        if (followRef.current) {
          followRef.current = false;
          setLocateState((prev) => (prev === "following" ? "free" : prev));
        }
      });

      fullMapRef.current = map;
      leafletRef.current = L;
      // Si ya habia una lectura (se cerro y se reabrio el mapa), se pinta ya en
      // vez de esperar a la siguiente del GPS.
      if (lastPosRef.current) drawLocation(lastPosRef.current);
      setTimeout(() => map.invalidateSize(), 200);
    });

    return () => {
      cancelled = true;
      fullMapRef.current?.remove();
      fullMapRef.current = null;
      // Las capas eran de ese mapa; al recrearlo hay que volver a pintarlas.
      locLayersRef.current = null;
    };
  }, [drawable, accent, isFullScreen, drawLocation]);


  if (drawable.length === 0) return null;

  return (
    <>
      <div className="relative">
        <div
          ref={compactRef}
          onClick={() => setIsFullScreen(true)}
          className="w-full h-48 rounded-xl overflow-hidden"
          style={{
            background: TILE_BACKDROP.dark,
            border: "1px solid #24272B",
            cursor: "pointer",
          }}
        />
        {/* Sin esta pista el mapa parece roto: se toca, no responde al arrastre
            y no hay nada que anuncie que se abre. Se esconde con el mapa grande
            abierto porque su z-index tiene que ganarle a los paneles de Leaflet
            y con eso tambien le ganaria al overlay. */}
        {!isFullScreen && <div
          className="absolute bottom-2 right-2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg pointer-events-none"
          style={{
            background: "rgba(14,15,17,0.85)",
            border: "1px solid #34383D",
            // Los paneles de Leaflet van en z-index 400 y taparian la pista;
            // sus controles usan 800, asi que 500 la deja visible sin estorbar.
            zIndex: 500,
          }}
        >
          <Maximize2 size={11} color="#9BA3AC" />
          <span className="text-xs" style={{ color: "#9BA3AC" }}>
            Ver mapa
          </span>
        </div>}
      </div>

      {isFullScreen && (
        <div
          style={{ background: "#0e0f11" }}
          className="fixed inset-0 z-50 flex flex-col"
        >
          <div
            className="px-3 py-3 flex items-center gap-3 shrink-0"
            style={{ background: "#17181B", borderBottom: "1px solid #24272B" }}
          >
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              {drawable.map((route, i) => (
                <div key={i} className="flex items-center gap-2 min-w-0">
                  <RouteSwatch index={i} count={drawable.length} accent={accent} />
                  <span className="text-xs truncate" style={{ color: "#EDEFF2" }}>
                    {route.name}
                  </span>
                  <span
                    className="text-xs font-[family-name:var(--font-mono)] shrink-0"
                    style={{ color: routeColor(i, drawable.length, accent) }}
                  >
                    {route.distance_km} km
                  </span>
                </div>
              ))}
            </div>
            <button
              onClick={() => setIsFullScreen(false)}
              className="px-4 py-2.5 rounded-md text-sm font-[family-name:var(--font-display)] uppercase tracking-wide shrink-0 cursor-pointer"
              style={{ background: accent, color: textOnAccent(accent) }}
            >
              Listo
            </button>
          </div>
          {locError && (
            <p
              className="text-xs px-3 py-2 shrink-0"
              style={{ background: "#2a1a1a", color: "#ff6b6b" }}
            >
              {locError}
            </p>
          )}

          <div className="flex-1 relative">
            <div
              ref={fullRef}
              className="absolute inset-0"
              style={{ background: TILE_BACKDROP.outdoors }}
            />

            {/* A que distancia del trazo vas. Es la pregunta real cuando miras
                el mapa a media rodada: si te saliste o no. */}
            {offTrack != null && locateState !== "off" && (
              <div
                className="absolute top-3 left-3 px-2.5 py-1.5 rounded-lg text-xs font-[family-name:var(--font-mono)]"
                style={{
                  background: "rgba(14,15,17,0.85)",
                  color: offTrack > 100 ? "#ff6b6b" : "#EDEFF2",
                  border: `1px solid ${offTrack > 100 ? "#ff6b6b" : "#34383D"}`,
                  zIndex: 900,
                }}
              >
                {offTrack > 100
                  ? `A ${offTrack} m de la ruta`
                  : `Sobre la ruta (±${offTrack} m)`}
              </div>
            )}

            {/* Encima del control de zoom, que Leaflet pone en 800. */}
            <button
              onClick={toggleLocate}
              aria-label="Encontrarme en la ruta"
              aria-pressed={locateState !== "off"}
              className="absolute right-3 flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm cursor-pointer"
              style={{
                bottom: 92,
                zIndex: 900,
                background:
                  locateState === "following" ? LOCATE_BLUE : "rgba(14,15,17,0.85)",
                border: `1px solid ${locateState === "off" ? "#34383D" : LOCATE_BLUE}`,
                color: locateState === "following" ? "#FFFFFF" : LOCATE_BLUE,
              }}
            >
              {locateState === "off" ? <Locate size={15} /> : <LocateFixed size={15} />}
              {locateState === "free" ? "Centrar" : "Encontrarme"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
