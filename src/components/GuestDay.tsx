import { X, LogIn, ChevronRight } from "lucide-react";
import { Sticker, TipoBadge } from "./EventCard";
import { formatLongDate } from "../lib/format";
import type { EventWithAttendees } from "../types";

/**
 * Lo que ve un visitante sin cuenta al tocar un dia: los eventos, y la invitacion
 * a entrar en el lugar donde un usuario tiene el formulario de alta.
 */
export function GuestDay({
  dateKey,
  events,
  onClose,
  onOpenEvent,
  onLogin,
}: {
  dateKey: string;
  events: EventWithAttendees[];
  onClose: () => void;
  onOpenEvent: (event: EventWithAttendees) => void;
  onLogin: () => void;
}) {
  return (
    <div
      style={{ background: "rgba(0,0,0,0.6)" }}
      className="fixed inset-0 flex items-end sm:items-center justify-center z-50"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ background: "#17181B", border: "1px solid #34383D" }}
        className="w-full max-w-md rounded-t-2xl sm:rounded-2xl p-5 max-h-[85vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between mb-4">
          <span
            className="font-[family-name:var(--font-display)] uppercase text-sm"
            style={{ color: "#EDEFF2" }}
          >
            {formatLongDate(dateKey)}
          </span>
          <button onClick={onClose} aria-label="Cerrar" className="cursor-pointer">
            <X size={20} color="#9BA3AC" />
          </button>
        </div>

        {events.length === 0 && (
          <p className="text-sm mb-4" style={{ color: "#6B747C" }}>
            No hay eventos este día.
          </p>
        )}

        <div className="flex flex-col gap-2 mb-4">
          {events.map((e, i) => (
            <button
              key={e.id}
              onClick={() => onOpenEvent(e)}
              style={{ background: "#1D1F23" }}
              className="rounded-lg p-2 flex items-center gap-3 text-left cursor-pointer w-full"
            >
              <Sticker event={e} index={i} size="large" />
              <div className="flex-1 min-w-0">
                <TipoBadge type={e.type} />
                <p
                  className="font-[family-name:var(--font-display)] uppercase text-base mt-0.5"
                  style={{ color: "#EDEFF2" }}
                >
                  {e.title}
                </p>
                {e.place && (
                  <p className="truncate" style={{ fontSize: 11, color: "#9BA3AC" }}>
                    {e.place}
                  </p>
                )}
              </div>
              <ChevronRight size={16} color="#6B747C" className="shrink-0" />
            </button>
          ))}
        </div>

        <button
          onClick={onLogin}
          className="w-full rounded-md px-3 py-2.5 text-sm flex items-center justify-center gap-2 cursor-pointer"
          style={{ background: "#1D1F23", border: "1px solid #34383D", color: "#EDEFF2" }}
        >
          <LogIn size={14} /> Entra para agregar un evento
        </button>
      </div>
    </div>
  );
}
