"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Flame, Scale, TrendingDown, Watch } from "lucide-react";
import type {
  BodyMetric,
  DailyEnergy,
  MealEntry,
  UserProfile,
  WorkoutEntry,
} from "@/types/domain";
import {
  addDays,
  formatDayMonth,
  getMonthBounds,
  getMonthShortName,
  parseIsoDate,
  startOfWeekIso,
  todayIso,
  toIsoDate,
} from "@/lib/date";
import { round1 } from "@/lib/metrics";

type PeriodMode = "semanal" | "mensual" | "anual";

interface AnalyticsViewProps {
  profile: UserProfile;
  meals: MealEntry[];
  bodyMetrics: BodyMetric[];
  dailyEnergy: DailyEnergy[];
  workouts: WorkoutEntry[];
  onJumpToDate: (date: string) => void;
}

interface PeriodStats {
  startDate: string;
  endDate: string;
  avgKcal: number | null;
  avgProtein: number | null;
  daysWithMeals: number;
  avgBurn: number | null;
  daysWithBurn: number;
  avgDeficit: number | null;
  daysWithDeficit: number;
  avgWeight: number | null;
  weightDelta: number | null;
  avgBodyFat: number | null;
  workoutCount: number;
  workoutKcalTotal: number;
}

interface BucketRow {
  key: string;
  label: string;
  sublabel?: string;
  startDate: string;
  endDate: string;
  stats: PeriodStats;
}

function aggregateRange(
  startDate: string,
  endDate: string,
  meals: MealEntry[],
  bodyMetrics: BodyMetric[],
  dailyEnergy: DailyEnergy[],
  workouts: WorkoutEntry[]
): PeriodStats {
  const mealsByDay = new Map<string, { kcal: number; protein: number }>();
  for (const m of meals) {
    if (m.status !== "consumed") continue;
    if (m.date < startDate || m.date > endDate) continue;
    const prev = mealsByDay.get(m.date) ?? { kcal: 0, protein: 0 };
    prev.kcal += m.kcal;
    prev.protein += m.protein_g;
    mealsByDay.set(m.date, prev);
  }

  const burnByDay = new Map<string, number>();
  for (const e of dailyEnergy) {
    if (e.date < startDate || e.date > endDate) continue;
    if (e.total_kcal > 0) {
      burnByDay.set(e.date, e.total_kcal);
    }
  }

  let sumKcal = 0;
  let sumProt = 0;
  for (const v of mealsByDay.values()) {
    sumKcal += v.kcal;
    sumProt += v.protein;
  }
  const daysWithMeals = mealsByDay.size;

  let sumBurn = 0;
  for (const b of burnByDay.values()) {
    sumBurn += b;
  }
  const daysWithBurn = burnByDay.size;

  let sumDeficit = 0;
  let daysWithDeficit = 0;
  for (const [date, mVal] of mealsByDay.entries()) {
    const bVal = burnByDay.get(date);
    if (bVal !== undefined && mVal.kcal > 0) {
      sumDeficit += bVal - mVal.kcal;
      daysWithDeficit += 1;
    }
  }

  const rangeMetrics = bodyMetrics
    .filter((b) => b.date >= startDate && b.date <= endDate)
    .sort((a, b) => a.date.localeCompare(b.date));

  const avgWeight =
    rangeMetrics.length > 0
      ? round1(rangeMetrics.reduce((acc, b) => acc + b.weight_kg, 0) / rangeMetrics.length)
      : null;

  const weightDelta =
    rangeMetrics.length >= 2
      ? round1(rangeMetrics[rangeMetrics.length - 1].weight_kg - rangeMetrics[0].weight_kg)
      : null;

  const bfMetrics = rangeMetrics.filter((b) => b.body_fat_pct !== null);
  const avgBodyFat =
    bfMetrics.length > 0
      ? round1(
          bfMetrics.reduce((acc, b) => acc + (b.body_fat_pct ?? 0), 0) / bfMetrics.length
        )
      : null;

  const rangeWorkouts = workouts.filter((w) => w.date >= startDate && w.date <= endDate);
  const workoutKcalTotal = rangeWorkouts.reduce((acc, w) => acc + w.calories_kcal, 0);

  return {
    startDate,
    endDate,
    avgKcal: daysWithMeals > 0 ? Math.round(sumKcal / daysWithMeals) : null,
    avgProtein: daysWithMeals > 0 ? Math.round(sumProt / daysWithMeals) : null,
    daysWithMeals,
    avgBurn: daysWithBurn > 0 ? Math.round(sumBurn / daysWithBurn) : null,
    daysWithBurn,
    avgDeficit: daysWithDeficit > 0 ? Math.round(sumDeficit / daysWithDeficit) : null,
    daysWithDeficit,
    avgWeight,
    weightDelta,
    avgBodyFat,
    workoutCount: rangeWorkouts.length,
    workoutKcalTotal,
  };
}

export function AnalyticsView({
  profile,
  meals,
  bodyMetrics,
  dailyEnergy,
  workouts,
  onJumpToDate,
}: AnalyticsViewProps) {
  const today = todayIso();
  const [period, setPeriod] = useState<PeriodMode>("semanal");
  const [anchorDate, setAnchorDate] = useState<string>(today);

  const { rangeStart, rangeEnd, rangeLabel, isCurrentPeriod, buckets } = useMemo(() => {
    const anchor = parseIsoDate(anchorDate);
    const todayDate = parseIsoDate(today);

    if (period === "semanal") {
      const start = startOfWeekIso(anchorDate);
      const end = addDays(start, 6);
      const currentStart = startOfWeekIso(today);
      const rows: BucketRow[] = Array.from({ length: 7 }, (_, i) => {
        const d = addDays(start, i);
        const dt = parseIsoDate(d);
        const wd = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"][dt.getDay()];
        return {
          key: d,
          label: `${wd} ${dt.getDate()}`,
          sublabel: formatDayMonth(d),
          startDate: d,
          endDate: d,
          stats: aggregateRange(d, d, meals, bodyMetrics, dailyEnergy, workouts),
        };
      });
      return {
        rangeStart: start,
        rangeEnd: end,
        rangeLabel: `${formatDayMonth(start)} – ${formatDayMonth(end)} ${parseIsoDate(end).getFullYear()}`,
        isCurrentPeriod: start === currentStart,
        buckets: rows,
      };
    }

    if (period === "mensual") {
      const year = anchor.getFullYear();
      const month = anchor.getMonth();
      const { start, end, label } = getMonthBounds(year, month);
      const rows: BucketRow[] = [];
      let cursor = start;
      let weekIdx = 1;
      while (cursor <= end) {
        const wkEnd = addDays(cursor, 6) <= end ? addDays(cursor, 6) : end;
        rows.push({
          key: `${cursor}-${wkEnd}`,
          label: `Sem ${weekIdx}`,
          sublabel: `${formatDayMonth(cursor)} – ${formatDayMonth(wkEnd)}`,
          startDate: cursor,
          endDate: wkEnd,
          stats: aggregateRange(cursor, wkEnd, meals, bodyMetrics, dailyEnergy, workouts),
        });
        cursor = addDays(wkEnd, 1);
        weekIdx += 1;
      }
      return {
        rangeStart: start,
        rangeEnd: end,
        rangeLabel: label,
        isCurrentPeriod:
          year === todayDate.getFullYear() && month === todayDate.getMonth(),
        buckets: rows,
      };
    }

    // Anual
    const year = anchor.getFullYear();
    const start = `${year}-01-01`;
    const end = `${year}-12-31`;
    const rows: BucketRow[] = Array.from({ length: 12 }, (_, m) => {
      const mb = getMonthBounds(year, m);
      return {
        key: `${year}-${m + 1}`,
        label: getMonthShortName(m),
        sublabel: mb.label,
        startDate: mb.start,
        endDate: mb.end,
        stats: aggregateRange(mb.start, mb.end, meals, bodyMetrics, dailyEnergy, workouts),
      };
    });

    return {
      rangeStart: start,
      rangeEnd: end,
      rangeLabel: String(year),
      isCurrentPeriod: year === todayDate.getFullYear(),
      buckets: rows,
    };
  }, [anchorDate, period, today, meals, bodyMetrics, dailyEnergy, workouts]);

  const summary = useMemo(
    () => aggregateRange(rangeStart, rangeEnd, meals, bodyMetrics, dailyEnergy, workouts),
    [rangeStart, rangeEnd, meals, bodyMetrics, dailyEnergy, workouts]
  );

  function shiftPeriod(dir: -1 | 1) {
    const d = parseIsoDate(anchorDate);
    if (period === "semanal") {
      setAnchorDate(addDays(anchorDate, dir * 7));
    } else if (period === "mensual") {
      setAnchorDate(toIsoDate(new Date(d.getFullYear(), d.getMonth() + dir, 1)));
    } else {
      setAnchorDate(toIsoDate(new Date(d.getFullYear() + dir, 0, 1)));
    }
  }

  function handleBucketClick(row: BucketRow) {
    if (period === "semanal") {
      onJumpToDate(row.startDate);
    } else if (period === "mensual") {
      setAnchorDate(row.startDate);
      setPeriod("semanal");
    } else {
      setAnchorDate(row.startDate);
      setPeriod("mensual");
    }
  }

  const maxChartKcal = useMemo(() => {
    let maxVal = profile.daily_kcal_target;
    for (const b of buckets) {
      if (b.stats.avgKcal && b.stats.avgKcal > maxVal) maxVal = b.stats.avgKcal;
      if (b.stats.avgBurn && b.stats.avgBurn > maxVal) maxVal = b.stats.avgBurn;
    }
    return Math.max(1500, Math.ceil(maxVal / 250) * 250);
  }, [buckets, profile.daily_kcal_target]);

  const deficitOk =
    summary.avgDeficit !== null && summary.avgDeficit >= profile.daily_deficit_target - 80;

  return (
    <div className="space-y-4">
      {/* Period filter switch */}
      <div className="bg-white border border-[#E2E6EE] rounded-2xl p-3 space-y-3">
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#EDF0F5] rounded-xl text-[13px] font-semibold">
          {(
            [
              ["semanal", "Semanal"],
              ["mensual", "Mensual"],
              ["anual", "Anual"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPeriod(id)}
              className={`py-2 rounded-lg transition-colors ${
                period === id ? "bg-white text-[#121826] shadow-xs" : "text-[#5C667A]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Period navigator */}
        <div className="flex items-center justify-between gap-2 px-1">
          <button
            type="button"
            onClick={() => shiftPeriod(-1)}
            aria-label="Periodo anterior"
            className="p-2 rounded-xl bg-[#F6F7F9] text-[#121826] hover:bg-[#EDF0F5]"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="text-center">
            <p className="text-[15px] font-bold text-[#121826] capitalize">{rangeLabel}</p>
            {!isCurrentPeriod && (
              <button
                type="button"
                onClick={() => setAnchorDate(today)}
                className="text-[12px] font-semibold text-[#2563EB] hover:underline"
              >
                Volver al periodo actual
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => shiftPeriod(1)}
            aria-label="Periodo siguiente"
            className="p-2 rounded-xl bg-[#F6F7F9] text-[#121826] hover:bg-[#EDF0F5]"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Average KPIs */}
      <div className="grid grid-cols-2 gap-2.5">
        <AvgCard
          icon={Flame}
          label="Consumo promedio"
          value={summary.avgKcal !== null ? `${summary.avgKcal.toLocaleString("es-PE")} kcal` : "—"}
          sub={
            summary.daysWithMeals > 0
              ? `${summary.avgProtein ?? 0} g prot · ${summary.daysWithMeals} d`
              : "Sin registros"
          }
        />
        <AvgCard
          icon={Watch}
          label="Gasto promedio"
          value={summary.avgBurn !== null ? `${summary.avgBurn.toLocaleString("es-PE")} kcal` : "—"}
          sub={
            summary.daysWithBurn > 0
              ? `En ${summary.daysWithBurn} día${summary.daysWithBurn > 1 ? "s" : ""}`
              : "Sincroniza Garmin"
          }
        />
        <AvgCard
          icon={TrendingDown}
          label="Déficit neto prom."
          value={
            summary.avgDeficit !== null
              ? `${summary.avgDeficit >= 0 ? "−" : "+"}${Math.abs(summary.avgDeficit)} kcal`
              : "—"
          }
          accent={
            summary.avgDeficit === null
              ? "neutral"
              : deficitOk
                ? "teal"
                : summary.avgDeficit > 0
                  ? "amber"
                  : "coral"
          }
          sub={
            summary.daysWithDeficit > 0
              ? `Meta −${profile.daily_deficit_target} kcal/d`
              : "Requiere consumo + gasto"
          }
        />
        <AvgCard
          icon={Scale}
          label="Peso y grasa prom."
          value={summary.avgWeight !== null ? `${summary.avgWeight.toFixed(1)} kg` : "—"}
          sub={
            [
              summary.avgBodyFat !== null ? `${summary.avgBodyFat.toFixed(1)}% grasa` : null,
              summary.weightDelta !== null
                ? `${summary.weightDelta > 0 ? "+" : ""}${summary.weightDelta.toFixed(1)} kg`
                : null,
              `${summary.workoutCount} entreno${summary.workoutCount === 1 ? "" : "s"}`,
            ]
              .filter(Boolean)
              .join(" · ")
          }
        />
      </div>

      {/* Visual comparison bars (Consumo vs Gasto) */}
      <section className="bg-white border border-[#E2E6EE] rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[14px] font-bold text-[#121826]">
            Consumo vs. gasto promedio
          </h3>
          <div className="flex items-center gap-3 text-[11px] text-[#5C667A]">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#2563EB]" />
              Consumo
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#CBD2DF]" />
              Gasto
            </span>
          </div>
        </div>

        <div
          className="grid gap-1.5 items-end h-32 pt-2"
          style={{ gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))` }}
        >
          {buckets.map((b) => {
            const cPct = b.stats.avgKcal
              ? Math.max(6, Math.min(100, (b.stats.avgKcal / maxChartKcal) * 100))
              : 0;
            const gPct = b.stats.avgBurn
              ? Math.max(6, Math.min(100, (b.stats.avgBurn / maxChartKcal) * 100))
              : 0;
            return (
              <button
                key={b.key}
                type="button"
                onClick={() => handleBucketClick(b)}
                title={`${b.sublabel || b.label}: Consumo ${b.stats.avgKcal ?? "—"} kcal, Gasto ${b.stats.avgBurn ?? "—"} kcal`}
                className="h-full flex flex-col items-center justify-end gap-1 group"
              >
                <div className="w-full flex-1 flex items-end justify-center gap-0.5 px-0.5">
                  <div
                    className="w-1/2 max-w-[10px] rounded-t-sm bg-[#2563EB] transition-all"
                    style={{ height: `${cPct}%` }}
                  />
                  <div
                    className="w-1/2 max-w-[10px] rounded-t-sm bg-[#CBD2DF] transition-all"
                    style={{ height: `${gPct}%` }}
                  />
                </div>
                <span className="text-[10px] font-semibold text-[#5C667A] group-hover:text-[#2563EB] truncate w-full text-center capitalize">
                  {period === "semanal" ? b.label.split(" ")[0] : b.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Interactive drill-down breakdown table */}
      <section className="bg-white border border-[#E2E6EE] rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E6EE] flex items-center justify-between">
          <h3 className="text-[14px] font-bold text-[#121826]">
            {period === "semanal"
              ? "Detalle por día"
              : period === "mensual"
                ? "Promedio por semana"
                : "Promedio por mes"}
          </h3>
          <span className="text-[11px] text-[#5C667A]">
            {period === "semanal" ? "Toca un día para abrirlo" : "Toca para profundizar"}
          </span>
        </div>

        <div className="divide-y divide-[#E2E6EE]">
          {buckets.map((row) => {
            const s = row.stats;
            const hasAny =
              s.avgKcal !== null ||
              s.avgBurn !== null ||
              s.avgWeight !== null ||
              s.workoutCount > 0;

            return (
              <button
                key={row.key}
                type="button"
                onClick={() => handleBucketClick(row)}
                className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[#F6F7F9] transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-[13.5px] font-bold text-[#121826] capitalize">
                    {row.label}
                  </p>
                  {row.sublabel && period !== "semanal" && (
                    <p className="text-[11.5px] text-[#5C667A] capitalize">{row.sublabel}</p>
                  )}
                </div>

                {hasAny ? (
                  <div className="flex items-center gap-3 text-right tabular text-[12.5px]">
                    <div>
                      <p className="font-bold text-[#121826]">
                        {s.avgKcal !== null ? `${s.avgKcal}` : "—"}
                        <span className="text-[#8B95A9] font-normal"> / </span>
                        {s.avgBurn !== null ? `${s.avgBurn}` : "—"}
                      </p>
                      <p className="text-[11px] text-[#5C667A]">
                        {s.avgProtein !== null ? `${s.avgProtein}g P` : ""}
                        {s.avgDeficit !== null
                          ? `${s.avgProtein !== null ? " · " : ""}${s.avgDeficit >= 0 ? "−" : "+"}${Math.abs(s.avgDeficit)} déf`
                          : ""}
                      </p>
                    </div>
                    {s.avgWeight !== null && (
                      <span className="text-[12px] font-semibold text-[#2563EB] w-13 text-right">
                        {s.avgWeight.toFixed(1)} kg
                      </span>
                    )}
                  </div>
                ) : (
                  <span className="text-[12px] text-[#8B95A9]">Sin datos</span>
                )}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function AvgCard({
  icon: Icon,
  label,
  value,
  sub,
  accent = "neutral",
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub: string;
  accent?: "neutral" | "teal" | "amber" | "coral";
}) {
  const valueTone =
    accent === "teal"
      ? "text-[#0D9488]"
      : accent === "amber"
        ? "text-[#D97706]"
        : accent === "coral"
          ? "text-[#DC2626]"
          : "text-[#121826]";

  return (
    <div className="bg-white border border-[#E2E6EE] rounded-2xl p-3.5">
      <div className="flex items-center gap-1.5 text-[#5C667A] mb-1">
        <Icon className="w-3.5 h-3.5 text-[#2563EB]" />
        <span className="text-[12px] font-semibold truncate">{label}</span>
      </div>
      <p className={`text-[18px] font-extrabold tabular leading-tight ${valueTone}`}>
        {value}
      </p>
      <p className="text-[11.5px] text-[#5C667A] mt-1 truncate tabular">{sub}</p>
    </div>
  );
}
