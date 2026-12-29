import { useEffect, useMemo, useState } from "react";
import { X, Check, RefreshCw } from "lucide-react";
import type { EventWithAttendees } from "../types";
import {
  buildPlan,
  validateInputs,
  estimatedTotalHours,
  weeklyRides,
  type PlanInputs,
  type PlanResult,
} from "../lib/trainingPlan";
import { todayKey } from "../lib/format";

const EXAMPLE: PlanInputs = {
  kmNow: 70,
  elevNow: 1125,
  speedNow: 12,
  kmGoal: 120,
  elevGoal: 1600,
  speedGoal: 18,
  stopsGoal: 1.5,
};

const STORAGE_INPUTS = "mtbPlanInputs";
const STORAGE_PROGRESS = "mtbPlanProgress";

interface ProgressState {
  inputs: PlanInputs;
  completed: number[];
}

function loadInputs(): PlanInputs {
  try {
    const raw = localStorage.getItem(STORAGE_INPUTS);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlanInputs>;
      return { ...EXAMPLE, ...parsed };
    }
  } catch {
    /* ignore */
  }
  return { ...EXAMPLE };
}

function loadProgress(inputs: PlanInputs): number[] {
  try {
    const raw = localStorage.getItem(STORAGE_PROGRESS);
    if (raw) {
      const parsed = JSON.parse(raw) as ProgressState;
      if (JSON.stringify(parsed.inputs) === JSON.stringify(inputs)) {
        return parsed.completed ?? [];
      }
    }
  } catch {
    /* ignore */
  }
  return [];
}

function saveInputs(d: PlanInputs) {
  try {
    localStorage.setItem(STORAGE_INPUTS, JSON.stringify(d));
  } catch {
    /* ignore */
  }
}

function saveProgress(inputs: PlanInputs, completed: number[]) {
  try {
    const state: ProgressState = { inputs, completed };
    localStorage.setItem(STORAGE_PROGRESS, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

function num(v: string): number {
  const n = parseFloat(v);
  return isNaN(n) ? 0 : n;
}

export function TrainingPlan({
  events,
  onClose,
}: {
  events?: EventWithAttendees[];
  onClose: () => void;
}) {
  const [inputs, setInputs] = useState<PlanInputs>(() => loadInputs());
  const [completed, setCompleted] = useState<number[]>(() => loadProgress(loadInputs()));
  const [error, setError] = useState<string | null>(null);
  const [calculated, setCalculated] = useState<boolean>(true);
  const [selectedEventId, setSelectedEventId] = useState<string>("");

  // Sincroniza progreso si cambian los inputs manualmente.
  useEffect(() => {
    setCompleted(loadProgress(inputs));
  }, [inputs]);

  const validationError = useMemo(() => validateInputs(inputs), [inputs]);

  const plan: PlanResult | null = useMemo(() => {
    if (!calculated) return null;
    if (validationError) return null;
    try {
      return buildPlan(inputs);
    } catch {
      return null;
    }
  }, [inputs, calculated, validationError]);

  function updateField<K extends keyof PlanInputs>(key: K, value: number) {
    setInputs((prev) => ({ ...prev, [key]: value }));
    setCalculated(false);
  }

  function handleCalculate() {
    const err = validateInputs(inputs);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    saveInputs(inputs);
    setCompleted(loadProgress(inputs));
    setCalculated(true);
  }

  function handleReset() {
    setInputs({ ...EXAMPLE });
    setError(null);
    setCalculated(true);
  }

  function toggleBlock(idx: number) {
    setCompleted((prev) => {
      const next = prev.includes(idx) ? prev.filter((n) => n !== idx) : [...prev, idx];
      saveProgress(inputs, next);
      return next;
    });
  }

  // Integración con eventos: prefijar meta desde una rodada.
  const upcomingEvents = useMemo(() => {
    const now = todayKey();
    return (events ?? []).filter((e) => e.date >= now).slice(0, 30);
  }, [events]);

  function prefillFromEvent(id: string) {
    setSelectedEventId(id);
    const ev = (events ?? []).find((e) => e.id === id);
    if (!ev) return;
    setInputs((prev) => {
      let km = prev.kmGoal;
      let elev = prev.elevGoal;
      if (ev.type === "equipo") {
        const k = parseFloat(ev.distance ?? "");
        const e2 = parseFloat(ev.elevation ?? "");
        if (!isNaN(k) && k > 0) km = k;
        if (!isNaN(e2) && e2 >= 0) elev = e2;
      } else if (ev.routes && ev.routes.length > 0) {
        const longest = [...ev.routes].sort((a, b) => b.distance_km - a.distance_km)[0];
        if (longest) {
          km = longest.distance_km;
          if (longest.elevation_m != null) elev = longest.elevation_m;
        }
      }
      return { ...prev, kmGoal: km, elevGoal: elev };
    });
    setCalculated(false);
  }

  function prefillNowFromAverage() {
    const equipo = (events ?? []).filter(
      (e) => e.type === "equipo" && e.distance && e.elevation
    );
    if (equipo.length === 0) {
      setError("No hay rodadas de equipo con distancia/desnivel para promediar.");
      return;
    }
    const avgKm = equipo.reduce((s, e) => s + parseFloat(e.distance!), 0) / equipo.length;
    const avgElev = equipo.reduce((s, e) => s + parseFloat(e.elevation!), 0) / equipo.length;
    setInputs((prev) => ({
      ...prev,
      kmNow: Math.round(avgKm),
      elevNow: Math.round(avgElev),
    }));
    setCalculated(false);
    setError(null);
  }

  const totalHours = plan ? estimatedTotalHours(inputs) : 0;
  const h = Math.floor(totalHours);
  const m = Math.round((totalHours - h) * 60);

  const progressPct = plan ? (completed.length / plan.series.length) * 100 : 0;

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
              Plan de entrenamiento
            </h1>
            <p className="text-[11px] mt-1" style={{ color: "#9BA3AC" }}>
              Calculadora orientativa · MTB
            </p>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="cursor-pointer p-1">
            <X size={22} color="#9BA3AC" />
          </button>
        </div>

        {/* Formulario */}
        <div
          className="rounded-lg p-4 mt-4"
          style={{ background: "#17181B", border: "1px solid #24272B" }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p
                className="font-[family-name:var(--font-display)] uppercase text-xs mb-2"
                style={{ color: "#F3443F" }}
              >
                Ahora
              </p>
              <Field label="Distancia (km)" value={inputs.kmNow} onChange={(v) => updateField("kmNow", v)} />
              <Field label="Desnivel (m+)" value={inputs.elevNow} onChange={(v) => updateField("elevNow", v)} />
              <Field label="Velocidad (km/h)" value={inputs.speedNow} step={0.1} onChange={(v) => updateField("speedNow", v)} />
              <button
                onClick={prefillNowFromAverage}
                className="mt-1 text-[10px] underline cursor-pointer"
                style={{ color: "#80C6FF" }}
              >
                Usar promedio de mis rodadas
              </button>
            </div>
            <div>
              <p
                className="font-[family-name:var(--font-display)] uppercase text-xs mb-2"
                style={{ color: "#80C6FF" }}
              >
                Meta
              </p>
              <Field label="Distancia (km)" value={inputs.kmGoal} onChange={(v) => updateField("kmGoal", v)} />
              <Field label="Desnivel (m+)" value={inputs.elevGoal} onChange={(v) => updateField("elevGoal", v)} />
              <Field label="Velocidad (km/h)" value={inputs.speedGoal} step={0.1} onChange={(v) => updateField("speedGoal", v)} />
            </div>
          </div>

          <div className="mt-3">
            <Field label="Paradas en la meta (h)" value={inputs.stopsGoal} step={0.1} onChange={(v) => updateField("stopsGoal", v)} />
          </div>

          {upcomingEvents.length > 0 && (
            <div className="mt-3">
              <label className="text-[10px] block mb-1" style={{ color: "#9BA3AC" }}>
                Prefijar meta desde una rodada
              </label>
              <select
                value={selectedEventId}
                onChange={(e) => prefillFromEvent(e.target.value)}
                className="w-full rounded-md px-2 py-1.5 text-xs"
                style={{ background: "#1D1F23", border: "1px solid #34383D", color: "#EDEFF2" }}
              >
                <option value="">— elegir —</option>
                {upcomingEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} · {ev.date}
                  </option>
                ))}
              </select>
            </div>
          )}

          {error && (
            <p
              className="text-xs px-3 py-2 rounded-lg mt-3"
              style={{ background: "#2a1a1a", color: "#ff6b6b" }}
            >
              {error}
            </p>
          )}
          {validationError && !error && (
            <p
              className="text-xs px-3 py-2 rounded-lg mt-3"
              style={{ background: "#2a1a1a", color: "#ff6b6b" }}
            >
              {validationError}
            </p>
          )}

          <div className="flex gap-2 mt-4">
            <button
              onClick={handleCalculate}
              className="flex-1 rounded-xl px-4 py-2.5 font-[family-name:var(--font-display)] uppercase tracking-wide text-sm cursor-pointer"
              style={{ background: "#F3443F", color: "#EDEFF2" }}
            >
              Calcular plan
            </button>
            <button
              onClick={handleReset}
              className="rounded-xl px-3 py-2.5 text-xs cursor-pointer"
              style={{ background: "#1D1F23", border: "1px solid #34383D", color: "#9BA3AC" }}
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </div>

        {/* Resultados */}
        {plan && (
          <>
            {/* Stats hoy -> meta */}
            <div className="mt-5 grid grid-cols-3 gap-2">
              <StatPair label="km" now={inputs.kmNow} goal={inputs.kmGoal} />
              <StatPair label="m+" now={inputs.elevNow} goal={inputs.elevGoal} />
              <StatPair label="km/h" now={inputs.speedNow} goal={inputs.speedGoal} />
            </div>

            <div
              className="rounded-lg p-3.5 mt-4"
              style={{ background: "#17181B", border: "1px solid #24272B" }}
            >
              <p className="text-sm" style={{ color: "#EDEFF2" }}>
                El plan necesita <strong style={{ color: "#F3443F" }}>{plan.weeks} semanas</strong>{" "}
                ({plan.blocks} bloques de 4 semanas).{" "}
                {(plan.driverPct == null || plan.driverPct > 0) && (
                  <>
                    El mayor salto es {plan.driver}
                    {plan.driverPct == null
                      ? ", partiendo de cero"
                      : ` (+${Math.round(plan.driverPct)}% aprox.)`}
                    .{" "}
                  </>
                )}
                {plan.tone}
              </p>
              <p className="text-xs mt-2" style={{ color: "#9BA3AC" }}>
                Tiempo estimado para la ruta meta: ~{h}h {m}min, incluyendo {inputs.stopsGoal}h de paradas.
              </p>
            </div>

            {/* Progreso */}
            <div className="mt-5">
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-[family-name:var(--font-display)] uppercase text-xs" style={{ color: "#EDEFF2" }}>
                  Progreso de bloques
                </span>
                <span className="font-[family-name:var(--font-mono)] text-[10px]" style={{ color: "#9BA3AC" }}>
                  {completed.length}/{plan.series.length}
                </span>
              </div>
              <div className="h-2 rounded-full overflow-hidden" style={{ background: "#24272B" }}>
                <div
                  className="h-full transition-all"
                  style={{ width: `${progressPct}%`, background: "#80C6FF" }}
                />
              </div>
            </div>

            {/* Progresión */}
            <section className="mt-6">
              <h2 className="font-[family-name:var(--font-display)] uppercase text-lg mb-1" style={{ color: "#EDEFF2" }}>
                Progresión de la ruta larga
              </h2>
              <p className="text-xs mb-3" style={{ color: "#9BA3AC" }}>
                Valor de referencia por bloque (semana de mayor carga). La semana de descarga ronda el 70%.
              </p>
              <ElevChart series={plan.series} />
              <div className="flex flex-col gap-2 mt-3">
                {plan.series.map((b) => {
                  const done = completed.includes(b.index);
                  const rides = weeklyRides(b);
                  return (
                    <div
                      key={b.index}
                      className="rounded-lg p-3"
                      style={{
                        background: "#17181B",
                        border: `1px solid ${done ? "#80C6FF" : "#24272B"}`,
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-[family-name:var(--font-display)] uppercase text-xs" style={{ color: "#9BA3AC" }}>
                            Bloque {b.index}
                          </span>
                          <span className="font-[family-name:var(--font-display)] uppercase text-sm ml-2" style={{ color: "#EDEFF2" }}>
                            {b.name}
                          </span>
                        </div>
                        <button
                          onClick={() => toggleBlock(b.index)}
                          className="flex items-center gap-1 px-2 py-1 rounded-full text-[10px] cursor-pointer"
                          style={{
                            background: done ? "#80C6FF" : "transparent",
                            color: done ? "#0e0f11" : "#80C6FF",
                            border: "1px solid #80C6FF",
                          }}
                        >
                          {done && <Check size={10} />} {done ? "Completado" : "Marcar"}
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2 mt-2 text-xs font-[family-name:var(--font-mono)]">
                        <div style={{ color: "#EDEFF2" }}>
                          Pico: {b.peak.km} km · {b.peak.elev} m+ · {b.peak.speed} km/h
                        </div>
                        <div style={{ color: "#9BA3AC" }}>
                          Descarga: {b.deload.km} km · {b.deload.elev} m+ · {b.deload.speed} km/h
                        </div>
                      </div>
                      <div className="mt-2 text-[10px]" style={{ color: "#6B747C" }}>
                        Ruta A (subida): {rides.aKm} km · {rides.aElev} m+ &nbsp;|&nbsp; Ruta B (ritmo): {rides.bKm} km · {rides.bElev} m+
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Nutrición */}
            <section className="mt-6">
              <h2 className="font-[family-name:var(--font-display)] uppercase text-lg mb-1" style={{ color: "#EDEFF2" }}>
                Nutrición e hidratación
              </h2>
              <div className="flex flex-col gap-2 mt-2">
                <InfoRow title="Ruta larga (domingo)" text="60–90 g de carbohidratos por hora desde la primera hora (geles, barras, plátano, isotónica) y 500–750 ml de líquido por hora, más en calor. No esperar a tener hambre o sed." />
                <InfoRow title="Entre semana (A y B)" text="Agua sola suele bastar hasta ~60–75 min. Pasando esa marca, sumar carbohidrato ligero (fruta, un gel) ayuda a sostener la intensidad." />
              </div>
            </section>

            {/* Extras */}
            <section className="mt-6">
              <h2 className="font-[family-name:var(--font-display)] uppercase text-lg mb-1" style={{ color: "#EDEFF2" }}>
                Extras individuales
              </h2>
              <div className="flex flex-col gap-2 mt-2">
                <InfoRow title="Fuerza · 2x/sem" text="Sentadilla, zancadas, peso muerto rumano, puente de glúteo, plancha. 30–40 min." />
                <InfoRow title="Cardio cruzado · 1–2x/sem" text="Trote suave, natación o elíptica a ritmo conversacional. 30–45 min." />
                <InfoRow title="Movilidad · 3–4x/sem" text="Cadera, isquiotibiales, espalda baja y cuello. 10–15 min después de entrenar." />
              </div>
            </section>

            <p className="text-xs mt-6 text-center" style={{ color: "#454B52" }}>
              Plan orientativo, generado automáticamente · ajustar según respuesta individual
            </p>
          </>
        )}

        {!plan && !validationError && (
          <p className="text-xs mt-6 text-center" style={{ color: "#6B747C" }}>
            Ingresa tus valores y toca "Calcular plan".
          </p>
        )}
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  step,
  onChange,
}: {
  label: string;
  value: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="mb-2">
      <label className="text-[10px] block mb-0.5" style={{ color: "#9BA3AC" }}>
        {label}
      </label>
      <input
        type="number"
        value={value}
        step={step ?? 1}
        onChange={(e) => onChange(num(e.target.value))}
        className="w-full rounded-md px-2 py-1.5 text-sm font-[family-name:var(--font-mono)]"
        style={{ background: "#1D1F23", border: "1px solid #34383D", color: "#EDEFF2" }}
      />
    </div>
  );
}

function StatPair({ label, now, goal }: { label: string; now: number; goal: number }) {
  return (
    <div
      className="rounded-lg p-2 text-center"
      style={{ background: "#17181B", border: "1px solid #24272B" }}
    >
      <div className="text-[9px] uppercase" style={{ color: "#9BA3AC" }}>
        {label}
      </div>
      <div className="font-[family-name:var(--font-mono)] text-xs mt-0.5" style={{ color: "#EDEFF2" }}>
        {now} → <span style={{ color: "#F3443F" }}>{goal}</span>
      </div>
    </div>
  );
}

function InfoRow({ title, text }: { title: string; text: string }) {
  return (
    <div
      className="rounded-lg p-3"
      style={{ background: "#17181B", border: "1px solid #24272B" }}
    >
      <div className="font-[family-name:var(--font-display)] uppercase text-xs" style={{ color: "#F3443F" }}>
        {title}
      </div>
      <p className="text-xs mt-1" style={{ color: "#9BA3AC" }}>
        {text}
      </p>
    </div>
  );
}

function ElevChart({ series }: { series: PlanResult["series"] }) {
  const n = series.length;
  const elevs = series.map((b) => b.peak.elev);
  const minE = Math.min(...elevs);
  const maxE = Math.max(...elevs);
  const pts = series.map((b, i) => {
    const x = 10 + (280 / (n - 1 || 1)) * i;
    const y = 90 - (maxE === minE ? 40 : ((b.peak.elev - minE) / (maxE - minE)) * 70);
    return { x, y, elev: b.peak.elev, idx: i };
  });
  const line = pts.map((p) => `${p.x},${p.y}`).join(" ");
  const lastPt = pts[pts.length - 1];
  const firstPt = pts[0];
  const poly = line + (lastPt && firstPt ? ` ${lastPt.x},100 ${firstPt.x},100` : "");
  return (
    <svg viewBox="0 0 300 100" className="w-full h-auto" style={{ background: "#1D1F23", borderRadius: 8 }}>
      <polyline points={line} fill="none" stroke="#80C6FF" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <polygon points={poly} fill="#80C6FF" opacity="0.12" />
      {pts.map((p, i) => (
        <circle
          key={i}
          cx={p.x}
          cy={p.y}
          r={i === pts.length - 1 ? 4 : 3}
          fill={i === pts.length - 1 ? "#F3443F" : "#EDEFF2"}
        />
      ))}
      {pts.map((p, i) => (
        <text
          key={`t${i}`}
          x={p.x}
          y={98}
          fontSize="7"
          textAnchor="middle"
          fill="#6B747C"
        >
          B{p.idx + 1}
        </text>
      ))}
    </svg>
  );
}