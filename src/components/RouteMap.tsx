import { useEffect, useMemo, useRef, useState } from "react";
import { Maximize2 } from "lucide-react";
import type L from "leaflet";
import {
  getTileLayer, TILE_CASING, TILE_BACKDROP, type TileStyle,
} from "../lib/tiles";
import { routeColor, byDistanceDesc } from "../lib/routeStyle";
import { RouteSwatch } from "./RouteSwatch";
import type { EventRoute } from "../types";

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

  // Sin memo, `filter` devuelve un arreglo nuevo en cada render y los efectos
  // destruirían y recrearían el mapa sin parar.
  // Ordenadas de la más larga a la más corta: el color depende del puesto, no
  // del orden en que se subieron los archivos.
  const drawable = useMemo(
    () => byDistanceDesc(routes.filter((r) => r.track.length > 1)),
    [routes]
  );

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

      fullMapRef.current = map;
      setTimeout(() => map.invalidateSize(), 200);
    });

    return () => {
      cancelled = true;
      fullMapRef.current?.remove();
      fullMapRef.current = null;
    };
  }, [drawable, accent, isFullScreen]);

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
          <div
            ref={fullRef}
            className="flex-1"
            style={{ background: TILE_BACKDROP.outdoors }}
          />
        </div>
      )}
    </>
  );
}
