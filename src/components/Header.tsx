import type { User } from "@supabase/supabase-js";
import { ClipboardList } from "lucide-react";

export function Header({
  user,
  onProfileClick,
  onLoginClick,
  onPlanClick,
}: {
  /** `null` cuando se ve el calendario sin cuenta. */
  user: User | null;
  onProfileClick: () => void;
  onLoginClick: () => void;
  onPlanClick?: () => void;
}) {
  const name = user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email || "";
  const initial = name.charAt(0).toUpperCase();

  return (
    <div className="flex items-center justify-between mb-1">
      <div className="flex items-center gap-2 sm:gap-3">
        <img src="/perrosos-logo.svg" alt="PerroSOS MTB" className="h-20 w-20 sm:h-[110px] sm:w-[110px]" />
        <div>
          <h1
            className="text-2xl sm:text-4xl font-extrabold leading-none font-[family-name:var(--font-display)]"
            style={{ color: "#EDEFF2" }}
          >
            PerroSOS MTB
          </h1>
          <p
            className="text-[10px] sm:text-xs mt-0.5 sm:mt-1"
            style={{ color: "#9BA3AC" }}
          >
            Calendario de eventos MTB
          </p>
        </div>
      </div>
      {onPlanClick && (
        <button
          onClick={onPlanClick}
          aria-label="Plan de entrenamiento"
          className="w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center cursor-pointer shrink-0"
          style={{ background: "#1D1F23", border: "1px solid #34383D", color: "#80C6FF" }}
        >
          <ClipboardList size={16} />
        </button>
      )}
      {!user && (
        <button
          onClick={onLoginClick}
          className="ml-2 px-3 h-8 sm:h-10 rounded-full text-xs font-[family-name:var(--font-display)] uppercase tracking-wide cursor-pointer shrink-0"
          style={{ background: "#F3443F", color: "#EDEFF2" }}
        >
          Entrar
        </button>
      )}
      {user && <button
        onClick={onProfileClick}
        className="w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-xs sm:text-sm font-bold cursor-pointer shrink-0"
        style={{
          background: "linear-gradient(135deg, #F3443F, #c23a35)",
          color: "#EDEFF2",
        }}
        aria-label="Perfil"
      >
        {initial}
      </button>}
    </div>
  );
}

export function ElevationDivider() {
  return (
    <svg viewBox="0 0 400 24" preserveAspectRatio="none" className="w-full h-6">
      <polyline
        points="0,20 30,20 45,6 60,20 90,20 110,14 130,20 160,20 180,4 200,20 230,20 250,10 270,20 300,20 320,8 340,20 400,20"
        fill="none"
        stroke="#F3443F"
        strokeWidth="1.5"
      />
    </svg>
  );
}
