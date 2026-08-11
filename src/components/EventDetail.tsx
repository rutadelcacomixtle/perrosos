import { useState, useRef } from "react";
import {
  ChevronLeft,
  Trash2,
  Clock,
  MapPin,
  TrendingUp,
  Gauge,
  Users,
  Image as ImageIcon,
  ExternalLink,
  Save,
  Check,
  Share2,
  Download,
} from "lucide-react";
import { SharePoster } from "./SharePoster";
import { supabase } from "../lib/supabase";
import { uploadEventImage, uploadEventGpx, gpxDownloadUrl } from "../lib/upload";
import { routeDash } from "../lib/routeStyle";
import { RouteFields, type DraftRoute } from "./RouteFields";
import { formatLongDate, formatTime12 } from "../lib/format";
import { MapPicker } from "./MapPicker";
import { RouteMap } from "./RouteMap";
import { TipoBadge } from "./EventCard";
import type { EventWithAttendees, Event, EventRoute } from "../types";
import type { User } from "@supabase/supabase-js";

const DIFICULTADES = ["Facil", "Moderada", "Dificil"] as const;
const MAX_ROUTES_COMUNIDAD = 4;

interface EventDetailProps {
  event: EventWithAttendees;
  user: User;
  onClose: () => void;
  onSaved: (event: Event) => void;
  onDeleted: () => void;
}

export function EventDetail({
  event,
  user,
  onClose,
  onSaved,
  onDeleted,
}: EventDetailProps) {
  const [editing, setEditing] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState(event.title);
  const [type, setType] = useState(event.type);
  const [time, setTime] = useState(event.time || "");
  const [place, setPlace] = useState(event.place || "");
  const [placeLat, setPlaceLat] = useState(event.place_lat);
  const [placeLng, setPlaceLng] = useState(event.place_lng);
  const [distance, setDistance] = useState(event.distance || "");
  const [elevation, setElevation] = useState(event.elevation || "");
  const [difficulty, setDifficulty] = useState(event.difficulty || "Facil");
  const [sourceUrl, setSourceUrl] = useState(event.source_url || "");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState(event.image_url);
  const [routes, setRoutes] = useState<DraftRoute[]>(
    () => event.routes.map((r) => ({ ...r, file: null }))
  );
  const [localAttendees, setLocalAttendees] = useState(event.attendees);

  const accent = event.type === "equipo" ? "#80C6FF" : "#F3443F";

  // Solo quien creo el evento puede editarlo o borrarlo: las policies RLS lo
  // impiden para los demas, pero PostgREST no devuelve error cuando la
  // operacion afecta 0 filas, asi que sin esto fallaria en silencio.
  const isOwner = event.created_by != null && event.created_by === user.id;

  const isAttending = localAttendees.some((a) => a.user_id === user.id);

  async function toggleAttend() {
    if (isAttending) {
      await supabase
        .from("event_attendees")
        .delete()
        .eq("event_id", event.id)
        .eq("user_id", user.id);
      setLocalAttendees((prev) => prev.filter((a) => a.user_id !== user.id));
    } else {
      const name = user.user_metadata?.full_name || user.user_metadata?.name || user.email || "";
      await supabase.from("profiles").upsert(
        { id: user.id, display_name: name },
        { onConflict: "id" }
      );
      await supabase.from("event_attendees").insert({
        event_id: event.id,
        user_id: user.id,
        display_name: name,
      });
      setLocalAttendees((prev) => [
        ...prev,
        { event_id: event.id, user_id: user.id, display_name: name, avatar_url: null },
      ]);
    }
  }

  function handleImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setImageUrl(reader.result as string);
    reader.readAsDataURL(file);
    setImageFile(file);
  }

  const maxRoutes = type === "equipo" ? 1 : MAX_ROUTES_COMUNIDAD;
  // Cambiar el tipo a "equipo" durante la edicion recorta a una ruta.
  const editRoutes = routes.slice(0, maxRoutes);

  // Igual que en el alta: en equipo la distancia y el desnivel viven en el
  // evento, en comunidad los lleva cada ruta.
  function handleRoutesChange(next: DraftRoute[]) {
    setRoutes(next);
    if (type !== "equipo") return;
    const first = next[0];
    if (!first) return;
    setDistance(String(first.distance_km));
    if (first.elevation_m != null) setElevation(String(first.elevation_m));
  }

  async function handleSave() {
    if (!title.trim()) return;
    setSaving(true);
    setError(null);

    const updates: Record<string, unknown> = {
      title: title.trim(),
      type,
      time: time || null,
      place: place.trim() || null,
      place_lat: placeLat,
      place_lng: placeLng,
      source_url: sourceUrl.trim() || null,
      distance: type === "equipo" ? distance || null : null,
      elevation: type === "equipo" ? elevation || null : null,
      difficulty: type === "equipo" ? difficulty : null,
    };

    // Se mandan siempre: quitar una ruta tambien es un cambio, y solo se sabe
    // comparando la lista completa. Las que ya estaban conservan su url.
    updates.routes = editRoutes.map(({ file: _file, ...route }) => route);

    const { data: updated, error: updateError } = await supabase
      .from("eventos")
      .update(updates)
      .eq("id", event.id)
      .select("*");

    if (updateError) {
      setError(updateError.message);
      setSaving(false);
      return;
    }

    // 0 filas = RLS rechazo el update sin marcar error.
    if (!updated || updated.length === 0 || !updated[0]) {
      setError("No se guardaron los cambios: solo quien creo el evento puede editarlo.");
      setSaving(false);
      return;
    }

    let saved = updated[0] as Event;

    if (imageFile) {
      const result = await uploadEventImage(imageFile, event.id);
      if ("error" in result) {
        // Los demas cambios ya se guardaron; solo fallo la imagen.
        setError(`${result.error} El resto de los cambios si se guardaron.`);
        setSaving(false);
        onSaved(saved);
        return;
      }
      await supabase
        .from("eventos")
        .update({ image_url: result.url })
        .eq("id", event.id);
      saved = { ...saved, image_url: result.url };
    }

    if (editRoutes.some((r) => r.file)) {
      const uploaded: EventRoute[] = [];
      const failed: string[] = [];

      for (const { file, ...route } of editRoutes) {
        if (!file) {
          uploaded.push(route);
          continue;
        }
        const result = await uploadEventGpx(file, event.id);
        if ("error" in result) {
          // Se sigue con las demas: la traza ya quedo guardada, asi que la ruta
          // se ve en el mapa aunque falte el archivo para descargar.
          failed.push(route.name);
          uploaded.push(route);
          continue;
        }
        uploaded.push({ ...route, url: result.url });
      }

      await supabase
        .from("eventos")
        .update({ routes: uploaded })
        .eq("id", event.id);
      saved = { ...saved, routes: uploaded };
      setRoutes(uploaded.map((r) => ({ ...r, file: null })));

      if (failed.length > 0) {
        setError(
          `No se pudo subir el archivo de ${failed.join(", ")}. El resto de los cambios si se guardaron.`
        );
        setSaving(false);
        onSaved(saved);
        return;
      }
    }

    setSaving(false);
    setEditing(false);
    onSaved(saved);
  }

  async function handleDelete() {
    if (!confirm("Eliminar este evento?")) return;
    setDeleting(true);
    setError(null);

    const { data: removed, error: deleteError } = await supabase
      .from("eventos")
      .delete()
      .eq("id", event.id)
      .select("id");

    setDeleting(false);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    // 0 filas = RLS rechazo el delete. Sin esta guarda el evento desaparecia de
    // la lista local pero seguia en la base y volvia al recargar.
    if (!removed || removed.length === 0) {
      setError("No se pudo eliminar: solo quien creo el evento puede borrarlo.");
      return;
    }

    onDeleted();
    onClose();
  }

  const errorBanner = error ? (
    <p
      className="text-xs px-3 py-2 rounded-lg"
      style={{ background: "#2a1a1a", color: "#ff6b6b" }}
    >
      {error}
    </p>
  ) : null;

  return (
    <div
      style={{ background: "#0e0f11", minHeight: "100vh" }}
      className="w-full flex justify-center"
    >
      <div className="w-full max-w-md px-4 pt-6 pb-16 font-[family-name:var(--font-body)]">
        {/* Top bar */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="p-2 rounded-full cursor-pointer"
              style={{ background: "#1D1F23", border: "1px solid #34383D" }}
              aria-label="Volver"
            >
              <ChevronLeft size={18} color="#9BA3AC" />
            </button>
            <p
              className="font-[family-name:var(--font-display)] uppercase text-lg"
              style={{ color: "#EDEFF2" }}
            >
              Detalle
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!editing && (
              <button
                onClick={() => setSharing(true)}
                className="p-2 rounded-full cursor-pointer"
                style={{ background: "#1D1F23", border: `1px solid ${accent}` }}
                aria-label="Compartir cartel"
              >
                <Share2 size={16} color={accent} />
              </button>
            )}
            {isOwner && (
              <>
                {!editing && (
                  <button
                    onClick={() => setEditing(true)}
                    className="px-3 py-1.5 rounded-md text-xs font-[family-name:var(--font-display)] uppercase tracking-wide cursor-pointer"
                    style={{ background: "#80C6FF", color: "#0e0f11" }}
                  >
                    Editar
                  </button>
                )}
                <button
                  onClick={handleDelete}
                  disabled={deleting}
                  className="p-2 rounded-full cursor-pointer"
                  style={{ background: "#1D1F23", border: "1px solid #34383D" }}
                  aria-label="Eliminar"
                >
                  <Trash2 size={16} color="#ff6b6b" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Image */}
        {imageUrl && (
          <div
            className="rounded-xl overflow-hidden mb-4"
            style={{ background: "#1D1F23" }}
          >
            <img
              src={imageUrl}
              alt={event.title}
              className="w-full object-contain"
              style={{ maxHeight: "60vh" }}
            />
          </div>
        )}

        {editing ? (
          /* Edit mode */
          <div className="flex flex-col gap-3">
            <div className="flex mb-1 rounded-md overflow-hidden" style={{ border: "1px solid #34383D" }}>
              <button
                onClick={() => setType("comunidad")}
                style={{
                  background: type === "comunidad" ? "#F3443F" : "transparent",
                  color: type === "comunidad" ? "#EDEFF2" : "#9BA3AC",
                }}
                className="flex-1 py-2 text-xs font-[family-name:var(--font-display)] uppercase tracking-wide cursor-pointer"
              >
                Comunidad
              </button>
              <button
                onClick={() => setType("equipo")}
                style={{
                  background: type === "equipo" ? "#80C6FF" : "transparent",
                  color: type === "equipo" ? "#0e0f11" : "#9BA3AC",
                }}
                className="flex-1 py-2 text-xs font-[family-name:var(--font-display)] uppercase tracking-wide cursor-pointer"
              >
                Rodada de equipo
              </button>
            </div>

            <input
              value={title}
              onChange={(ev) => setTitle(ev.target.value)}
              placeholder="Nombre de la rodada"
              style={{
                background: "#0e0f11",
                border: "1px solid #34383D",
                color: "#EDEFF2",
              }}
              className="rounded-md px-3 py-2 text-sm outline-none"
            />

            <div className="flex gap-2">
              <input
                type="time"
                value={time}
                onChange={(ev) => setTime(ev.target.value)}
                style={{
                  background: "#0e0f11",
                  border: "1px solid #34383D",
                  color: "#EDEFF2",
                }}
                className="rounded-md px-3 py-2 text-sm outline-none font-[family-name:var(--font-mono)] w-36"
              />
              <span className="flex items-center text-xs" style={{ color: "#6B747C" }}>
                hora de encuentro
              </span>
            </div>

            {type === "comunidad" && (
              <input
                value={sourceUrl}
                onChange={(ev) => setSourceUrl(ev.target.value)}
                placeholder="Enlace al post original"
                style={{
                  background: "#0e0f11",
                  border: "1px solid #34383D",
                  color: "#EDEFF2",
                }}
                className="rounded-md px-3 py-2 text-sm outline-none"
              />
            )}

            <MapPicker
              place={place}
              placeLat={placeLat}
              placeLng={placeLng}
              onPlaceChange={(p, lat, lng) => {
                setPlace(p);
                setPlaceLat(lat);
                setPlaceLng(lng);
              }}
            />

            {type === "equipo" && (
              <div
                className="flex flex-col gap-3 rounded-md p-3"
                style={{ background: "#182530", border: "1px solid #24272B" }}
              >
                <div className="flex gap-2">
                  <input
                    type="number"
                    inputMode="decimal"
                    value={distance}
                    onChange={(ev) => setDistance(ev.target.value)}
                    placeholder="Distancia (km)"
                    style={{
                      background: "#0e0f11",
                      border: "1px solid #34383D",
                      color: "#EDEFF2",
                    }}
                    className="rounded-md px-3 py-2 text-sm outline-none flex-1 min-w-0 font-[family-name:var(--font-mono)]"
                  />
                  <input
                    type="number"
                    inputMode="numeric"
                    value={elevation}
                    onChange={(ev) => setElevation(ev.target.value)}
                    placeholder="Desnivel + (m)"
                    style={{
                      background: "#0e0f11",
                      border: "1px solid #34383D",
                      color: "#EDEFF2",
                    }}
                    className="rounded-md px-3 py-2 text-sm outline-none flex-1 min-w-0 font-[family-name:var(--font-mono)]"
                  />
                </div>
                <div className="flex gap-2">
                  {DIFICULTADES.map((d) => (
                    <button
                      key={d}
                      onClick={() => setDifficulty(d)}
                      style={{
                        background: difficulty === d ? "#80C6FF" : "#0e0f11",
                        color: difficulty === d ? "#0e0f11" : "#9BA3AC",
                        border: "1px solid #34383D",
                      }}
                      className="flex-1 rounded-md py-1.5 text-xs font-[family-name:var(--font-display)] uppercase cursor-pointer"
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <button
                onClick={() => fileRef.current?.click()}
                style={{
                  background: "#1D1F23",
                  border: "1px dashed #454B52",
                }}
                className="rounded-md px-3 py-3 text-sm flex items-center justify-center gap-2 cursor-pointer w-full"
              >
                <ImageIcon size={16} color="#9BA3AC" />
                <span style={{ color: "#9BA3AC" }}>
                  {imageUrl ? "Cambiar imagen" : "Subir imagen"}
                </span>
              </button>
              {type === "equipo" && !imageUrl && (
                <p className="text-xs mt-1.5" style={{ color: "#6B747C" }}>
                  Opcional. Sin imagen se usa el logo del equipo.
                </p>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handleImage}
              className="hidden"
            />

            <RouteFields
              routes={editRoutes}
              max={maxRoutes}
              accent={type === "equipo" ? "#80C6FF" : "#F3443F"}
              onChange={handleRoutesChange}
            />

            {errorBanner}

            <div className="flex gap-2">
              <button
                onClick={() => setEditing(false)}
                className="flex-1 rounded-md px-3 py-2.5 text-sm cursor-pointer"
                style={{ background: "#1D1F23", border: "1px solid #34383D", color: "#9BA3AC" }}
              >
                Cancelar
              </button>
              <button
                onClick={handleSave}
                disabled={!title.trim() || saving}
                className="flex-1 rounded-md px-3 py-2.5 font-[family-name:var(--font-display)] uppercase tracking-wide text-sm flex items-center justify-center gap-2 disabled:cursor-not-allowed cursor-pointer"
                style={{
                  background: title.trim() ? "#80C6FF" : "#2A2D31",
                  color: "#0e0f11",
                }}
              >
                <Save size={14} /> {saving ? "Guardando..." : "Guardar"}
              </button>
            </div>
          </div>
        ) : (
          /* View mode */
          <div className="flex flex-col gap-4">
            {errorBanner}

            <div className="flex items-center gap-2">
              <TipoBadge type={event.type} />
            </div>

            <h1
              className="font-[family-name:var(--font-display)] uppercase text-2xl font-bold leading-tight"
              style={{ color: "#EDEFF2" }}
            >
              {event.title}
            </h1>

            <div
              className="rounded-xl p-4 flex flex-col gap-3"
              style={{ background: "#1D1F23", border: "1px solid #24272B" }}
            >
              <div className="flex items-center gap-2" style={{ color: "#EDEFF2" }}>
                <span className="font-[family-name:var(--font-display)] text-base font-semibold" style={{ color: accent }}>
                  {formatLongDate(event.date)}
                </span>
                {event.time && (
                  <>
                    <span style={{ color: "#34383D" }}>|</span>
                    <span className="flex items-center gap-1 text-base font-semibold" style={{ color: accent }}>
                      <Clock size={14} /> {formatTime12(event.time)}
                    </span>
                  </>
                )}
              </div>

              {event.place && (
                <div className="flex items-start gap-2" style={{ color: "#9BA3AC" }}>
                  <MapPin size={14} className="mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    {event.type === "equipo" && (
                      <p className="text-xs mb-0.5" style={{ color: "#6B747C" }}>Punto de reunión</p>
                    )}
                    <p className="text-sm">{event.place}</p>
                    {event.place_lat != null && event.place_lng != null && (
                      <a
                        href={`https://www.google.com/maps?q=${event.place_lat},${event.place_lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-xs mt-1"
                        style={{ color: "#80C6FF" }}
                      >
                        <ExternalLink size={10} /> Como llegar
                      </a>
                    )}
                  </div>
                </div>
              )}

              {event.type === "equipo" && (
                <div
                  className="flex flex-wrap items-center gap-3 pt-2"
                  style={{ borderTop: "1px solid #24272B" }}
                >
                  {event.distance && (
                    <span className="flex items-center gap-1 text-sm font-[family-name:var(--font-mono)]" style={{ color: "#80C6FF" }}>
                      <TrendingUp size={12} /> {event.distance} km
                    </span>
                  )}
                  {event.elevation && (
                    <span className="text-sm font-[family-name:var(--font-mono)]" style={{ color: "#80C6FF" }}>
                      +{event.elevation} m
                    </span>
                  )}
                  {event.difficulty && (
                    <span className="flex items-center gap-1 text-sm font-[family-name:var(--font-mono)]" style={{ color: "#80C6FF" }}>
                      <Gauge size={12} /> {event.difficulty}
                    </span>
                  )}
                </div>
              )}

              {event.source_url && (
                <a
                  href={event.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-xs pt-2"
                  style={{ color: "#80C6FF", borderTop: "1px solid #24272B" }}
                >
                  <ExternalLink size={10} /> Ver publicacion original
                </a>
              )}
            </div>

            {event.routes.length > 0 && (
              <div className="flex flex-col gap-2">
                <RouteMap routes={event.routes} accent={accent} />
                {event.routes.map((route, i) => (
                  <div
                    key={i}
                    className="rounded-xl p-3 flex items-center gap-3"
                    style={{ background: "#1D1F23", border: "1px solid #24272B" }}
                  >
                    {event.routes.length > 1 && (
                      <svg width="18" height="10" className="shrink-0" aria-hidden>
                        <line
                          x1="1" y1="5" x2="17" y2="5"
                          stroke={accent} strokeWidth="2.5" strokeLinecap="round"
                          strokeDasharray={routeDash(i) || undefined}
                        />
                      </svg>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm truncate" style={{ color: "#EDEFF2" }}>
                        {route.name}
                      </p>
                      <p
                        className="text-xs font-[family-name:var(--font-mono)]"
                        style={{ color: accent }}
                      >
                        {route.distance_km} km
                        {route.elevation_m != null && `   ·   +${route.elevation_m} m`}
                      </p>
                    </div>
                    {route.url && (
                      <a
                        href={gpxDownloadUrl(route.url, event.title, route.name)}
                        aria-label={`Descargar ${route.name}`}
                        className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg shrink-0 cursor-pointer"
                        style={{ border: `1px solid ${accent}`, color: accent }}
                      >
                        <Download size={13} /> GPX
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}

            <button
              onClick={toggleAttend}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-[family-name:var(--font-display)] uppercase tracking-wide cursor-pointer"
              style={{
                background: isAttending ? accent : "transparent",
                color: isAttending ? "#0e0f11" : (event.type === "equipo" ? "#80C6FF" : "#EDEFF2"),
                border: `1px solid ${accent}`,
              }}
            >
              {isAttending ? <><Check size={16} /> Voy a asistir</> : "Asistiré"}
            </button>

            {localAttendees.length > 0 && (
              <div
                className="rounded-xl p-4"
                style={{ background: "#1D1F23", border: "1px solid #24272B" }}
              >
                <p className="text-xs font-[family-name:var(--font-display)] uppercase tracking-wide mb-2" style={{ color: "#9BA3AC" }}>
                  <Users size={12} className="inline mr-1" style={{ color: accent }} />
                  Asisten ({localAttendees.length})
                </p>
                <div className="flex flex-col gap-1.5">
                  {localAttendees.map((a) => (
                    <div key={a.user_id} className="flex items-center gap-2">
                      <div
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0"
                        style={{ background: accent, color: event.type === "equipo" ? "#0e0f11" : "#EDEFF2" }}
                      >
                        {(a.display_name || "?").charAt(0).toUpperCase()}
                      </div>
                      <span className="text-sm" style={{ color: "#EDEFF2" }}>
                        {a.display_name}
                      </span>
                      {a.user_id === user.id && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full" style={{ background: accent, color: event.type === "equipo" ? "#0e0f11" : "#EDEFF2" }}>
                          Tú
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {sharing && (
        <SharePoster
          event={{ ...event, attendees: localAttendees }}
          onClose={() => setSharing(false)}
        />
      )}
    </div>
  );
}
