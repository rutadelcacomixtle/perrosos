const STADIA_KEY = import.meta.env.VITE_STADIA_API_KEY as string | undefined;

// Stadia si hay key, CARTO si no. Vive aqui y no en MapPicker porque el mapa de
// la ruta en el detalle usa exactamente el mismo fondo, y tener dos copias
// significa que un dia una de las dos se queda con las teselas viejas.
export function getTileLayer(L: typeof import("leaflet")) {
  if (STADIA_KEY) {
    return L.tileLayer(
      `https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png?api_key=${STADIA_KEY}`,
      { attribution: "&copy; OpenStreetMap, &copy; Stadia Maps", maxZoom: 20 }
    );
  }
  return L.tileLayer(
    "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
    { attribution: "&copy; OpenStreetMap, &copy; CARTO", maxZoom: 19, subdomains: "abcd" }
  );
}
