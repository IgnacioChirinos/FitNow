"use client";

import { useMemo, useState } from "react";
import { Calendar, Plus, Scale, Target, Trash2, TrendingDown } from "lucide-react";
import type {
  BodyMetric,
  DailyEnergy,
  Goal,
  MealEntry,
  UserProfile,
  WorkoutEntry,
} from "@/types/domain";
import {
  diffDays,
  formatDayMonth,
  formatMonthYear,
  getMonthEndIso,
  todayIso,
} from "@/lib/date";
import { computeGoalPace } from "@/lib/metrics";
import { AnalyticsView } from "./AnalyticsView";

interface ProgressViewProps {
  initialSection?: "body" | "analytics";
  profile: UserProfile;
  meals: MealEntry[];
  metrics: BodyMetric[];
  goals: Goal[];
  dailyEnergy: DailyEnergy[];
  workouts: WorkoutEntry[];
  onJumpToDate: (date: string) => void;
  onSaveMetric: (payload: {
    date: string;
    weight_kg: number;
    body_fat_pct: number | null;
  }) => Promise<void>;
  onDeleteMetric: (id: string) => Promise<void>;
  onSaveGoal: (payload: {
    title: string;
    start_date: string;
    target_date: string;
    start_weight_kg: number | null;
    target_weight_kg: number | null;
    start_body_fat_pct: number | null;
    target_body_fat_pct: number | null;
  }) => Promise<void>;
}

const MONTHS_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

export function ProgressView({
  initialSection = "body",
  profile,
  meals,
  metrics,
  goals,
  dailyEnergy,
  workouts,
  onJumpToDate,
  onSaveMetric,
  onDeleteMetric,
  onSaveGoal,
}: ProgressViewProps) {
  const today = todayIso();
  const [section, setSection] = useState<"body" | "analytics">(initialSection);
  const activeGoal = useMemo(
    () => goals.find((g) => g.is_active) ?? goals[0] ?? null,
    [goals]
  );

  const sortedMetrics = useMemo(
    () => [...metrics].sort((a, b) => a.date.localeCompare(b.date)),
    [metrics]
  );

  const pace = useMemo(
    () => computeGoalPace(sortedMetrics, activeGoal),
    [sortedMetrics, activeGoal]
  );

  // Weigh-in form
  const [date, setDate] = useState(today);
  const [weight, setWeight] = useState("");
  const [bodyFat, setBodyFat] = useState("");
  const [savingMetric, setSavingMetric] = useState(false);

  // Goal editor toggle + fields
  const now = new Date();
  const parsedGoalDate = activeGoal?.target_date
    ? activeGoal.target_date.split("-").map(Number)
    : null;
  const defaultTargetMonthIdx = parsedGoalDate
    ? (parsedGoalDate[1] || 1) - 1
    : (now.getMonth() + 2) % 12;
  const defaultTargetYear = parsedGoalDate
    ? parsedGoalDate[0] || now.getFullYear()
    : now.getFullYear() + (now.getMonth() + 2 >= 12 ? 1 : 0);

  const [editingGoal, setEditingGoal] = useState(false);
  const [gTitle, setGTitle] = useState(activeGoal?.title || `Meta ${MONTHS_ES[defaultTargetMonthIdx]}`);
  const [gMonth, setGMonth] = useState<number>(defaultTargetMonthIdx);
  const [gYear, setGYear] = useState<number>(defaultTargetYear);
  const [gExactDate, setGExactDate] = useState<string>(
    activeGoal?.target_date || getMonthEndIso(defaultTargetYear, defaultTargetMonthIdx)
  );
  const [gWeight, setGWeight] = useState<string>(
    activeGoal?.target_weight_kg ? String(activeGoal.target_weight_kg) : ""
  );
  const [gBf, setGBf] = useState<string>(
    activeGoal?.target_body_fat_pct ? String(activeGoal.target_body_fat_pct) : ""
  );
  const [savingGoal, setSavingGoal] = useState(false);

  async function submitWeighIn(e: React.FormEvent) {
    e.preventDefault();
    const w = Number(weight);
    const bf = bodyFat.trim() === "" ? null : Number(bodyFat);
    if (!Number.isFinite(w) || w < 25) return;

    setSavingMetric(true);
    try {
      await onSaveMetric({
        date,
        weight_kg: w,
        body_fat_pct: bf !== null && Number.isFinite(bf) ? bf : null,
      });
      setWeight("");
      setBodyFat("");
    } finally {
      setSavingMetric(false);
    }
  }

  async function submitGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!gTitle.trim() || !gExactDate) return;
    setSavingGoal(true);
    try {
      await onSaveGoal({
        title: gTitle.trim(),
        start_date: today,
        target_date: gExactDate,
        start_weight_kg: pace.latestWeightKg,
        target_weight_kg: gWeight.trim() ? Number(gWeight) : null,
        start_body_fat_pct: pace.latestBodyFatPct,
        target_body_fat_pct: gBf.trim() ? Number(gBf) : null,
      });
      setEditingGoal(false);
    } finally {
      setSavingGoal(false);
    }
  }

  function applyMonthSelection(year: number, monthIdx: number) {
    setGYear(year);
    setGMonth(monthIdx);
    const endIso = getMonthEndIso(year, monthIdx);
    setGExactDate(endIso);
    if (!gTitle.trim() || gTitle.startsWith("Meta ")) {
      setGTitle(`Meta ${MONTHS_ES[monthIdx]} ${year}`);
    }
  }

  const statusPillStyle: Record<typeof pace.status, string> = {
    en_ruta: "bg-[#ECFDF8] text-[#0D9488]",
    lento: "bg-[#FFFBEB] text-[#D97706]",
    desviado: "bg-[#FEF2F2] text-[#DC2626]",
    midiendo: "bg-[#EFF4FF] text-[#2563EB]",
    sin_datos: "bg-[#EDF0F5] text-[#5C667A]",
  };

  return (
    <div className="px-5 pt-4 pb-28 space-y-5">
      {/* Top section switch: Peso y metas vs Promedios */}
      <div className="grid grid-cols-2 gap-1 p-1 bg-[#E5E9F0] rounded-xl text-[13px] font-semibold">
        <button
          type="button"
          onClick={() => setSection("body")}
          className={`py-2 rounded-lg transition-colors ${
            section === "body" ? "bg-white text-[#121826] shadow-xs" : "text-[#5C667A]"
          }`}
        >
          Peso y metas
        </button>
        <button
          type="button"
          onClick={() => setSection("analytics")}
          className={`py-2 rounded-lg transition-colors ${
            section === "analytics" ? "bg-white text-[#121826] shadow-xs" : "text-[#5C667A]"
          }`}
        >
          Promedios
        </button>
      </div>

      {section === "analytics" ? (
        <AnalyticsView
          profile={profile}
          meals={meals}
          bodyMetrics={metrics}
          dailyEnergy={dailyEnergy}
          workouts={workouts}
          onJumpToDate={onJumpToDate}
        />
      ) : (
        <>
          {/* Header & Goal summary */}
          <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-[22px] font-bold tracking-tight text-[#121826]">
            Progreso corporal
          </h2>
          <p className="text-[14px] text-[#5C667A] mt-0.5">
            {activeGoal
              ? `${activeGoal.title} — objetivo ${formatMonthYear(activeGoal.target_date)}`
              : "Define una meta para un mes específico"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditingGoal((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#E2E6EE] text-[13px] font-semibold text-[#121826] hover:border-[#2563EB] shrink-0"
        >
          <Target className="w-3.5 h-3.5 text-[#2563EB]" />
          {activeGoal ? "Cambiar meta" : "Nueva meta"}
        </button>
      </div>

      {/* Goal creator / editor */}
      {editingGoal && (
        <form
          onSubmit={submitGoal}
          className="bg-white border border-[#2563EB]/30 rounded-2xl p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-[15px] font-bold text-[#121826]">Objetivo por mes</h3>
            <span className="text-[12px] text-[#5C667A]">Se activa de inmediato</span>
          </div>

          <label className="block text-[12px] font-semibold text-[#5C667A]">
            Nombre del objetivo
            <input
              type="text"
              required
              value={gTitle}
              onChange={(e) => setGTitle(e.target.value)}
              placeholder="Ej. Definición Marzo"
              className="mt-1 w-full px-3 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] text-[#121826]"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="text-[12px] font-semibold text-[#5C667A]">
              Mes objetivo
              <select
                value={gMonth}
                onChange={(e) => applyMonthSelection(gYear, Number(e.target.value))}
                className="mt-1 w-full px-2.5 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[13px] text-[#121826]"
              >
                {MONTHS_ES.map((m, i) => (
                  <option key={m} value={i}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[12px] font-semibold text-[#5C667A]">
              Año
              <select
                value={gYear}
                onChange={(e) => applyMonthSelection(Number(e.target.value), gMonth)}
                className="mt-1 w-full px-2.5 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[13px] tabular text-[#121826]"
              >
                {[now.getFullYear(), now.getFullYear() + 1, now.getFullYear() + 2].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block text-[12px] font-semibold text-[#5C667A]">
            Fecha exacta límite
            <input
              type="date"
              required
              value={gExactDate}
              onChange={(e) => setGExactDate(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] tabular text-[#121826]"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="text-[12px] font-semibold text-[#5C667A]">
              Peso objetivo (kg)
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                value={gWeight}
                onChange={(e) => setGWeight(e.target.value)}
                placeholder="Ej. 71.5"
                className="mt-1 w-full px-3 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] tabular text-[#121826]"
              />
            </label>
            <label className="text-[12px] font-semibold text-[#5C667A]">
              Grasa objetivo (%)
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                value={gBf}
                onChange={(e) => setGBf(e.target.value)}
                placeholder="Ej. 18.0"
                className="mt-1 w-full px-3 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] tabular text-[#121826]"
              />
            </label>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setEditingGoal(false)}
              className="flex-1 py-2.5 rounded-xl bg-[#EDF0F5] text-[#121826] text-[13px] font-semibold"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingGoal}
              className="flex-[2] py-2.5 rounded-xl bg-[#2563EB] text-white text-[13px] font-semibold disabled:opacity-50"
            >
              {savingGoal ? "Guardando..." : "Guardar objetivo"}
            </button>
          </div>
        </form>
      )}

      {/* KPI summary + trajectory chart */}
      <section className="bg-white border border-[#E2E6EE] rounded-2xl p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`px-2.5 py-1 rounded-full text-[12px] font-bold ${statusPillStyle[pace.status]}`}
          >
            {pace.statusLabel}
          </span>
          {activeGoal && (
            <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#5C667A] tabular">
              <Calendar className="w-3.5 h-3.5" />
              {pace.daysRemaining} días hasta {formatDayMonth(activeGoal.target_date)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl bg-[#F6F7F9] p-3">
            <p className="text-[12px] text-[#5C667A]">Peso actual</p>
            <p className="text-[19px] font-extrabold text-[#121826] tabular mt-0.5">
              {pace.latestWeightKg !== null ? `${pace.latestWeightKg.toFixed(1)} kg` : "—"}
            </p>
            <p className="text-[11px] text-[#5C667A] tabular mt-0.5">
              {activeGoal?.target_weight_kg
                ? `Meta ${activeGoal.target_weight_kg.toFixed(1)} kg`
                : "Sin meta"}
            </p>
          </div>
          <div className="rounded-xl bg-[#F6F7F9] p-3">
            <p className="text-[12px] text-[#5C667A]">Grasa</p>
            <p className="text-[19px] font-extrabold text-[#121826] tabular mt-0.5">
              {pace.latestBodyFatPct !== null ? `${pace.latestBodyFatPct.toFixed(1)}%` : "—"}
            </p>
            <p className="text-[11px] text-[#5C667A] tabular mt-0.5">
              {activeGoal?.target_body_fat_pct
                ? `Meta ${activeGoal.target_body_fat_pct.toFixed(1)}%`
                : "Sin meta"}
            </p>
          </div>
          <div className="rounded-xl bg-[#F6F7F9] p-3">
            <p className="text-[12px] text-[#5C667A]">Masa magra</p>
            <p className="text-[19px] font-extrabold text-[#121826] tabular mt-0.5">
              {pace.leanMassKg !== null ? `${pace.leanMassKg.toFixed(1)} kg` : "—"}
            </p>
            <p className="text-[11px] text-[#5C667A] tabular mt-0.5">
              {pace.fatMassKg !== null ? `Grasa ${pace.fatMassKg.toFixed(1)} kg` : "Registra % grasa"}
            </p>
          </div>
        </div>

        {(pace.requiredWeeklyKg !== null || pace.actualWeeklyKg !== null) && (
          <div className="flex items-center gap-2 text-[13px] text-[#5C667A] bg-[#F6F7F9] rounded-xl px-3.5 py-2.5 tabular">
            <TrendingDown className="w-4 h-4 text-[#2563EB] shrink-0" />
            <span>
              {pace.requiredWeeklyKg !== null && (
                <>
                  Ritmo necesario:{" "}
                  <strong className="text-[#121826]">
                    {pace.requiredWeeklyKg > 0 ? "+" : ""}
                    {pace.requiredWeeklyKg.toFixed(2)} kg/sem
                  </strong>
                </>
              )}
              {pace.actualWeeklyKg !== null && (
                <>
                  {" · "}Real (21 d):{" "}
                  <strong className="text-[#121826]">
                    {pace.actualWeeklyKg > 0 ? "+" : ""}
                    {pace.actualWeeklyKg.toFixed(2)} kg/sem
                  </strong>
                </>
              )}
            </span>
          </div>
        )}

        <BodyTrendChart metrics={sortedMetrics} goal={activeGoal} />
      </section>

      {/* Log weigh-in form */}
      <form
        onSubmit={submitWeighIn}
        className="bg-white border border-[#E2E6EE] rounded-2xl p-4 space-y-3"
      >
        <div className="flex items-center gap-2">
          <Scale className="w-4 h-4 text-[#2563EB]" />
          <h3 className="text-[15px] font-bold text-[#121826]">Registrar peso y grasa</h3>
        </div>

        <div className="space-y-2.5">
          <label className="block text-[12px] font-semibold text-[#5C667A]">
            Fecha
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] tabular text-[#121826]"
            />
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="text-[12px] font-semibold text-[#5C667A]">
              Peso (kg)
              <input
                type="number"
                inputMode="decimal"
                step="0.05"
                required
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                placeholder="74.2"
                className="mt-1 w-full px-3 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] tabular text-[#121826]"
              />
            </label>
            <label className="text-[12px] font-semibold text-[#5C667A]">
              Grasa (%)
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                value={bodyFat}
                onChange={(e) => setBodyFat(e.target.value)}
                placeholder="21.0"
                className="mt-1 w-full px-3 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] tabular text-[#121826]"
              />
            </label>
          </div>
        </div>

        <button
          type="submit"
          disabled={savingMetric}
          className="w-full py-2.5 rounded-xl bg-[#121826] text-white text-[14px] font-semibold disabled:opacity-50 flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          {savingMetric ? "Guardando..." : "Guardar pesaje"}
        </button>
      </form>

      {/* Recent history */}
      {sortedMetrics.length > 0 && (
        <section className="bg-white border border-[#E2E6EE] rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E6EE]">
            <h3 className="text-[14px] font-bold text-[#121826]">Historial reciente</h3>
          </div>
          <div className="divide-y divide-[#E2E6EE]">
            {[...sortedMetrics]
              .reverse()
              .slice(0, 12)
              .map((m) => (
                <div
                  key={m.id}
                  className="px-4 py-3 flex items-center justify-between text-[14px]"
                >
                  <span className="text-[#5C667A] font-medium">{formatDayMonth(m.date)}</span>
                  <div className="flex items-center gap-4 tabular">
                    <span className="font-bold text-[#121826]">{m.weight_kg.toFixed(1)} kg</span>
                    <span className="text-[#0D9488] font-semibold w-12 text-right">
                      {m.body_fat_pct !== null ? `${m.body_fat_pct.toFixed(1)}%` : "—"}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteMetric(m.id)}
                      aria-label={`Eliminar pesaje ${m.date}`}
                      className="p-1 text-[#8B95A9] hover:text-[#DC2626]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </section>
      )}
        </>
      )}
    </div>
  );
}

function BodyTrendChart({ metrics, goal }: { metrics: BodyMetric[]; goal: Goal | null }) {
  if (metrics.length === 0) {
    return (
      <div className="h-36 rounded-xl bg-[#F6F7F9] border border-dashed border-[#CBD2DF] flex items-center justify-center text-[13px] text-[#5C667A]">
        Registra tu primer peso para ver tu curva hacia la meta.
      </div>
    );
  }

  const width = 380;
  const height = 185;
  const padL = 36;
  const padR = 34;
  const padT = 16;
  const padB = 26;

  const firstDate = metrics[0].date;
  const lastMetricDate = metrics[metrics.length - 1].date;
  const endDate =
    goal && goal.target_date > lastMetricDate ? goal.target_date : lastMetricDate;
  const spanDays = Math.max(1, diffDays(firstDate, endDate));

  const weights = metrics.map((m) => m.weight_kg);
  if (goal?.target_weight_kg) weights.push(goal.target_weight_kg);
  const wMin = Math.floor(Math.min(...weights) - 1);
  const wMax = Math.ceil(Math.max(...weights) + 1);
  const wSpan = Math.max(1, wMax - wMin);

  const bfs = metrics
    .map((m) => m.body_fat_pct)
    .filter((v): v is number => v !== null);
  if (goal?.target_body_fat_pct) bfs.push(goal.target_body_fat_pct);
  const bfMin = bfs.length ? Math.floor(Math.min(...bfs) - 1) : 12;
  const bfMax = bfs.length ? Math.ceil(Math.max(...bfs) + 1) : 28;
  const bfSpan = Math.max(1, bfMax - bfMin);

  const xOf = (d: string) =>
    padL + ((width - padL - padR) * Math.max(0, diffDays(firstDate, d))) / spanDays;
  const yW = (kg: number) =>
    height - padB - ((height - padT - padB) * (kg - wMin)) / wSpan;
  const yBf = (bf: number) =>
    height - padB - ((height - padT - padB) * (bf - bfMin)) / bfSpan;

  const weightPoints = metrics.map((m) => `${xOf(m.date)},${yW(m.weight_kg)}`).join(" ");
  const bfMetrics = metrics.filter((m) => m.body_fat_pct !== null);
  const bfPoints = bfMetrics
    .map((m) => `${xOf(m.date)},${yBf(m.body_fat_pct!)}`)
    .join(" ");

  const gridSteps = 3;
  const ticks = Array.from({ length: gridSteps + 1 }, (_, i) => wMin + (wSpan * i) / gridSteps);

  return (
    <div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block"
        role="img"
        aria-label="Evolución de peso y porcentaje de grasa"
      >
        {ticks.map((t, idx) => (
          <g key={idx}>
            <line
              x1={padL}
              x2={width - padR}
              y1={yW(t)}
              y2={yW(t)}
              stroke="#EDF0F5"
              strokeWidth="1"
            />
            <text
              x={padL - 6}
              y={yW(t) + 3.5}
              textAnchor="end"
              fontSize="10"
              fill="#5C667A"
            >
              {t.toFixed(0)}
            </text>
          </g>
        ))}

        {/* Target trajectory */}
        {goal?.target_weight_kg && (
          <>
            <line
              x1={xOf(metrics[0].date)}
              y1={yW(metrics[0].weight_kg)}
              x2={xOf(goal.target_date)}
              y2={yW(goal.target_weight_kg)}
              stroke="#0D9488"
              strokeWidth="2"
              strokeDasharray="5 4"
              opacity="0.7"
            />
            <circle
              cx={xOf(goal.target_date)}
              cy={yW(goal.target_weight_kg)}
              r="4"
              fill="#0D9488"
            />
          </>
        )}

        {/* Body fat line */}
        {bfMetrics.length > 1 && (
          <polyline
            fill="none"
            stroke="#0D9488"
            strokeWidth="1.75"
            opacity="0.65"
            points={bfPoints}
          />
        )}
        {bfMetrics.map((m) => (
          <circle
            key={`bf-${m.id}`}
            cx={xOf(m.date)}
            cy={yBf(m.body_fat_pct!)}
            r="2.5"
            fill="#0D9488"
          />
        ))}

        {/* Weight line */}
        {metrics.length > 1 && (
          <polyline
            fill="none"
            stroke="#2563EB"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={weightPoints}
          />
        )}
        {metrics.map((m, idx) => (
          <circle
            key={`w-${m.id}`}
            cx={xOf(m.date)}
            cy={yW(m.weight_kg)}
            r={idx === metrics.length - 1 ? 4.5 : 2.75}
            fill="#2563EB"
          />
        ))}

        {/* Start & End date labels */}
        <text x={padL} y={height - 6} fontSize="10" fill="#5C667A">
          {formatDayMonth(firstDate)}
        </text>
        <text x={width - padR} y={height - 6} textAnchor="end" fontSize="10" fill="#5C667A">
          {formatDayMonth(endDate)}
        </text>
      </svg>

      <div className="flex items-center gap-4 text-[12px] text-[#5C667A] mt-1">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-[#2563EB] rounded-full" />
          Peso (kg)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-[#0D9488] rounded-full" />
          Grasa (%) / Meta
        </span>
      </div>
    </div>
  );
}
