// Import estatico a proposito: en un chunk aparte, quien tuviera la app abierta
// durante un despliegue pediria un archivo que ya no existe y el cartel saldria sin
// QR y sin aviso.
import qrcode from "qrcode-generator";

/**
 * Dibuja un QR dentro de un cuadrado de `size` px como maximo y devuelve lo que
 * midio de verdad: cada modulo ocupa un numero entero de pixeles, porque con
 * bordes a medio pixel los lectores fallan en cuanto la imagen se recomprime.
 */
export interface QrCode {
  size: number;
  draw: (ctx: CanvasRenderingContext2D, x: number, y: number) => void;
}

// Margen claro alrededor que exige el estandar. Sobre el fondo casi negro del
// cartel es lo que permite encontrar el codigo, no es decoracion.
const QUIET = 4;

export function makeQr(text: string, maxSize: number): QrCode {
  // Nivel L: el codigo va limpio, sin logo encima, asi que rinde mas tener
  // modulos grandes que correccion de errores.
  const qr = qrcode(0, "L");
  qr.addData(text);
  qr.make();

  const count = qr.getModuleCount();
  const cell = Math.max(1, Math.floor(maxSize / (count + QUIET * 2)));
  const size = cell * (count + QUIET * 2);

  return {
    size,
    draw(ctx, x, y) {
      // Oscuro sobre blanco y no al reves: muchos lectores no leen QR invertidos.
      const left = Math.round(x);
      const top = Math.round(y);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(left, top, size, size);
      ctx.fillStyle = "#0e0f11";
      for (let row = 0; row < count; row++) {
        for (let col = 0; col < count; col++) {
          if (qr.isDark(row, col)) {
            ctx.fillRect(left + (col + QUIET) * cell, top + (row + QUIET) * cell, cell, cell);
          }
        }
      }
    },
  };
}
