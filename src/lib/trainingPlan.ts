export interface PlanInputs {
  kmNow: number;
  elevNow: number;
  speedNow: number;
  kmGoal: number;
  elevGoal: number;
  speedGoal: number;
  stopsGoal: number;
}

export interface Block {
  km: number;
  elev: number;
  speed: number;
}

export interface PlanBlock {
  index: number;
  name: string;
  peak: Block;
  deload: Block;
}

export interface PlanResult {
  weeks: number;
  blocks: number;
  buildBlocks: number;
  series: PlanBlock[];
  dKm: number;
  dElev: number;
  dSpeed: number;
  driver: string;
  /** Salto del factor que manda, sin ponderar. `null` si se parte de cero. */
  driverPct: number | null;
  tone: string;
}

// El bloque final se llama siempre "Consolidación" y se agrega aparte.
const BLOCK_NAMES = [
  "Base",
  "Volumen",
  "Desnivel",
  "Distancia",
  "Ritmo meta",
  "Ajuste fino",
];

function roundTo(v: number, step: number): number {
  return Math.round(v / step) * step;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(Math.max(v, lo), hi);
}

// Por debajo de esto el desnivel de partida no sirve como base de un porcentaje:
// con 0 m se divide entre cero, y con 10 m cualquier meta es un salto de miles.
const MIN_ELEV_BASE = 100;

export function buildPlan(d: PlanInputs): PlanResult {
  const dKm = (d.kmGoal - d.kmNow) / d.kmNow * 100;
  const dElev = (d.elevGoal - d.elevNow) / Math.max(d.elevNow, MIN_ELEV_BASE) * 100;
  const dSpeed = (d.speedGoal - d.speedNow) / d.speedNow * 100;
  const speedWeighted = dSpeed * 1.4;
  const maxDelta = Math.max(dKm, dElev, speedWeighted);

  const weeks = clamp(Math.round((maxDelta / 3) / 4) * 4, 12, 28);
  const blocks = weeks / 4;
  const buildBlocks = Math.max(blocks - 1, 1);

  const series: PlanBlock[] = [];
  for (let i = 1; i <= buildBlocks; i++) {
    const f = buildBlocks > 1 ? i / buildBlocks : 1;
    const peak: Block = {
      km: roundTo(d.kmNow + f * (d.kmGoal - d.kmNow), 5),
      elev: roundTo(d.elevNow + f * (d.elevGoal - d.elevNow), 25),
      speed: Math.round((d.speedNow + f * 0.9 * (d.speedGoal - d.speedNow)) * 10) / 10,
    };
    const deload: Block = {
      km: roundTo(peak.km * 0.7, 5),
      elev: roundTo(peak.elev * 0.7, 25),
      speed: Math.round(peak.speed * 0.85 * 10) / 10,
    };
    series.push({
      index: i,
      name: BLOCK_NAMES[Math.min(i - 1, BLOCK_NAMES.length - 1)] ?? `Bloque ${i}`,
      peak,
      deload,
    });
  }
  if (blocks > buildBlocks) {
    const peak: Block = { km: d.kmGoal, elev: d.elevGoal, speed: d.speedGoal };
    series.push({
      index: series.length + 1,
      name: "Consolidación",
      peak,
      deload: {
        km: roundTo(peak.km * 0.7, 5),
        elev: roundTo(peak.elev * 0.7, 25),
        speed: Math.round(peak.speed * 0.85 * 10) / 10,
      },
    });
  }

  // Fix: usar argmax con tolerancia en vez de igualdad flotante.
  const deltas: { key: string; value: number }[] = [
    { key: "km", value: dKm },
    { key: "elev", value: dElev },
    { key: "speed", value: speedWeighted },
  ];
  const top = deltas.reduce((a, b) => (b.value > a.value ? b : a));
  let driver = "la distancia";
  if (top.key === "elev") driver = "el desnivel";
  if (top.key === "speed") driver = "la velocidad";
  let driverPct: number | null = dKm;
  if (top.key === "speed") driverPct = dSpeed;
  if (top.key === "elev") {
    driverPct = d.elevNow > 0 ? ((d.elevGoal - d.elevNow) / d.elevNow) * 100 : null;
  }

  let tone: string;
  if (maxDelta <= 0) tone = "Ya ruedas al nivel de la meta: el plan sirve para mantenerlo.";
  else if (maxDelta > 80)
    tone =
      "Es un salto muy ambicioso — considera extender el plan o ajustar la meta a medio camino si en el bloque intermedio no van cómodos.";
  else if (maxDelta > 50)
    tone = "Es un salto ambicioso pero alcanzable con constancia en las tres salidas semanales.";
  else tone = "Es un salto moderado — con el volumen semanal recomendado debería sentirse progresivo.";

  return { weeks, blocks, buildBlocks, series, dKm, dElev, dSpeed, driver, driverPct, tone };
}

export function estimatedTotalHours(d: PlanInputs): number {
  return d.kmGoal / d.speedGoal + d.stopsGoal;
}

export function weeklyRides(block: PlanBlock): { aKm: number; aElev: number; bKm: number; bElev: number } {
  const ratio = block.peak.km > 0 ? block.peak.elev / block.peak.km : 0;
  const aKm = clamp(roundTo(block.peak.km * 0.22, 5), 10, 40);
  const aElev = Math.max(roundTo(aKm * ratio * 1.3, 25), 100);
  const bKm = clamp(roundTo(block.peak.km * 0.33, 5), 15, 50);
  const bElev = Math.max(roundTo(bKm * ratio * 0.55, 25), 75);
  return { aKm, aElev, bKm, bElev };
}

export function validateInputs(d: PlanInputs): string | null {
  if (isNaN(d.kmNow) || d.kmNow <= 0 || d.kmNow > 500) return "Distancia actual inválida (1–500 km).";
  if (isNaN(d.elevNow) || d.elevNow < 0 || d.elevNow > 10000) return "Desnivel actual inválido (0–10000 m).";
  if (isNaN(d.speedNow) || d.speedNow <= 0 || d.speedNow > 60) return "Velocidad actual inválida (1–60 km/h).";
  if (isNaN(d.kmGoal) || d.kmGoal <= 0 || d.kmGoal > 500) return "Distancia meta inválida (1–500 km).";
  if (isNaN(d.elevGoal) || d.elevGoal < 0 || d.elevGoal > 10000) return "Desnivel meta inválido (0–10000 m).";
  if (isNaN(d.speedGoal) || d.speedGoal <= 0 || d.speedGoal > 60) return "Velocidad meta inválida (1–60 km/h).";
  if (isNaN(d.stopsGoal) || d.stopsGoal < 0 || d.stopsGoal > 10) return "Paradas inválidas (0–10 h).";
  return null;
}