import { supabase } from "./supabase";
import { uploadEventImage, uploadEventGpx, removeEventImage } from "./upload";
import type { DraftRoute } from "../components/RouteFields";
import type { Event } from "../types";

export interface SavedFiles {
  event: Event;
  /** Las rutas ya subidas vuelven con `file: null`; las que fallaron lo conservan. */
  drafts: DraftRoute[];
  /** `null` si la imagen ya se subio; el archivo si hay que reintentarlo. */
  imageFile: File | null;
  /** Vacio si todo salio bien. */
  errors: string[];
}

/**
 * Sube la imagen y los .gpx de un evento que ya esta en la base. Lo comparten el
 * alta y la edicion.
 *
 * No se detiene al primer fallo, y devuelve lo que quedo pendiente para que
 * "Guardar" reintente solo eso en vez de volver a empezar.
 */
export async function saveEventFiles(
  event: Event,
  imageFile: File | null,
  drafts: DraftRoute[]
): Promise<SavedFiles> {
  const errors: string[] = [];
  let saved = event;
  let pendingImage = imageFile;
  let pendingDrafts = drafts;

  if (imageFile) {
    const result = await uploadEventImage(imageFile, event.id);
    if ("error" in result) {
      errors.push(result.error);
    } else {
      const { error } = await supabase
        .from("eventos")
        .update({ image_url: result.url })
        .eq("id", event.id);
      if (error) {
        errors.push(`No se pudo guardar la imagen: ${error.message}.`);
      } else {
        // La anterior se borra solo cuando el evento ya apunta a la nueva.
        if (event.image_url) await removeEventImage(event.image_url);
        saved = { ...saved, image_url: result.url };
        pendingImage = null;
      }
    }
  }

  if (drafts.some((d) => d.file)) {
    const uploaded: DraftRoute[] = [];
    const failed: string[] = [];

    for (const draft of drafts) {
      if (!draft.file) {
        uploaded.push(draft);
        continue;
      }
      const result = await uploadEventGpx(draft.file, event.id);
      if ("error" in result) {
        // Se sigue con las demas: la traza ya quedo guardada, asi que la ruta se
        // ve en el mapa aunque falte el archivo para descargar.
        failed.push(draft.name);
        uploaded.push(draft);
        continue;
      }
      uploaded.push({ ...draft, url: result.url, file: null });
    }

    const routes = uploaded.map(({ file: _file, ...route }) => route);
    const { error } = await supabase
      .from("eventos")
      .update({ routes })
      .eq("id", event.id);

    if (error) {
      errors.push(`No se pudieron guardar las rutas: ${error.message}.`);
    } else {
      saved = { ...saved, routes };
      pendingDrafts = uploaded;
      if (failed.length > 0) {
        errors.push(`No se pudo subir el archivo de ${failed.join(", ")}.`);
      }
    }
  }

  return {
    event: saved,
    drafts: pendingDrafts,
    imageFile: pendingImage,
    // Los mensajes de Supabase llegan sin punto final y aqui se encadenan.
    errors: errors.map((e) => e.replace(/[.\s]*$/, ".")),
  };
}
