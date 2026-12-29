// Generador de insignias. Las insignias se reparten a mano, asi que esta
// pantalla no muestra el progreso de nadie: solo dibuja las 34 variantes y las
// exporta como sticker para que el administrador las mande por WhatsApp.
//
// No cuelga del header a proposito. Se abre con la ruta #insignias y no toca
// Supabase ni requiere sesion, porque es una herramienta de diseno, no una
// funcion de la app.

import { useCallback, useEffect, useRef, useState } from "react";
import { X, Share2, Download, PackageOpen } from "lucide-react";
import {
  VARIANTS,
  BADGES,
  METALS,
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  variantKey,
  type BadgeVariant,
} from "../lib/badges/catalog";
import {
  renderBadge,
  badgeToBlob,
  badgeFileName,
  STICKER_SIZE,
} from "../lib/badges/render";

const THUMB_SIZE = 256;

// Cuadricula clara detras de las miniaturas: el sticker es transparente y su
// cuerpo es casi negro, asi que sobre el fondo de la app no se veria el recorte.
const CHECKER =
  "repeating-conic-gradient(#3a3f45 0% 25%, #2a2e33 0% 50%) 0 0 / 16px 16px";

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  // El enlace tiene que estar en el documento: con el anclaje suelto la
  // descarga no arranca en todos los navegadores.
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revocar en la misma linea que el click cancela la descarga cuando el
  // navegador todavia no la empezo, que es justo lo que pasa con las 34
  // seguidas. Se libera despues.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function BadgeThumb({ variant }: { variant: BadgeVariant }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    // Una miniatura que no dibuja no vale un banner de error: al abrir la ficha
    // grande se vuelve a intentar y ahi si se reporta.
    if (ref.current) void renderBadge(ref.current, variant, THUMB_SIZE).catch(() => {});
  }, [variant]);

  return (
    <canvas
      ref={ref}
      className="w-full h-auto rounded-lg"
      style={{ background: CHECKER, aspectRatio: "1 / 1" }}
    />
  );
}

function VariantDetail({
  variant,
  onClose,
}: {
  variant: BadgeVariant;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendering, setRendering] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const metal = METALS[variant.tier.metal];
  const levels = variant.badge.tiers.length;
  const level = variant.badge.tiers.indexOf(variant.tier) + 1;

  useEffect(() => {
    let cancelled = false;
    setRendering(true);
    setError(null);
    (async () => {
      try {
        if (!canvasRef.current) return;
        await renderBadge(canvasRef.current, variant, STICKER_SIZE);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "No se pudo dibujar la insignia.");
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [variant]);

  async function exportSticker() {
    if (!canvasRef.current) throw new Error("La insignia no esta lista.");
    const { blob, isWebp } = await badgeToBlob(canvasRef.current);
    setNotice(
      isWebp
        ? null
        : "Este navegador no exporta WebP y guardo un PNG. Para subirlo como sticker de WhatsApp, generalo desde Chrome."
    );
    return { blob, isWebp };
  }

  async function handleDownload() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { blob, isWebp } = await exportSticker();
      const name = isWebp
        ? badgeFileName(variant)
        : badgeFileName(variant).replace(/\.webp$/, ".png");
      download(blob, name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo descargar la insignia.");
    }
    setBusy(false);
  }

  async function handleShare() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { blob, isWebp } = await exportSticker();
      const name = isWebp
        ? badgeFileName(variant)
        : badgeFileName(variant).replace(/\.webp$/, ".png");
      const file = new File([blob], name, { type: blob.type });
      // Mismo detalle que en el cartel: en iOS el gesto tiene que seguir vivo,
      // por eso la insignia ya esta dibujada antes de tocar el boton.
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: variant.badge.name });
      } else {
        download(blob, name);
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        setBusy(false);
        return;
      }
      setError(e instanceof Error ? e.message : "No se pudo compartir la insignia.");
    }
    setBusy(false);
  }

  return (
    <div
      style={{ background: "rgba(0,0,0,0.8)" }}
      className="fixed inset-0 z-50 flex flex-col"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md mx-auto flex flex-col h-full px-4 py-4"
      >
        <div className="flex items-center justify-between mb-3 shrink-0">
          <p
            className="font-[family-name:var(--font-display)] uppercase text-lg"
            style={{ color: "#EDEFF2" }}
          >
            {variant.badge.name}
          </p>
          <button onClick={onClose} aria-label="Cerrar" className="cursor-pointer p-1">
            <X size={22} color="#9BA3AC" />
          </button>
        </div>

        <div className="flex-1 min-h-0 flex items-center justify-center mb-3">
          <canvas
            ref={canvasRef}
            className="rounded-lg"
            style={{
              maxHeight: "100%",
              maxWidth: "100%",
              objectFit: "contain",
              background: CHECKER,
              opacity: rendering ? 0.4 : 1,
              transition: "opacity 150ms",
            }}
          />
        </div>

        <div className="shrink-0 flex flex-col gap-3">
          <div
            className="rounded-lg px-3 py-2.5"
            style={{ background: "#17181B", border: "1px solid #24272B" }}
          >
            <p
              className="font-[family-name:var(--font-mono)] text-[11px]"
              style={{ color: metal.color }}
            >
              {metal.name.toUpperCase()}
              {levels > 1 ? ` · NIVEL ${level} DE ${levels}` : " · NIVEL UNICO"}
              {" · "}
              {variant.tier.label}
            </p>
            <p className="text-xs mt-1" style={{ color: "#9BA3AC" }}>
              {variant.badge.criteria}
            </p>
            <p
              className="font-[family-name:var(--font-mono)] text-[10px] mt-1"
              style={{ color: "#6B747C" }}
            >
              512 × 512 WebP · {badgeFileName(variant)}
            </p>
          </div>

          {notice && (
            <p
              className="text-xs px-3 py-2 rounded-lg"
              style={{ background: "#1D1F23", color: "#9BA3AC" }}
            >
              {notice}
            </p>
          )}

          {error && (
            <p
              className="text-xs px-3 py-2 rounded-lg"
              style={{ background: "#2a1a1a", color: "#ff6b6b" }}
            >
              {error}
            </p>
          )}

          <div className="flex gap-2">
            <button
              onClick={handleDownload}
              disabled={rendering || busy}
              className="rounded-xl px-4 py-3 text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              style={{
                background: "#1D1F23",
                border: "1px solid #34383D",
                color: "#9BA3AC",
              }}
              aria-label="Descargar"
            >
              <Download size={16} />
            </button>
            <button
              onClick={handleShare}
              disabled={rendering || busy}
              className="flex-1 rounded-xl px-4 py-3 font-[family-name:var(--font-display)] uppercase tracking-wide text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ background: metal.color, color: "#0e0f11" }}
            >
              <Share2 size={16} />
              {rendering ? "Generando..." : busy ? "Abriendo..." : "Compartir"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function BadgeStudio({ onClose }: { onClose: () => void }) {
  const [selected, setSelected] = useState<BadgeVariant | null>(null);
  const [bulk, setBulk] = useState<number | null>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);

  const downloadAll = useCallback(async () => {
    if (bulk !== null) return;
    setBulkError(null);
    const canvas = document.createElement("canvas");
    try {
      for (let i = 0; i < VARIANTS.length; i++) {
        const variant = VARIANTS[i]!;
        setBulk(i + 1);
        await renderBadge(canvas, variant, STICKER_SIZE);
        const { blob, isWebp } = await badgeToBlob(canvas);
        const name = isWebp
          ? badgeFileName(variant)
          : badgeFileName(variant).replace(/\.webp$/, ".png");
        download(blob, name);
        // Los navegadores cancelan las descargas en rafaga; con una pausa entre
        // archivos pasan las 34.
        await new Promise((r) => setTimeout(r, 350));
      }
    } catch (e) {
      setBulkError(
        e instanceof Error ? e.message : "No se pudieron descargar todas las insignias."
      );
    }
    setBulk(null);
  }, [bulk]);

  return (
    <div
      style={{ background: "#0e0f11", color: "#EDEFF2", minHeight: "100vh" }}
      className="w-full flex justify-center"
    >
      <div className="w-full max-w-md px-4 pt-6 pb-16 font-[family-name:var(--font-body)]">
        <div className="flex items-start justify-between mb-1">
          <div>
            <h1
              className="text-3xl font-extrabold leading-none font-[family-name:var(--font-display)] uppercase"
              style={{ color: "#EDEFF2" }}
            >
              Insignias
            </h1>
            <p className="text-[11px] mt-1" style={{ color: "#9BA3AC" }}>
              {BADGES.length} insignias · {VARIANTS.length} stickers para repartir
            </p>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="cursor-pointer p-1">
            <X size={22} color="#9BA3AC" />
          </button>
        </div>

        <button
          onClick={downloadAll}
          disabled={bulk !== null}
          className="w-full mt-4 rounded-xl px-4 py-3 font-[family-name:var(--font-display)] uppercase tracking-wide text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ background: "#F5C842", color: "#0e0f11" }}
        >
          <PackageOpen size={16} />
          {bulk === null
            ? `Descargar las ${VARIANTS.length}`
            : `Descargando ${bulk} de ${VARIANTS.length}...`}
        </button>

        {bulkError && (
          <p
            className="text-xs px-3 py-2 rounded-lg mt-3"
            style={{ background: "#2a1a1a", color: "#ff6b6b" }}
          >
            {bulkError}
          </p>
        )}

        {CATEGORY_ORDER.map((category) => {
          const items = VARIANTS.filter((v) => v.badge.category === category);
          if (items.length === 0) return null;
          return (
            <div key={category} className="mt-7">
              <div className="flex items-center gap-2 mb-3">
                <span
                  className="font-[family-name:var(--font-display)] uppercase text-xs tracking-wide whitespace-nowrap"
                  style={{ color: "#EDEFF2" }}
                >
                  {CATEGORY_LABELS[category]}
                </span>
                <div className="h-px flex-1" style={{ background: "#34383D" }} />
              </div>

              <div className="grid grid-cols-3 gap-2">
                {items.map((variant) => (
                  <button
                    key={variantKey(variant)}
                    onClick={() => setSelected(variant)}
                    className="rounded-lg p-1.5 cursor-pointer text-left"
                    style={{ background: "#17181B", border: "1px solid #24272B" }}
                  >
                    <BadgeThumb variant={variant} />
                    <p
                      className="font-[family-name:var(--font-mono)] text-[9px] mt-1.5 truncate"
                      style={{ color: METALS[variant.tier.metal].color }}
                    >
                      {METALS[variant.tier.metal].name.toUpperCase()}
                    </p>
                    <p
                      className="font-[family-name:var(--font-display)] uppercase text-[11px] leading-tight truncate"
                      style={{ color: "#9BA3AC" }}
                    >
                      {variant.badge.name}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          );
        })}

        <p className="text-xs mt-8 text-center" style={{ color: "#454B52" }}>
          Los stickers se reparten a mano. La app no calcula ni muestra insignias.
        </p>
      </div>

      {selected && (
        <VariantDetail variant={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}
