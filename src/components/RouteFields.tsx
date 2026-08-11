import { useRef, useState } from "react";
import { Route, X, Plus } from "lucide-react";
import { parseGpxFile } from "../lib/gpx";
import { byDistanceDesc, routeColor } from "../lib/routeStyle";
import { RouteSwatch } from "./RouteSwatch";
import type { EventRoute } from "../types";

/** Una ruta en el formulario. `file` es null cuando ya está subida. */
export interface DraftRoute extends EventRoute {
  file: File | null;
}

interface RouteFieldsProps {
  routes: DraftRoute[];
  /** 1 en rodadas de equipo; en comunidad varias. */
  max: number;
  accent: string;
  onChange: (routes: DraftRoute[]) => void;
}

// El nombre del archivo suele ser el del cartel ("ruta-larga-60k.gpx"), así que
// es mejor propuesta que un "Ruta 2" genérico. Igual queda editable.
function nameFromFile(fileName: string, index: number): string {
  const base = fileName.replace(/\.gpx$/i, "").replace(/[-_]+/g, " ").trim();
  if (!base) return `Ruta ${index + 1}`;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

export function RouteFields({ routes, max, accent, onChange }: RouteFieldsProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const multiple = max > 1;

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Se limpia el input para que elegir el mismo archivo otra vez vuelva a
    // disparar el change (si no, el segundo intento no hace nada).
    e.target.value = "";
    if (!file) return;
    setError(null);

    const result = await parseGpxFile(file);
    if ("error" in result) {
      setError(result.error);
      return;
    }

    const draft: DraftRoute = {
      name: nameFromFile(file.name, routes.length),
      url: null,
      track: result.track,
      distance_km: result.distanceKm,
      elevation_m: result.elevationGain,
      file,
    };

    // Se guardan ordenadas de la mas larga a la mas corta: el color de cada una
    // depende de su puesto, no del orden en que se eligieron los archivos.
    onChange(multiple ? byDistanceDesc([...routes, draft]) : [draft]);
  }

  function rename(index: number, name: string) {
    onChange(routes.map((r, i) => (i === index ? { ...r, name } : r)));
  }

  function remove(index: number) {
    onChange(routes.filter((_, i) => i !== index));
    setError(null);
  }

  return (
    <div className="flex flex-col gap-2">
      {routes.map((route, i) => (
        <div
          key={i}
          className="rounded-md p-2.5 flex items-center gap-2.5"
          style={{ background: "#1D1F23", border: "1px solid #24272B" }}
        >
          {multiple && (
            <RouteSwatch index={i} count={routes.length} accent={accent} />
          )}
          <div className="flex-1 min-w-0 flex flex-col gap-1">
            <input
              value={route.name}
              onChange={(e) => rename(i, e.target.value)}
              placeholder="Nombre de la ruta"
              style={{
                background: "#0e0f11",
                border: "1px solid #34383D",
                color: "#EDEFF2",
              }}
              className="rounded px-2 py-1 text-sm outline-none w-full"
            />
            <span
              className="text-xs font-[family-name:var(--font-mono)]"
              style={{ color: routeColor(i, routes.length, accent) }}
            >
              {route.distance_km} km
              {route.elevation_m != null && `   ·   +${route.elevation_m} m`}
            </span>
          </div>
          <button
            onClick={() => remove(i)}
            aria-label={`Quitar ${route.name}`}
            className="cursor-pointer shrink-0 self-start"
          >
            <X size={16} color="#9BA3AC" />
          </button>
        </div>
      ))}

      {routes.length < max && (
        <button
          onClick={() => inputRef.current?.click()}
          style={{ background: "#1D1F23", border: "1px dashed #454B52" }}
          className="rounded-md px-3 py-3 text-sm flex items-center justify-center gap-2 cursor-pointer w-full"
        >
          {routes.length === 0 ? (
            <Route size={16} color="#9BA3AC" />
          ) : (
            <Plus size={16} color="#9BA3AC" />
          )}
          <span style={{ color: "#9BA3AC" }}>
            {routes.length === 0 ? "Subir ruta (.gpx)" : "Agregar otra ruta"}
          </span>
        </button>
      )}

      {error ? (
        <p className="text-xs" style={{ color: "#ff6b6b" }}>
          {error}
        </p>
      ) : (
        routes.length === 0 && (
          <p className="text-xs" style={{ color: "#6B747C" }}>
            Opcional.{" "}
            {multiple
              ? "Si la carrera tiene varias distancias, sube un GPX por cada una."
              : "Se puede cargar en Garmin, Wahoo o Strava."}
          </p>
        )
      )}

      <input
        ref={inputRef}
        type="file"
        // Por extensión y no por MIME: en iOS el .gpx sale de la app Archivos y
        // llega con `type` vacío.
        accept=".gpx,application/gpx+xml"
        onChange={handleFile}
        className="hidden"
      />
    </div>
  );
}
