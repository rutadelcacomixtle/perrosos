// Catalogo declarativo de insignias de PerroSOS MTB.
//
// Las insignias se reparten a mano: el generador (BadgeStudio) las dibuja y las
// exporta como sticker, y el administrador se las manda a cada quien. Por eso
// aqui no hay ninguna funcion que calcule niveles ni nada que toque la base de
// datos; `threshold` esta solo para documentar la regla y para que el dia que se
// automatice el calculo el umbral ya viva en un solo lugar.
//
// Agregar una insignia nueva es agregar una entrada a BADGES y, si hace falta un
// simbolo que no existe, un caso nuevo en `paw.ts`. Nada mas.

export type BadgeCategory = "volumen" | "constancia" | "social" | "tematica";

export type MetalId = "bronce" | "plata" | "oro";

// Cuanto de la pata se rellena con el color del metal. Se rellena por piezas
// completas (almohadilla / dedos+garras) en vez de recortar a la mitad con una
// linea horizontal: partir los dedos por la mitad se lee como un error de
// dibujo, y llenar la almohadilla es mas o menos la mitad de la tinta.
export type PawFill = "contorno" | "mitad" | "completo";

export type GlyphId =
  | "rueda"
  | "montana"
  | "bandera"
  | "flama"
  | "amanecer"
  | "calendario"
  | "grupo"
  | "osezno"
  | "garras"
  | "corona";

export interface Metal {
  id: MetalId;
  name: string;
  color: string;
}

export const METALS: Record<MetalId, Metal> = {
  bronce: { id: "bronce", name: "Bronce", color: "#B87333" },
  plata: { id: "plata", name: "Plata", color: "#C0C0C0" },
  oro: { id: "oro", name: "Oro", color: "#F5C842" },
};

export interface BadgeTier {
  metal: MetalId;
  fill: PawFill;
  /** Valor a alcanzar. Solo documenta la regla; nada lo evalua todavia. */
  threshold: number;
  /** Lo que se imprime en el sticker debajo del nombre. */
  label: string;
}

export interface BadgeDef {
  id: string;
  name: string;
  category: BadgeCategory;
  /** La regla en una linea, para la ficha del generador. */
  criteria: string;
  glyph: GlyphId;
  /** Un solo elemento = insignia de nivel unico (Osezno, Alfa de la Manada). */
  tiers: BadgeTier[];
}

export const CATEGORY_LABELS: Record<BadgeCategory, string> = {
  volumen: "Por volumen",
  constancia: "Por constancia",
  social: "De rol social",
  tematica: "Tematicas del equipo",
};

export const CATEGORY_ORDER: BadgeCategory[] = [
  "volumen",
  "constancia",
  "social",
  "tematica",
];

// Los tres niveles siempre van bronce -> plata -> oro con el mismo relleno
// progresivo, asi que se arman con este ayudante en vez de repetirlo diez veces.
function tiers(
  levels: [[number, string], [number, string], [number, string]]
): BadgeTier[] {
  const [bronce, plata, oro] = levels;
  return [
    { metal: "bronce", fill: "contorno", threshold: bronce[0], label: bronce[1] },
    { metal: "plata", fill: "mitad", threshold: plata[0], label: plata[1] },
    { metal: "oro", fill: "completo", threshold: oro[0], label: oro[1] },
  ];
}

export const BADGES: BadgeDef[] = [
  {
    id: "kilometros",
    name: "Kilometros",
    category: "volumen",
    criteria: "Kilometros acumulados en rodadas",
    glyph: "rueda",
    tiers: tiers([
      [100, "100 KM"],
      [500, "500 KM"],
      [1000, "1 000 KM"],
    ]),
  },
  {
    id: "escalador",
    name: "Escalador",
    category: "volumen",
    criteria: "Desnivel positivo acumulado",
    glyph: "montana",
    tiers: tiers([
      [1000, "+1 000 M"],
      [5000, "+5 000 M"],
      [10000, "+10 000 M"],
    ]),
  },
  {
    id: "rodadas",
    name: "Rodadas",
    category: "volumen",
    criteria: "Rodadas completadas",
    glyph: "bandera",
    tiers: tiers([
      [10, "10 RODADAS"],
      [25, "25 RODADAS"],
      [50, "50 RODADAS"],
    ]),
  },
  {
    id: "racha-finde",
    name: "Racha de Finde",
    category: "constancia",
    criteria: "Fines de semana seguidos con rodada",
    glyph: "flama",
    tiers: tiers([
      [3, "3 SEGUIDOS"],
      [6, "6 SEGUIDOS"],
      [10, "10 SEGUIDOS"],
    ]),
  },
  {
    id: "madrugador",
    name: "Madrugador",
    category: "constancia",
    criteria: "Rodadas iniciadas antes de las 7:00 a.m.",
    glyph: "amanecer",
    tiers: tiers([
      [5, "5 AMANECERES"],
      [15, "15 AMANECERES"],
      [30, "30 AMANECERES"],
    ]),
  },
  {
    id: "organizador",
    name: "Organizador",
    category: "social",
    criteria: "Rodadas de equipo creadas",
    glyph: "calendario",
    tiers: tiers([
      [1, "1 RODADA"],
      [5, "5 RODADAS"],
      [15, "15 RODADAS"],
    ]),
  },
  {
    id: "anfitrion",
    name: "Anfitrion",
    category: "social",
    criteria: "Confirmados en una rodada propia",
    glyph: "grupo",
    // La regla es "mas de 5 / 10 / 20", asi que el umbral real es el siguiente
    // entero. La etiqueta si dice "+5" porque es como se cuenta de boca.
    tiers: tiers([
      [6, "+5 CONFIRMADOS"],
      [11, "+10 CONFIRMADOS"],
      [21, "+20 CONFIRMADOS"],
    ]),
  },
  {
    id: "osezno",
    name: "Osezno",
    category: "tematica",
    criteria: "Primera rodada con la manada",
    glyph: "osezno",
    // Nivel unico: es de bienvenida, no progresa. Va rellena porque se gana
    // completa, no a medias.
    tiers: [
      { metal: "bronce", fill: "completo", threshold: 1, label: "PRIMERA RODADA" },
    ],
  },
  {
    id: "garra-afilada",
    name: "Garra Afilada",
    category: "tematica",
    criteria: "Rodadas de dificultad Dificil",
    glyph: "garras",
    tiers: tiers([
      [1, "1 DIFICIL"],
      [5, "5 DIFICILES"],
      [15, "15 DIFICILES"],
    ]),
  },
  {
    id: "alfa",
    name: "Alfa de la Manada",
    category: "tematica",
    criteria: "Mas asistencias confirmadas del mes",
    glyph: "corona",
    // Nivel unico y no acumulable: se renueva cada mes.
    tiers: [{ metal: "oro", fill: "completo", threshold: 1, label: "DEL MES" }],
  },
];

/** Cada combinacion insignia + nivel, que es una imagen descargable. */
export interface BadgeVariant {
  badge: BadgeDef;
  tier: BadgeTier;
}

export const VARIANTS: BadgeVariant[] = BADGES.flatMap((badge) =>
  badge.tiers.map((tier) => ({ badge, tier }))
);

export function variantKey(v: BadgeVariant) {
  return `${v.badge.id}-${v.tier.metal}`;
}
