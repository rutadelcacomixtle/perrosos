import { useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { displayNameOf, saveDisplayName } from "../lib/profile";
import { LogOut, ChevronLeft, Pencil } from "lucide-react";

export function ProfileScreen({
  user,
  onBack,
  onNameSaved,
}: {
  user: User;
  onBack: () => void;
  onNameSaved: (name: string) => void;
}) {
  const name = displayNameOf(user);
  // `null` mientras no se esta editando.
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const email = user.email || "";
  const initial = (name || email).charAt(0).toUpperCase();

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    const next = draft?.trim();
    if (!next || saving) return;
    setSaving(true);
    setError(null);
    const failure = await saveDisplayName(user, next);
    setSaving(false);
    if (failure) {
      setError(failure);
      return;
    }
    setDraft(null);
    onNameSaved(next);
  }

  return (
    <div
      style={{ background: "#0e0f11", minHeight: "100vh" }}
      className="w-full flex justify-center"
    >
      <div className="w-full max-w-md px-4 pt-6 pb-16 font-[family-name:var(--font-body)]">
        {/* Top bar */}
        <div className="flex items-center gap-3 mb-8">
          <button
            onClick={onBack}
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
            Perfil
          </p>
        </div>

        {/* Avatar */}
        <div className="flex flex-col items-center mb-8">
          <div
            className="w-20 h-20 rounded-full flex items-center justify-center text-3xl font-bold mb-4"
            style={{
              background: "linear-gradient(135deg, #F3443F, #c23a35)",
              color: "#EDEFF2",
            }}
          >
            {initial}
          </div>
          {name && (
            <p
              className="font-[family-name:var(--font-display)] text-xl font-bold"
              style={{ color: "#EDEFF2" }}
            >
              {name}
            </p>
          )}
          <p className="text-sm mt-1" style={{ color: "#9BA3AC" }}>
            {email}
          </p>
        </div>

        {/* Info card */}
        <div
          className="rounded-xl p-5 mb-8"
          style={{ background: "#1D1F23", border: "1px solid #24272B" }}
        >
          <div className="space-y-4">
            <div>
              <p className="text-xs uppercase tracking-wide mb-1" style={{ color: "#6B747C" }}>
                Nombre
              </p>
              {draft === null ? (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm min-w-0 break-words" style={{ color: "#EDEFF2" }}>
                    {name || "Sin nombre"}
                  </p>
                  <button
                    onClick={() => setDraft(name)}
                    className="flex items-center gap-1 text-xs cursor-pointer shrink-0 py-1"
                    style={{ color: "#80C6FF" }}
                  >
                    <Pencil size={12} /> Editar
                  </button>
                </div>
              ) : (
                <form onSubmit={saveName}>
                  <input
                    autoFocus
                    aria-label="Nombre"
                    autoComplete="name"
                    maxLength={60}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg outline-none"
                    // 16px: con menos, iOS acerca la pantalla al enfocar.
                    style={{
                      fontSize: 16,
                      background: "#17181B",
                      border: "1px solid #34383D",
                      color: "#EDEFF2",
                    }}
                  />
                  <p className="text-xs mt-1.5" style={{ color: "#6B747C" }}>
                    Así te ven los demás en las rodadas.
                  </p>
                  {error && (
                    <p
                      role="alert"
                      className="text-xs px-3 py-2 mt-2 rounded-lg"
                      style={{ background: "#2a1a1a", color: "#ff6b6b" }}
                    >
                      {error}
                    </p>
                  )}
                  <div className="flex gap-2 mt-3">
                    <button
                      type="submit"
                      disabled={saving || !draft.trim()}
                      className="flex-1 py-2 rounded-lg text-sm cursor-pointer font-[family-name:var(--font-display)] uppercase tracking-wide"
                      style={{
                        background: saving || !draft.trim() ? "#2A2D31" : "#F3443F",
                        color: "#EDEFF2",
                      }}
                    >
                      {saving ? "Guardando..." : "Guardar"}
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        setDraft(null);
                        setError(null);
                      }}
                      className="flex-1 py-2 rounded-lg text-sm cursor-pointer font-[family-name:var(--font-display)] uppercase tracking-wide"
                      style={{ border: "1px solid #34383D", color: "#9BA3AC" }}
                    >
                      Cancelar
                    </button>
                  </div>
                </form>
              )}
            </div>
            <div style={{ borderTop: "1px solid #24272B" }} />
            <div>
              <p className="text-xs uppercase tracking-wide mb-1" style={{ color: "#6B747C" }}>
                Email
              </p>
              <p className="text-sm" style={{ color: "#EDEFF2" }}>
                {email}
              </p>
            </div>
          </div>
        </div>

        {/* Logout button */}
        <button
          onClick={() => supabase.auth.signOut()}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm cursor-pointer transition-opacity hover:opacity-80"
          style={{
            background: "#1D1F23",
            border: "1px solid #34383D",
            color: "#9BA3AC",
          }}
        >
          <LogOut size={16} />
          Cerrar sesion
        </button>
      </div>
    </div>
  );
}
