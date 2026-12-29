import { supabase } from "./supabase";

const BUCKET = "event-images";
const MAX_SIZE = 2 * 1024 * 1024; // 2MB
const MAX_DIMENSION = 1600; // px del lado mas largo
const QUALITIES = [0.85, 0.7, 0.55];

export type UploadResult = { url: string } | { error: string };

// Reescala y recomprime a JPEG hasta que quepa en MAX_SIZE. Las fotos de celular
// pasan de 2MB casi siempre, asi que sin esto la mayoria de las imagenes no se
// podrian subir.
async function compressImage(file: File): Promise<Blob | null> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return null;
  }
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  for (const quality of QUALITIES) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality)
    );
    if (blob && blob.size <= MAX_SIZE) return blob;
  }
  return null;
}

export async function uploadEventImage(
  file: File,
  eventId: string
): Promise<UploadResult> {
  let body: Blob = file;
  let ext = (file.name.split(".").pop() ?? "jpg").toLowerCase();
  let contentType = file.type || "image/jpeg";

  if (file.size > MAX_SIZE) {
    let compressed: Blob | null = null;
    try {
      compressed = await compressImage(file);
    } catch {
      // createImageBitmap no pudo decodificar el archivo (p. ej. un HEIC en un
      // navegador que no lo soporta).
      return {
        error: "No se pudo leer la imagen. Intenta con un JPG o PNG.",
      };
    }
    if (!compressed) {
      return {
        error: "La imagen es demasiado pesada incluso comprimida. Usa una mas ligera.",
      };
    }
    body = compressed;
    ext = "jpg";
    contentType = "image/jpeg";
  }

  // Nombre nuevo en cada subida, igual que los .gpx. Con el nombre fijo,
  // reemplazar la imagen exigia permiso de UPDATE en Storage (solo hay de INSERT
  // y DELETE) y la URL no cambiaba, asi que el cache seguia sirviendo la vieja.
  const path = `${eventId}-${crypto.randomUUID().slice(0, 8)}.${ext}`;

  const { error } = await supabase.storage.from(BUCKET).upload(path, body, {
    contentType,
  });

  if (error) {
    return { error: `No se pudo subir la imagen: ${error.message}` };
  }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return { url: data.publicUrl };
}

// Borra una imagen ya reemplazada. Si falla solo queda un archivo huerfano, que no
// vale un error en pantalla: el evento ya apunta a la nueva.
export async function removeEventImage(url: string): Promise<void> {
  const path = url.split(`/object/public/${BUCKET}/`)[1]?.split("?")[0];
  if (!path) return;
  const { error } = await supabase.storage
    .from(BUCKET)
    .remove([decodeURIComponent(path)]);
  if (error) console.error("No se pudo borrar la imagen anterior:", error.message);
}

// Un GPX de una rodada larga grabado a 1 Hz ronda 1-2 MB de XML; 10 MB deja
// margen de sobra y ataja el caso de que alguien elija el archivo equivocado.
const MAX_GPX_SIZE = 10 * 1024 * 1024;

// Sin comprimir ni tocar: el archivo tiene que llegar intacto al ciclocomputador
// de quien lo descargue. Lo que se dibuja en la app sale de `EventRoute.track`,
// que se calcula aparte en lib/gpx.ts.
//
// El nombre lleva un sufijo aleatorio y no el indice de la ruta: con el indice,
// borrar la ruta corta y subir otra reescribiria el archivo de la larga.
export async function uploadEventGpx(
  file: File,
  eventId: string
): Promise<UploadResult> {
  if (file.size > MAX_GPX_SIZE) {
    return { error: "El archivo GPX es demasiado pesado (mas de 10 MB)." };
  }

  const path = `${eventId}-${crypto.randomUUID().slice(0, 8)}.gpx`;

  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    contentType: "application/gpx+xml",
  });

  if (error) {
    return { error: `No se pudo subir la ruta: ${error.message}` };
  }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return { url: data.publicUrl };
}

// El atributo `download` de un <a> lo ignora el navegador cuando el archivo es
// de otro origen, y Storage lo es: sin esto el .gpx se abre como XML en una
// pestana nueva en vez de descargarse. `?download=` hace que Storage mande el
// Content-Disposition: attachment.
export function gpxDownloadUrl(
  gpxUrl: string,
  title: string,
  routeName?: string
): string {
  const slug = (s: string) => s.trim().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-");
  const parts = [slug(title), routeName ? slug(routeName) : ""].filter(Boolean);
  const name = parts.join("-") || "ruta";
  return `${gpxUrl}?download=${encodeURIComponent(`${name}.gpx`)}`;
}
