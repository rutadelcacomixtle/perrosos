// La pata de oso: la forma que comparten las diez insignias.
//
// Lo unico que cambia entre niveles es el relleno (contorno -> almohadilla ->
// todo), nunca la silueta. Lo que distingue a una insignia de otra es el simbolo
// que va dentro de la almohadilla mas el nombre impreso abajo; sin el simbolo
// las diez se verian identicas.
//
// Todo se dibuja a mano con la API de canvas, igual que `poster.ts`, y por la
// misma razon: es una forma geometrica y unas lineas de texto, no vale la pena
// arrastrar una dependencia de rasterizado de HTML.

import type { GlyphId, PawFill } from "./catalog";

/** Caja de diseno de la pata. Todas las coordenadas de abajo viven aqui. */
export const PAW_W = 300;
export const PAW_H = 286;

/** Centro de la almohadilla, donde se coloca el simbolo. */
export const PAD_CENTER = { x: 150, y: 206 };

interface Toe {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** Rotacion en radianes; tambien es la direccion en la que sale la garra. */
  rot: number;
}

// Los dedos externos giran poco a proposito: con mas apertura la garra sale
// hacia el costado y la pata se lee como una cara con orejas.
const TOES: Toe[] = [
  { cx: 36, cy: 140, rx: 28, ry: 37, rot: -0.42 },
  { cx: 109, cy: 74, rx: 30, ry: 41, rot: -0.15 },
  { cx: 191, cy: 74, rx: 30, ry: 41, rot: 0.15 },
  { cx: 264, cy: 140, rx: 28, ry: 37, rot: 0.42 },
];

function padPath(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(58, 188);
  ctx.bezierCurveTo(58, 152, 100, 138, 150, 138);
  ctx.bezierCurveTo(200, 138, 242, 152, 242, 188);
  ctx.bezierCurveTo(242, 230, 214, 272, 150, 272);
  ctx.bezierCurveTo(86, 272, 58, 230, 58, 188);
  ctx.closePath();
}

function toePath(ctx: CanvasRenderingContext2D, t: Toe) {
  ctx.beginPath();
  ctx.ellipse(t.cx, t.cy, t.rx, t.ry, t.rot, 0, Math.PI * 2);
  ctx.closePath();
}

// Garra: una punta que sale de cada dedo siguiendo su mismo eje. La base queda
// metida dentro de la elipse del dedo para que, al dibujar el dedo encima, la
// union no se vea como una costura.
function clawPath(ctx: CanvasRenderingContext2D, t: Toe) {
  const dx = Math.sin(t.rot);
  const dy = -Math.cos(t.rot);
  const px = -dy;
  const py = dx;
  const base = t.ry - 12;
  const tip = t.ry + 24;
  const half = 8;

  const at = (d: number, w: number) => ({
    x: t.cx + dx * d + px * w,
    y: t.cy + dy * d + py * w,
  });

  const a = at(base, half);
  const b = at(base, -half);
  const tp = at(tip, 0);
  // Los controles van cerca del eje para que el perfil se afile en vez de
  // abombarse: una garra tiene que terminar en punta.
  const mid = base + (tip - base) * 0.55;
  const ca = at(mid, half * 0.45);
  const cb = at(mid, -half * 0.45);

  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo(ca.x, ca.y, tp.x, tp.y);
  ctx.quadraticCurveTo(cb.x, cb.y, b.x, b.y);
  ctx.closePath();
}

/**
 * Dibuja la pata dentro de la caja PAW_W x PAW_H del sistema de coordenadas
 * actual. El llamador ya aplico traslacion y escala.
 *
 * `body` es el color del cuerpo del sticker y `metal` el del nivel. El cuerpo
 * siempre se pinta: sin el, un sticker de plata sobre un chat con fondo claro
 * seria practicamente invisible. El contorno metalico cubre el caso contrario.
 */
export function drawPaw(
  ctx: CanvasRenderingContext2D,
  fill: PawFill,
  body: string,
  metal: string,
  lineWidth: number
) {
  const padFilled = fill === "mitad" || fill === "completo";
  const toesFilled = fill === "completo";

  ctx.lineCap = "round";
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = metal;

  // Garras primero, luego dedos encima: asi el contorno del dedo tapa la base
  // de la garra y se lee como que sale de atras. La union en punta (miter) es
  // lo que mantiene afilada la punta; con "round" el contorno la redondea y
  // deja de leerse como garra.
  ctx.lineJoin = "miter";
  ctx.miterLimit = 6;
  for (const t of TOES) {
    clawPath(ctx, t);
    ctx.fillStyle = toesFilled ? metal : body;
    ctx.fill();
    ctx.stroke();
  }

  ctx.lineJoin = "round";
  for (const t of TOES) {
    toePath(ctx, t);
    ctx.fillStyle = toesFilled ? metal : body;
    ctx.fill();
    ctx.stroke();
  }

  padPath(ctx);
  ctx.fillStyle = padFilled ? metal : body;
  ctx.fill();
  ctx.stroke();

  // El simbolo va en el color contrario al de la almohadilla para que se lea en
  // los tres niveles.
  return padFilled ? body : metal;
}

// ---------------------------------------------------------------------------
// Simbolos. Cada uno se dibuja centrado en el origen dentro de una caja de 1x1
// y el llamador escala; asi todas las coordenadas de abajo van de -0.5 a 0.5.
// ---------------------------------------------------------------------------

type GlyphFn = (ctx: CanvasRenderingContext2D) => void;

function poly(ctx: CanvasRenderingContext2D, points: Array<[number, number]>) {
  ctx.beginPath();
  points.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fill();
}

function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.fill();
}

function line(
  ctx: CanvasRenderingContext2D,
  x1: number, y1: number, x2: number, y2: number, w: number
) {
  ctx.lineWidth = w;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

const GLYPHS: Record<GlyphId, GlyphFn> = {
  // Rueda de bici: llanta, rayos y buje.
  rueda: (ctx) => {
    ctx.lineWidth = 0.11;
    ctx.beginPath();
    ctx.arc(0, 0, 0.39, 0, Math.PI * 2);
    ctx.stroke();
    // Rayos en cruz, no en aspa: en aspa el simbolo se lee como una X tachando
    // el circulo en vez de como una rueda.
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI / 2) * i;
      line(ctx, 0, 0, Math.cos(a) * 0.34, Math.sin(a) * 0.34, 0.06);
    }
    ctx.beginPath();
    ctx.arc(0, 0, 0.12, 0, Math.PI * 2);
    ctx.fill();
  },

  // Dos picos, como el ElevationDivider del header.
  montana: (ctx) => {
    poly(ctx, [
      [-0.5, 0.34],
      [-0.16, -0.38],
      [0.04, -0.04],
      [0.2, -0.26],
      [0.5, 0.34],
    ]);
  },

  // Banderin de meta.
  bandera: (ctx) => {
    bar(ctx, -0.34, -0.44, 0.11, 0.88);
    poly(ctx, [
      [-0.23, -0.4],
      [0.42, -0.2],
      [-0.23, 0.02],
    ]);
  },

  flama: (ctx) => {
    ctx.beginPath();
    ctx.moveTo(0.02, -0.48);
    ctx.bezierCurveTo(0.3, -0.16, 0.36, 0.06, 0.24, 0.24);
    ctx.bezierCurveTo(0.14, 0.4, -0.1, 0.46, -0.2, 0.32);
    ctx.bezierCurveTo(-0.32, 0.16, -0.26, -0.04, -0.1, -0.16);
    ctx.bezierCurveTo(-0.14, 0.02, -0.06, 0.1, 0.02, 0.06);
    ctx.bezierCurveTo(0.1, -0.04, 0.06, -0.28, 0.02, -0.48);
    ctx.closePath();
    ctx.fill();
  },

  // Sol saliendo del horizonte.
  amanecer: (ctx) => {
    ctx.beginPath();
    ctx.arc(0, 0.12, 0.27, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    bar(ctx, -0.48, 0.16, 0.96, 0.1);
    line(ctx, 0, -0.36, 0, -0.24, 0.075);
    line(ctx, -0.42, -0.16, -0.33, -0.07, 0.075);
    line(ctx, 0.42, -0.16, 0.33, -0.07, 0.075);
  },

  // Calendario: quien organiza es quien pone la fecha.
  calendario: (ctx) => {
    bar(ctx, -0.25, -0.46, 0.1, 0.17);
    bar(ctx, 0.15, -0.46, 0.1, 0.17);
    ctx.lineWidth = 0.1;
    ctx.beginPath();
    ctx.rect(-0.4, -0.34, 0.8, 0.76);
    ctx.stroke();
    bar(ctx, -0.35, -0.29, 0.7, 0.18);
    bar(ctx, -0.2, 0.04, 0.14, 0.14);
    bar(ctx, 0.06, 0.04, 0.14, 0.14);
  },

  // Tres siluetas: la del centro es quien recibe.
  grupo: (ctx) => {
    const person = (cx: number, cy: number, r: number) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy + r * 2.9, r * 1.75, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
    };
    person(-0.33, -0.1, 0.11);
    person(0.33, -0.1, 0.11);
    person(0, -0.22, 0.15);
  },

  // Patita chica dentro de la grande.
  osezno: (ctx) => {
    ctx.beginPath();
    ctx.ellipse(0, 0.18, 0.26, 0.21, 0, 0, Math.PI * 2);
    ctx.fill();
    const toe = (x: number, y: number) => {
      ctx.beginPath();
      ctx.ellipse(x, y, 0.11, 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    toe(-0.28, -0.16);
    toe(0, -0.3);
    toe(0.28, -0.16);
  },

  // Tres zarpazos.
  garras: (ctx) => {
    for (const ox of [-0.28, 0, 0.28]) {
      ctx.beginPath();
      ctx.moveTo(ox - 0.08, -0.44);
      ctx.quadraticCurveTo(ox + 0.05, 0, ox + 0.01, 0.44);
      ctx.lineTo(ox + 0.09, 0.4);
      ctx.quadraticCurveTo(ox + 0.14, -0.02, ox + 0.04, -0.44);
      ctx.closePath();
      ctx.fill();
    }
  },

  corona: (ctx) => {
    poly(ctx, [
      [-0.46, 0.14],
      [-0.46, -0.36],
      [-0.19, -0.06],
      [0, -0.42],
      [0.19, -0.06],
      [0.46, -0.36],
      [0.46, 0.14],
    ]);
    bar(ctx, -0.46, 0.22, 0.92, 0.16);
  },

  // Colmillo: hombros redondeados arriba y punta desviada a un lado. Sin los
  // hombros y sin esa desviacion se lee como un triangulo invertido, no como un
  // diente; a tamano de sticker una curva suave no se nota.
  colmillo: (ctx) => {
    ctx.beginPath();
    ctx.moveTo(-0.28, -0.28);
    ctx.quadraticCurveTo(-0.30, -0.44, -0.10, -0.44);
    ctx.lineTo(0.12, -0.44);
    ctx.quadraticCurveTo(0.31, -0.44, 0.28, -0.24);
    ctx.quadraticCurveTo(0.23, 0.12, 0.03, 0.45);
    ctx.quadraticCurveTo(-0.05, 0.06, -0.28, -0.28);
    ctx.closePath();
    ctx.fill();
  },

  // Corona de laurel: dos ramas en U, abiertas arriba, con las hojas hacia
  // afuera. La version cerrada en anillo con las hojas hacia dentro se leia como
  // un engranaje.
  laurel: (ctx) => {
    // El simbolo vive en una caja de 1x1 centrada en el origen: con radio 0.38 y
    // hojas de 0.15 las de arriba se salian y en el sticker quedaban recortadas.
    const R = 0.34;
    const cy = 0.0;
    ctx.lineWidth = 0.09;
    ctx.lineCap = "round";

    // Rama derecha: de arriba-derecha bajando hasta el fondo. Izquierda espejo.
    ctx.beginPath();
    ctx.arc(0, cy, R, -Math.PI / 3, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, cy, R, Math.PI / 2, Math.PI * (4 / 3));
    ctx.stroke();

    // Hojas: salen de la rama hacia afuera y apuntando hacia arriba, que es como
    // crecen en un laurel de verdad.
    // Las hojas se reparten por la mitad de arriba de cada rama. Bajandolas mas
    // quedaban dos asomando por el fondo que parecian patas.
    for (const base of [-Math.PI / 2.8, -Math.PI / 6, Math.PI / 12]) {
      for (const dir of [1, -1]) {
        const a = dir === 1 ? base : Math.PI - base;
        const x = Math.cos(a) * R;
        const y = Math.sin(a) * R + cy;
        line(ctx, x, y, x + Math.cos(a) * 0.12, y + Math.sin(a) * 0.12 - 0.05, 0.07);
      }
    }
  },

  // Luna menguante: el circulo grande menos otro desplazado.
  luna: (ctx) => {
    ctx.beginPath();
    ctx.arc(0.04, 0, 0.42, Math.PI * 0.32, Math.PI * 1.68);
    ctx.arc(0.22, 0, 0.36, Math.PI * 1.68, Math.PI * 0.32, true);
    ctx.closePath();
    ctx.fill();
  },

  corazon: (ctx) => {
    ctx.beginPath();
    ctx.moveTo(0, 0.42);
    ctx.bezierCurveTo(-0.58, 0.02, -0.34, -0.44, 0, -0.16);
    ctx.bezierCurveTo(0.34, -0.44, 0.58, 0.02, 0, 0.42);
    ctx.closePath();
    ctx.fill();
  },

  estrella: (ctx) => {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 0.46 : 0.19;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    poly(ctx, pts);
  },

  // Camara: cuerpo y objetivo a trazo, para que el lente se lea como hueco.
  // Relleno seria una mancha, porque el simbolo va en un solo color.
  camara: (ctx) => {
    ctx.lineWidth = 0.09;
    ctx.lineJoin = "round";
    bar(ctx, -0.16, -0.42, 0.3, 0.12);
    ctx.beginPath();
    ctx.rect(-0.46, -0.3, 0.92, 0.62);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0.01, 0.17, 0, Math.PI * 2);
    ctx.stroke();
  },
};

/** Dibuja el simbolo de la insignia centrado en (cx, cy) con lado `size`. */
export function drawGlyph(
  ctx: CanvasRenderingContext2D,
  glyph: GlyphId,
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(size, size);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineJoin = "round";
  GLYPHS[glyph](ctx);
  ctx.restore();
}
