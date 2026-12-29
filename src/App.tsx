import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import { Clock, MapPin, Users, TrendingUp, Gauge, ChevronDown, ChevronUp, Check, RefreshCw } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import { todayKey, formatLongDate, formatTime12 } from "./lib/format";
import { setAttendance, applyAttendance } from "./lib/attendance";
import { authLink } from "./lib/authLink";
import { cleanUrl, eventIdFromUrl, syncEventUrl } from "./lib/eventLink";
import { AuthScreen } from "./components/AuthScreen";
import { Header, ElevationDivider } from "./components/Header";
import { Calendar } from "./components/Calendar";
import { Sticker, TipoBadge } from "./components/EventCard";
import { EventModal } from "./components/EventModal";
import { GuestDay } from "./components/GuestDay";
import { EventDetail } from "./components/EventDetail";
import { ProfileScreen } from "./components/ProfileScreen";
import { BadgeStudio } from "./components/BadgeStudio";
import { TrainingPlan } from "./components/TrainingPlan";
import type { EventWithAttendees, Event, EventAttendee } from "./types";

const INITIAL_VISIBLE = 3;

// El generador de insignias no cuelga de ninguna parte de la interfaz: es una
// herramienta de administrador, no una funcion de la app. Se abre escribiendo
// la ruta a mano.
const STUDIO_HASH = "#insignias";
const PLAN_HASH = "#plan";
const SCREEN_HASHES = [STUDIO_HASH, PLAN_HASH];

const EXPIRED_LINK = {
  recovery: "El enlace ya venció o ya se usó. Pide otro aquí.",
  confirm: "El enlace ya venció o ya se usó. Si ya confirmaste tu cuenta, inicia sesión.",
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  // `user` en null es ambiguo: significa "no hay sesion" y tambien "todavia no
  // se". Sin esta bandera el primer render pinta AuthScreen y lo cambia un tick
  // despues, cuando getSession resuelve; se ve como un parpadeo del login al
  // abrir la app.
  // Para que se pide la cuenta. El calendario se ve sin sesion; el login solo
  // aparece cuando alguien quiere hacer algo que la necesita. No se limpia nada
  // mas al abrirlo, asi que al entrar se vuelve justo a donde se estaba.
  const [loginReason, setLoginReason] = useState<string | null>(() =>
    authLink === "recovery-expired" || authLink === "confirm-expired"
      ? "confirmar tu asistencia"
      : null
  );
  // Se llego con el enlace del correo de recuperacion y falta elegir contraseña.
  const [recovering, setRecovering] = useState(authLink === "recovery");
  // Que enlace de correo llego vencido; se olvida al cerrar el login.
  const [expiredLink, setExpiredLink] = useState<keyof typeof EXPIRED_LINK | null>(() =>
    authLink === "recovery-expired" ? "recovery" : authLink === "confirm-expired" ? "confirm" : null
  );
  const [authReady, setAuthReady] = useState(false);
  const [events, setEvents] = useState<EventWithAttendees[]>([]);
  const [modalDate, setModalDate] = useState<string | null>(null);
  const [showProfile, setShowProfile] = useState(false);
  const [showAllUpcoming, setShowAllUpcoming] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<EventWithAttendees | null>(null);
  // Evento pedido por el enlace, hasta que cargan los datos y se puede abrir.
  const [linkedEventId, setLinkedEventId] = useState(eventIdFromUrl);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showExitToast, setShowExitToast] = useState(false);
  const [alertText, setAlertText] = useState<string | null>(null);
  const attendBusyRef = useRef(false);
  const [hash, setHash] = useState(() => window.location.hash);
  const backSwipeCountRef = useRef(0);
  const backSwipeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stateRef = useRef({ hash, recovering, loginReason, selectedEvent, showProfile, modalDate });
  stateRef.current = { hash, recovering, loginReason, selectedEvent, showProfile, modalDate };

  useEffect(() => {
    // Espera a la sesion porque el enlace de confirmacion de correo trae el token
    // en el hash, y Supabase tiene que leerlo antes de que aqui se limpie la URL.
    if (!authReady) return;

    // Si se entro directo a una pantalla con hash, la entrada de abajo se deja
    // limpia: si no, volver a ella reabriria la pantalla que se acaba de cerrar.
    const entryUrl = location.href;
    history.replaceState(null, "", cleanUrl());
    history.pushState({ screen: "home" }, "", entryUrl);

    const onPopState = () => {
      const { hash: openHash, recovering: recov, loginReason: login, selectedEvent: sel, showProfile: prof, modalDate: mod } = stateRef.current;

      // Escribir un hash a mano tambien dispara popstate, pero es una entrada
      // nueva y no un "atras": la abre el listener de hashchange.
      if (location.hash !== openHash && SCREEN_HASHES.includes(location.hash)) return;

      if (SCREEN_HASHES.includes(openHash)) {
        history.pushState({ screen: "home" }, "", cleanUrl());
        setHash("");
      } else if (recov) {
        history.pushState({ screen: "home" }, "");
        setRecovering(false);
      } else if (login) {
        history.pushState({ screen: "home" }, "");
        setLoginReason(null);
        setExpiredLink(null);
      } else if (sel) {
        history.pushState({ screen: "home" }, "");
        setSelectedEvent(null);
      } else if (prof) {
        history.pushState({ screen: "home" }, "");
        setShowProfile(false);
      } else if (mod) {
        history.pushState({ screen: "home" }, "");
        setModalDate(null);
      } else {
        backSwipeCountRef.current += 1;
        if (backSwipeCountRef.current >= 2) {
          if (backSwipeTimerRef.current) clearTimeout(backSwipeTimerRef.current);
          backSwipeCountRef.current = 0;
          setShowExitToast(false);
          // window.close() solo funciona si la ventana la abrio un script o en
          // PWA standalone; en una pestana normal no hace nada. Como esta vez no
          // reponemos el sentinel, history.back() sale de la app hacia la pagina
          // anterior, que es lo que el usuario espera del gesto.
          window.close();
          history.back();
          return;
        }
        history.pushState({ screen: "home" }, "");
        setShowExitToast(true);
        if (backSwipeTimerRef.current) clearTimeout(backSwipeTimerRef.current);
        backSwipeTimerRef.current = setTimeout(() => {
          backSwipeCountRef.current = 0;
          setShowExitToast(false);
        }, 2500);
      }
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [authReady]);

  useEffect(() => {
    const onHash = () => setHash(window.location.hash);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setAuthReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setAuthReady(true);
    });

    return () => subscription.unsubscribe();
  }, []);

  const userId = user?.id;

  useEffect(() => {
    if (userId) {
      setLoginReason(null);
      setExpiredLink(null);
    } else {
      setShowProfile(false);
    }
  }, [userId]);

  // El enlace parecia bueno pero Supabase no abrio la sesion.
  useEffect(() => {
    if (!authReady || userId || !recovering) return;
    setRecovering(false);
    setExpiredLink("recovery");
    setLoginReason("confirmar tu asistencia");
  }, [authReady, userId, recovering]);

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    setLoadError(null);

    const { data: eventos, error: eventosError } = await supabase
      .from("eventos")
      .select("*")
      .order("date", { ascending: true });

    if (eventosError || !eventos) {
      setLoadError(
        eventosError?.message ?? "No se pudieron cargar los eventos."
      );
      setLoading(false);
      return;
    }

    const eventIds = eventos.map((e) => e.id);

    const { data: attendeesRows, error: attendeesError } = await supabase
      .from("event_attendees")
      // Sin cuenta no se piden nombres: la base se los niega a `anon`
      // (restrict-anon-names.sql) y pedirlos haria fallar la carga.
      .select(
        (userId
          ? "event_id, user_id, display_name, avatar_url, profiles(display_name)"
          : "event_id, user_id") as "event_id, user_id, display_name, avatar_url"
      )
      .in("event_id", eventIds);

    if (attendeesError) {
      setLoadError(attendeesError.message);
      setLoading(false);
      return;
    }

    // El nombre bueno es el del perfil; el de la fila es una copia de cuando se
    // confirmo y no cambia si la persona se renombra.
    const rows = (attendeesRows ?? []) as (EventAttendee & {
      profiles?: { display_name: string | null } | null;
    })[];
    const attendeesByEvent: Record<string, typeof rows> = {};
    for (const row of rows) {
      (attendeesByEvent[row.event_id] ??= []).push(row);
    }

    const merged: EventWithAttendees[] = eventos.map((e) => ({
      ...e,
      // Las filas creadas antes de add-routes.sql, y los payloads de realtime
      // que llegan sin la columna, traen `routes` undefined. Se normaliza aqui,
      // que es por donde entran todos los eventos, para que ningun componente
      // tenga que defenderse por su cuenta.
      routes: e.routes ?? [],
      attendees: (attendeesByEvent[e.id] ?? []).map((a) => ({
        event_id: a.event_id,
        user_id: a.user_id,
        display_name: a.profiles?.display_name || a.display_name || null,
        avatar_url: a.avatar_url ?? null,
      })),
    }));

    setEvents(merged);
    setLoading(false);
  }, [userId]);

  // Se repite al entrar o salir porque los nombres dependen de tener cuenta.
  useEffect(() => {
    if (authReady) fetchEvents();
  }, [authReady, fetchEvents]);

  useEffect(() => {
    if (!linkedEventId || loading || loadError) return;
    const linked = events.find((e) => e.id === linkedEventId);
    if (linked) setSelectedEvent(linked);
    else setAlertText("Este evento ya no existe. Aqui esta el calendario.");
    setLinkedEventId(null);
  }, [linkedEventId, loading, loadError, events]);

  // La barra siempre apunta al evento abierto: sirve copiarla y recargar no lo
  // cierra. Espera a que se resuelva el enlace de entrada para no borrarlo antes.
  const openEventId = selectedEvent?.id ?? null;
  useEffect(() => {
    if (authReady && !linkedEventId) syncEventUrl(openEventId);
    // `hash` y `loginReason` van porque cerrarlos con "atras" cambia la barra
    // aunque el evento abierto siga siendo el mismo.
  }, [authReady, linkedEventId, openEventId, hash, loginReason, recovering]);

  // Alta y edicion aplican el cambio de inmediato en vez de esperar el evento de
  // realtime; si el canal se cae, el usuario igual ve lo que acaba de guardar.
  // El id se deduplica porque realtime tambien va a mandar la misma fila.
  const upsertEvent = useCallback((raw: Event) => {
    const incoming: Event = { ...raw, routes: raw.routes ?? [] };
    setEvents((prev) => {
      const existing = prev.find((e) => e.id === incoming.id);
      const next = existing
        ? prev.map((e) => (e.id === incoming.id ? { ...e, ...incoming } : e))
        : [...prev, { ...incoming, attendees: [] }];
      return next.sort((a, b) => a.date.localeCompare(b.date));
    });
  }, []);

  useEffect(() => {
    const channel = supabase
      .channel("db-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "eventos" },
        (payload) => {
          if (payload.eventType === "INSERT") {
            upsertEvent(payload.new as Event);
          } else if (payload.eventType === "UPDATE") {
            const next = payload.new as Event;
            setEvents((prev) =>
              prev.map((ev) =>
                ev.id === next.id
                  ? { ...ev, ...next, routes: next.routes ?? [] }
                  : ev
              )
            );
          } else if (payload.eventType === "DELETE") {
            setEvents((prev) =>
              prev.filter((e) => e.id !== payload.old.id)
            );
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "event_attendees" },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const row = payload.new as { event_id: string; user_id: string; display_name: string | null; avatar_url: string | null };
            setEvents((prev) =>
              prev.map((ev) =>
                ev.id === row.event_id
                  ? {
                      ...ev,
                      attendees: ev.attendees.some((a) => a.user_id === row.user_id)
                        ? ev.attendees
                        : [...ev.attendees, { event_id: row.event_id, user_id: row.user_id, display_name: row.display_name, avatar_url: row.avatar_url }],
                    }
                  : ev
              )
            );
          } else if (payload.eventType === "DELETE") {
            const row = payload.old as { event_id: string; user_id: string };
            setEvents((prev) =>
              prev.map((ev) =>
                ev.id === row.event_id
                  ? { ...ev, attendees: ev.attendees.filter((a) => a.user_id !== row.user_id) }
                  : ev
              )
            );
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [upsertEvent]);

  useEffect(() => {
    if (!alertText) return;
    const timer = setTimeout(() => setAlertText(null), 4000);
    return () => clearTimeout(timer);
  }, [alertText]);

  const upcoming = useMemo(() => {
    const now = todayKey();
    return events.filter((e) => e.date >= now);
  }, [events]);

  const visibleUpcoming = useMemo(
    () => upcoming.slice(0, showAllUpcoming ? upcoming.length : INITIAL_VISIBLE),
    [upcoming, showAllUpcoming]
  );

  const groupedUpcoming = useMemo(() => {
    const groups: { date: string; events: EventWithAttendees[] }[] = [];
    for (const e of visibleUpcoming) {
      const last = groups[groups.length - 1];
      if (last && last.date === e.date) {
        last.events.push(e);
      } else {
        groups.push({ date: e.date, events: [e] });
      }
    }
    return groups;
  }, [visibleUpcoming]);

  const dayEventsForModal = modalDate
    ? events.filter((e) => e.date === modalDate)
    : [];

  // El generador solo dibuja, no lee nada de
  // Supabase, y asi se puede usar sin iniciar sesion.
  if (hash === STUDIO_HASH) {
    return (
      <BadgeStudio
        onClose={() => {
          history.replaceState(history.state, "", cleanUrl());
          setHash("");
        }}
      />
    );
  }

  if (hash === PLAN_HASH) {
    return (
      <TrainingPlan
        events={events}
        onClose={() => {
          history.replaceState(history.state, "", cleanUrl());
          setHash("");
        }}
      />
    );
  }

  // Continua el splash del sistema (mismo fondo, mismo logo) mientras Supabase
  // dice si hay sesion. Si el token esta vencido esto dura lo que tarde el
  // refresh por red, asi que no puede quedar en blanco.
  // Con un enlace a un evento se espera tambien a los datos, para no ensenar el
  // calendario un instante antes de abrirlo.
  if (!authReady || (linkedEventId && !loadError)) {
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ background: "#0e0f11" }}
      >
        <img
          src="/perrosos-logo.svg"
          alt=""
          className="h-24 w-24 animate-pulse"
        />
      </div>
    );
  }

  if (user && recovering) {
    return (
      <AuthScreen
        key="new-password"
        reason=""
        initialMode="new-password"
        accountEmail={user.email}
        onBack={() => setRecovering(false)}
      />
    );
  }

  if (!user && loginReason) {
    return (
      <AuthScreen
        reason={loginReason}
        initialMode={expiredLink === "recovery" ? "forgot" : "login"}
        initialError={expiredLink && EXPIRED_LINK[expiredLink]}
        eventId={openEventId}
        onBack={() => {
          setLoginReason(null);
          setExpiredLink(null);
        }}
      />
    );
  }

  async function toggleAttend(e: EventWithAttendees) {
    if (!user) {
      setLoginReason("confirmar tu asistencia");
      return;
    }
    if (attendBusyRef.current) return;
    attendBusyRef.current = true;
    const isAttending = e.attendees.some((a) => a.user_id === user?.id);
    const result = await setAttendance(e.id, user, !isAttending);
    attendBusyRef.current = false;
    if ("error" in result) {
      setAlertText(result.error);
      return;
    }
    setAlertText(null);
    setEvents((prev) =>
      prev.map((ev) =>
        ev.id === e.id
          ? { ...ev, attendees: applyAttendance(ev.attendees, user.id, result.attendee) }
          : ev
      )
    );
  }

  if (user && showProfile) {
    return (
      <div
        style={{ background: "#0e0f11", color: "#EDEFF2", minHeight: "100vh" }}
        className="w-full flex justify-center"
      >
        <ProfileScreen
          user={user}
          onBack={() => setShowProfile(false)}
          onNameSaved={(name) =>
            setEvents((prev) =>
              prev.map((ev) => ({
                ...ev,
                attendees: ev.attendees.map((a) =>
                  a.user_id === user.id ? { ...a, display_name: name } : a
                ),
              }))
            )
          }
        />
      </div>
    );
  }

  if (selectedEvent) {
    // La version viva: `selectedEvent` es la foto de cuando se abrio, y al entrar
    // con cuenta los asistentes cambian.
    const openEvent = events.find((e) => e.id === selectedEvent.id) ?? selectedEvent;
    return (
      <div
        style={{ background: "#0e0f11", color: "#EDEFF2", minHeight: "100vh" }}
        className="w-full flex justify-center"
      >
        <EventDetail
          event={openEvent}
          user={user}
          onRequireLogin={() => setLoginReason("confirmar tu asistencia")}
          onClose={() => setSelectedEvent(null)}
          onSaved={(updated) => {
            upsertEvent(updated);
            setSelectedEvent((prev) =>
              prev ? { ...prev, ...updated, routes: updated.routes ?? [] } : prev
            );
          }}
          onDeleted={() => {
            setSelectedEvent(null);
            setEvents((prev) => prev.filter((e) => e.id !== selectedEvent.id));
          }}
        />
      </div>
    );
  }

  return (
    <div
      style={{ background: "#0e0f11", color: "#EDEFF2", minHeight: "100vh" }}
      className="w-full flex justify-center"
    >
      <div className="w-full max-w-md px-4 pt-6 pb-16 font-[family-name:var(--font-body)]">
        <Header
          user={user}
          onProfileClick={() => setShowProfile(true)}
          onLoginClick={() => setLoginReason("crear eventos y confirmar asistencia")}
          onPlanClick={() => {
            // replaceState y no `location.hash =`: lo segundo dispara popstate y
            // el handler de "atras" lo contaria como un gesto de salida.
            history.replaceState(history.state, "", cleanUrl() + PLAN_HASH);
            setHash(PLAN_HASH);
          }}
        />
        <ElevationDivider />

        {/* Proximas rodadas */}
        <div className="mt-4 mb-8">
          <h2
            className="font-[family-name:var(--font-display)] uppercase text-lg mb-3"
            style={{ color: "#EDEFF2" }}
          >
            Proximas rodadas
          </h2>
          {loading && (
            <p className="text-sm" style={{ color: "#6B747C" }}>
              Cargando eventos...
            </p>
          )}

          {loadError && !loading && (
            <div
              className="rounded-lg px-3 py-2.5 flex items-center justify-between gap-3"
              style={{ background: "#2a1a1a" }}
            >
              <p className="text-xs" style={{ color: "#ff6b6b" }}>
                No se pudieron cargar los eventos. {loadError}
              </p>
              <button
                onClick={fetchEvents}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs shrink-0 cursor-pointer font-[family-name:var(--font-display)] uppercase tracking-wide"
                style={{ background: "#1D1F23", border: "1px solid #34383D", color: "#EDEFF2" }}
              >
                <RefreshCw size={11} /> Reintentar
              </button>
            </div>
          )}

          {!loading && !loadError && upcoming.length === 0 && (
            <p className="text-sm" style={{ color: "#6B747C" }}>
              Sin eventos por venir.{user && " Toca un dia del calendario para agregar uno."}
            </p>
          )}
          <div className="flex flex-col gap-3">
            {groupedUpcoming.map((group) => (
              <div key={group.date}>
                <div
                  className="flex items-center gap-2 mb-1.5"
                >
                  <div className="h-px flex-1" style={{ background: "#34383D" }} />
                  <span
                    className="font-[family-name:var(--font-display)] uppercase text-xs tracking-wide whitespace-nowrap"
                    style={{ color: "#EDEFF2" }}
                  >
                    {formatLongDate(group.date)}
                  </span>
                  <div className="h-px flex-1" style={{ background: "#34383D" }} />
                </div>
                <div className="flex flex-col gap-2">
                  {group.events.map((e, i) => (
              <div
                key={e.id}
                onClick={() => setSelectedEvent(e)}
                style={{ background: "#17181B", border: "1px solid #24272B" }}
                className="rounded-lg p-2 flex items-start gap-2.5 cursor-pointer"
              >
                <Sticker event={e} index={i} size="small" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <TipoBadge type={e.type} />
                  </div>
                  <p
                    className="font-[family-name:var(--font-display)] uppercase text-sm leading-tight truncate"
                    style={{ color: "#EDEFF2" }}
                  >
                    {e.title}
                  </p>
                  {e.time && (
                    <div
                      className="flex items-center gap-1.5 mt-0.5 font-[family-name:var(--font-mono)]"
                      style={{ fontSize: 10.5, color: "#9BA3AC" }}
                    >
                        <Clock size={9} /> {formatTime12(e.time)}
                    </div>
                  )}
                  {e.place && (
                    <div
                      className="flex items-center gap-1 mt-0.5"
                      style={{ fontSize: 10.5, color: "#6B747C" }}
                    >
                      <MapPin size={9} className="shrink-0" />{" "}
                      <span className="truncate">{e.place}</span>
                      {e.place_lat != null && e.place_lng != null && (
                        <a
                          href={`https://www.google.com/maps?q=${e.place_lat},${e.place_lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: "#80C6FF" }}
                          className="shrink-0 underline"
                        >
                          Como llegar
                        </a>
                      )}
                    </div>
                  )}
                  {e.type === "equipo" && (
                    <div
                      className="flex items-center gap-2 mt-0.5 font-[family-name:var(--font-mono)] whitespace-nowrap"
                      style={{ fontSize: 10, color: "#80C6FF" }}
                    >
                      {e.distance && (
                        <span className="flex items-center gap-1">
                          <TrendingUp size={9} /> {e.distance} km
                        </span>
                      )}
                      {e.elevation && <span>+{e.elevation} m</span>}
                      {e.difficulty && (
                        <span className="flex items-center gap-1">
                          <Gauge size={9} /> {e.difficulty}
                        </span>
                      )}
                    </div>
                  )}
                  {e.attendees.length > 0 && (
                    <div
                      className="flex items-center gap-1 mt-0.5 font-[family-name:var(--font-mono)] whitespace-nowrap"
                      style={{ fontSize: 10, color: e.type === "equipo" ? "#80C6FF" : "#F3443F" }}
                    >
                      <Users size={9} /> {e.attendees.length} confirmados
                    </div>
                  )}
                </div>
                <button
                  onClick={(ev) => { ev.stopPropagation(); toggleAttend(e); }}
                  className="flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-[family-name:var(--font-display)] uppercase tracking-wide cursor-pointer shrink-0"
                  style={{
                    background: e.attendees.some((a) => a.user_id === user?.id)
                      ? (e.type === "equipo" ? "#80C6FF" : "#F3443F")
                      : "transparent",
                    color: e.attendees.some((a) => a.user_id === user?.id)
                      ? (e.type === "equipo" ? "#0e0f11" : "#EDEFF2")
                      : (e.type === "equipo" ? "#80C6FF" : "#EDEFF2"),
                    border: `1px solid ${e.type === "equipo" ? "#80C6FF" : "#F3443F"}`,
                  }}
                >
                  {e.attendees.some((a) => a.user_id === user?.id) ? (
                    <><Check size={10} /> Voy</>
                  ) : (
                    "Asistiré"
                  )}
                </button>
              </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {upcoming.length > INITIAL_VISIBLE && (
            <button
              onClick={() => setShowAllUpcoming(!showAllUpcoming)}
              className="w-full flex items-center justify-center gap-1 mt-3 py-2 text-sm cursor-pointer"
              style={{ color: "#80C6FF" }}
            >
              {showAllUpcoming ? (
                <>Ver menos <ChevronUp size={16} /></>
              ) : (
                <>Ver todas ({upcoming.length}) <ChevronDown size={16} /></>
              )}
            </button>
          )}
        </div>

        <Calendar events={events} onDayClick={setModalDate} />

        <p
          className="text-xs mt-8 text-center"
          style={{ color: "#454B52" }}
        >
          PerroSOS MTB · Powered by Supabase
        </p>
      </div>

      {modalDate && !user && (
        <GuestDay
          dateKey={modalDate}
          events={dayEventsForModal}
          onClose={() => setModalDate(null)}
          onOpenEvent={(e) => {
            setModalDate(null);
            setSelectedEvent(e);
          }}
          onLogin={() => setLoginReason("agregar un evento")}
        />
      )}

      {modalDate && user && (
        <EventModal
          dateKey={modalDate}
          existingEvents={dayEventsForModal}
          onClose={() => setModalDate(null)}
          onSaved={upsertEvent}
        />
      )}

      {alertText && (
        <div
          role="alert"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-lg text-xs text-center"
          style={{ background: "#2a1a1a", border: "1px solid #ff6b6b", color: "#ff6b6b" }}
        >
          {alertText}
        </div>
      )}

      {showExitToast && (
        <div
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full text-sm font-[family-name:var(--font-display)]"
          style={{ background: "#1D1F23", border: "1px solid #34383D", color: "#EDEFF2" }}
        >
          Desliza de nuevo para salir
        </div>
      )}
    </div>
  );
}
