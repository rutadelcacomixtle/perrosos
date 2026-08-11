// Dibuja una insignia como sticker de WhatsApp.
//
// Formato: 512x512 WebP con fondo transparente, que es lo que pide WhatsApp
// para stickers estaticos (junto con un margen libre en los bordes y menos de
// 100 kB por archivo; una figura plana como esta se queda muy por debajo).
//
// La composicion siempre se calcula en coordenadas de 512 y despues se escala,
// para que la miniatura del generador y el archivo que se descarga sean el mismo
// dibujo y no dos layouts que hay que mantener en paralelo.

import type { BadgeVariant } from "./catalog";
import { METALS } from "./catalog";
import { PAW_W, PAD_CENTER, drawPaw, drawGlyph } from "./paw";

/** Lado del sticker que se exporta. WhatsApp exige exactamente 512. */
export const STICKER_SIZE = 512;

const BODY = "#0e0f11";
const TEXT = "#EDEFF2";
const TEXT_MUTED = "#6B747C";

const FONT_DISPLAY = '"Barlow Condensed", sans-serif';
const FONT_MONO = '"Space Mono", monospace';

// Zona util. WhatsApp recomienda dejar el borde libre para que el sticker no
// quede pegado al recorte.
const MARGIN = 18;
const CONTENT_W = STICKER_SIZE - MARGIN * 2;

const PAW_TARGET_W = 258;
const PAW_TOP = 26;

const TEXT_TOP = 288;
const TEXT_BOTTOM = 446;

async function ensureFonts() {
  if (!document.fonts) return;
  // Sin esto el sticker sale en Arial: las fuentes de Google se cargan en
  // diferido y el canvas no espera a que esten listas. Mismo problema que en
  // poster.ts.
  await Promise.all([
    document.fonts.load('700 56px "Barlow Condensed"'),
    document.fonts.load('700 28px "Space Mono"'),
    document.fonts.load('400 15px "Space Mono"'),
  ]);
  await document.fonts.ready;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (!current || ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function fitLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: (size: number) => string,
  maxWidth: number,
  maxLines: number,
  start: number,
  min: number
) {
  let size = start;
  let lines = [text];
  while (size >= min) {
    ctx.font = font(size);
    lines = wrapText(ctx, text, maxWidth);
    // Tambien hay que revisar el ancho: una sola palabra larga nunca se parte,
    // asi que cabria en `maxLines` pero se saldria del sticker.
    const fits =
      lines.length <= maxLines &&
      lines.every((l) => ctx.measureText(l).width <= maxWidth);
    if (fits) break;
    size -= 2;
  }
  ctx.font = font(size);
  return { size, lines: lines.slice(0, maxLines) };
}

// Texto con halo oscuro. El sticker cae sobre el fondo de chat de cada quien,
// que puede ser claro u oscuro, asi que el texto no puede depender de un solo
// contraste.
function drawHaloText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  halo: number
) {
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  ctx.lineWidth = halo;
  ctx.strokeStyle = BODY;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/**
 * Dibuja la insignia en el canvas. `size` solo cambia la resolucion de salida:
 * la composicion es siempre la misma.
 */
export async function renderBadge(
  canvas: HTMLCanvasElement,
  variant: BadgeVariant,
  size: number = STICKER_SIZE
): Promise<void> {
  const { badge, tier } = variant;
  const metal = METALS[tier.metal].color;

  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo preparar el lienzo de la insignia.");

  await ensureFonts();

  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.scale(size / STICKER_SIZE, size / STICKER_SIZE);

  // ---- Pata ----
  const scale = PAW_TARGET_W / PAW_W;
  ctx.save();
  ctx.translate((STICKER_SIZE - PAW_TARGET_W) / 2, PAW_TOP);
  ctx.scale(scale, scale);
  // El grosor se compensa contra la escala para que el contorno mida siempre lo
  // mismo en pixeles del sticker.
  const glyphColor = drawPaw(ctx, tier.fill, BODY, metal, 8 / scale);
  drawGlyph(ctx, badge.glyph, PAD_CENTER.x, PAD_CENTER.y, 94, glyphColor);
  ctx.restore();

  // ---- Nombre y nivel ----
  ctx.textAlign = "center";
  ctx.textBaseline = "top";

  const name = fitLines(
    ctx,
    badge.name.toUpperCase(),
    (s) => `700 ${s}px ${FONT_DISPLAY}`,
    CONTENT_W,
    2,
    56,
    34
  );
  const nameLineH = name.size * 0.9;

  const label = fitLines(
    ctx,
    tier.label,
    (s) => `700 ${s}px ${FONT_MONO}`,
    CONTENT_W,
    1,
    28,
    16
  );
  const labelH = label.size * 1.2;

  const gap = 12;
  const blockH = name.lines.length * nameLineH + gap + labelH;
  let y = TEXT_TOP + Math.max(0, (TEXT_BOTTOM - TEXT_TOP - blockH) / 2);

  ctx.font = `700 ${name.size}px ${FONT_DISPLAY}`;
  for (const lineText of name.lines) {
    drawHaloText(ctx, lineText, STICKER_SIZE / 2, y, TEXT, 9);
    y += nameLineH;
  }
  y += gap;

  ctx.font = `700 ${label.size}px ${FONT_MONO}`;
  drawHaloText(ctx, label.lines[0] ?? "", STICKER_SIZE / 2, y, metal, 8);

  // ---- Firma ----
  ctx.font = `400 15px ${FONT_MONO}`;
  ctx.textBaseline = "alphabetic";
  drawHaloText(
    ctx,
    "PERROSOS MTB",
    STICKER_SIZE / 2,
    STICKER_SIZE - MARGIN - 6,
    TEXT_MUTED,
    6
  );

  ctx.restore();
}

export function badgeFileName(variant: BadgeVariant) {
  return `perrosos-${variant.badge.id}-${variant.tier.metal}.webp`;
}

export interface StickerBlob {
  blob: Blob;
  /** false si el navegador no sabe codificar WebP y devolvio PNG. */
  isWebp: boolean;
}

export function badgeToBlob(canvas: HTMLCanvasElement): Promise<StickerBlob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("No se pudo generar el sticker."));
          return;
        }
        // Safari viejo ignora el tipo pedido y regresa PNG en vez de fallar.
        resolve({ blob, isWebp: blob.type === "image/webp" });
      },
      "image/webp",
      0.92
    );
  });
}
