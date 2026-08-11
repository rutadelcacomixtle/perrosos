const STADIA_KEY = import.meta.env.VITE_STADIA_API_KEY as string | undefined;

/**
 * `dark` es el fondo de toda la app. `outdoors` trae curvas de nivel, senderos
 * y sombreado de relieve sobre fondo claro, y se usa solo en el mapa de rutas a
 * pantalla completa: es donde de verdad importa ver dónde sube y dónde baja.
 */
export type TileStyle = "dark" | "outdoors";

/**
 * Color del contorno del trazo para cada fondo. El halo es lo que hace que un
 * mismo color de ruta se lea sobre cualquier mapa, así que tiene que invertirse
 * con las teselas: oscuro sobre el mapa oscuro, blanco sobre el claro.
 */
export const TILE_CASING: Record<TileStyle, string> = {
  dark: "#0e0f11",
  outdoors: "#FFFFFF",
};

/**
 * Color del contenedor por debajo de las teselas. Se ve mientras cargan y al
 * arrastrar más allá de lo descargado; si no acompaña al estilo, en el mapa
 * claro asoman parches negros.
 */
export const TILE_BACKDROP: Record<TileStyle, string> = {
  dark: "#17181B",
  outdoors: "#EFEBE4",
};

// Stadia si hay key, CARTO si no. Vive aqui y no en MapPicker porque los mapas
// de la app comparten fondo, y tener dos copias significa que un dia una de las
// dos se queda con las teselas viejas.
//
// Sin key no hay equivalente de Outdoors: CARTO no sirve relieve. Se cae a
// Positron, que al menos conserva el fondo claro y el contraste del trazo.
export function getTileLayer(
  L: typeof import("leaflet"),
  style: TileStyle = "dark"
) {
  const attribution = "&copy; OpenStreetMap, &copy; Stadia Maps";

  if (STADIA_KEY) {
    const slug = style === "outdoors" ? "outdoors" : "alidade_smooth_dark";
    return L.tileLayer(
      `https://tiles.stadiamaps.com/tiles/${slug}/{z}/{x}/{y}{r}.png?api_key=${STADIA_KEY}`,
      { attribution, maxZoom: 20 }
    );
  }

  const slug = style === "outdoors" ? "light_all" : "dark_all";
  return L.tileLayer(
    `https://{s}.basemaps.cartocdn.com/${slug}/{z}/{x}/{y}{r}.png`,
    {
      attribution: "&copy; OpenStreetMap, &copy; CARTO",
      maxZoom: 19,
      subdomains: "abcd",
    }
  );
}
