import type { BodyMetric, Goal, MealEntry } from "@/types/domain";
import { diffDays, todayIso } from "./date";

export interface DailyMacros {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  plannedKcal: number;
  plannedProtein_g: number;
  consumedCount: number;
  plannedCount: number;
}

export function computeDailyMacros(meals: MealEntry[], date: string): DailyMacros {
  const dayMeals = meals.filter((m) => m.date === date);
  const res: DailyMacros = {
    kcal: 0,
    protein_g: 0,
    carbs_g: 0,
    fat_g: 0,
    plannedKcal: 0,
    plannedProtein_g: 0,
    consumedCount: 0,
    plannedCount: 0,
  };

  for (const m of dayMeals) {
    if (m.status === "consumed") {
      res.kcal += m.kcal;
      res.protein_g += m.protein_g;
      res.carbs_g += m.carbs_g;
      res.fat_g += m.fat_g;
      res.consumedCount += 1;
    } else {
      res.plannedKcal += m.kcal;
      res.plannedProtein_g += m.protein_g;
      res.plannedCount += 1;
    }
  }
  return res;
}

export interface GoalPaceSummary {
  latestWeightKg: number | null;
  latestBodyFatPct: number | null;
  fatMassKg: number | null;
  leanMassKg: number | null;
  targetFatMassKg: number | null;
  daysRemaining: number;
  weightDeltaRemainingKg: number | null;
  requiredWeeklyKg: number | null; // negative means losing weight
  actualWeeklyKg: number | null; // negative means losing weight
  status: "sin_datos" | "midiendo" | "en_ruta" | "lento" | "desviado";
  statusLabel: string;
}

export function computeGoalPace(metrics: BodyMetric[], goal: Goal | null): GoalPaceSummary {
  const sorted = [...metrics].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted.length > 0 ? sorted[sorted.length - 1] : null;
  const latestWithBf = [...sorted].reverse().find((m) => m.body_fat_pct !== null) ?? null;

  const latestWeightKg = latest ? latest.weight_kg : null;
  const latestBodyFatPct = latestWithBf?.body_fat_pct ?? null;
  const fatMassKg =
    latestWeightKg !== null && latestBodyFatPct !== null
      ? round1((latestWeightKg * latestBodyFatPct) / 100)
      : null;
  const leanMassKg =
    latestWeightKg !== null && fatMassKg !== null ? round1(latestWeightKg - fatMassKg) : null;

  const daysRemaining = goal ? Math.max(0, diffDays(todayIso(), goal.target_date)) : 0;

  let targetFatMassKg: number | null = null;
  if (goal?.target_weight_kg && goal?.target_body_fat_pct) {
    targetFatMassKg = round1((goal.target_weight_kg * goal.target_body_fat_pct) / 100);
  } else if (leanMassKg !== null && goal?.target_body_fat_pct) {
    const impliedTargetKg = leanMassKg / (1 - goal.target_body_fat_pct / 100);
    targetFatMassKg = round1(impliedTargetKg - leanMassKg);
  }

  // Compute actual weekly trend via linear regression over the last 21 days
  let actualWeeklyKg: number | null = null;
  if (latest) {
    const recent = sorted.filter((m) => diffDays(m.date, latest.date) <= 21);
    if (recent.length >= 3) {
      const origin = recent[0].date;
      const span = diffDays(origin, recent[recent.length - 1].date);
      if (span >= 5) {
        const pts = recent.map((m) => [diffDays(origin, m.date), m.weight_kg] as const);
        const n = pts.length;
        const meanX = pts.reduce((acc, p) => acc + p[0], 0) / n;
        const meanY = pts.reduce((acc, p) => acc + p[1], 0) / n;
        const num = pts.reduce((acc, p) => acc + (p[0] - meanX) * (p[1] - meanY), 0);
        const den = pts.reduce((acc, p) => acc + (p[0] - meanX) ** 2, 0);
        if (den > 0) {
          actualWeeklyKg = round2((num / den) * 7);
        }
      }
    }
  }

  const targetKg = goal?.target_weight_kg ?? null;
  const weightDeltaRemainingKg =
    latestWeightKg !== null && targetKg !== null ? round1(targetKg - latestWeightKg) : null;
  const requiredWeeklyKg =
    weightDeltaRemainingKg !== null && daysRemaining > 0
      ? round2((weightDeltaRemainingKg / daysRemaining) * 7)
      : null;

  let status: GoalPaceSummary["status"] = "sin_datos";
  let statusLabel = "Sin pesajes";

  if (latestWeightKg !== null) {
    if (requiredWeeklyKg === null || actualWeeklyKg === null) {
      status = "midiendo";
      statusLabel = "Recopilando tendencia";
    } else if (requiredWeeklyKg < 0) {
      // Cutting goal: negative actualWeeklyKg is progress
      const ratio = actualWeeklyKg / requiredWeeklyKg;
      if (ratio >= 0.85) {
        status = "en_ruta";
        statusLabel = "En ruta";
      } else if (ratio >= 0.5) {
        status = "lento";
        statusLabel = "Ritmo moderado";
      } else {
        status = "desviado";
        statusLabel = "Por debajo del ritmo";
      }
    } else if (requiredWeeklyKg > 0) {
      // Bulking goal
      const ratio = actualWeeklyKg / requiredWeeklyKg;
      if (ratio >= 0.8) {
        status = "en_ruta";
        statusLabel = "En ruta";
      } else if (ratio >= 0.45) {
        status = "lento";
        statusLabel = "Ritmo moderado";
      } else {
        status = "desviado";
        statusLabel = "Por debajo del ritmo";
      }
    } else {
      status = "en_ruta";
      statusLabel = "Objetivo alcanzado";
    }
  }

  return {
    latestWeightKg,
    latestBodyFatPct,
    fatMassKg,
    leanMassKg,
    targetFatMassKg,
    daysRemaining,
    weightDeltaRemainingKg,
    requiredWeeklyKg,
    actualWeeklyKg,
    status,
    statusLabel,
  };
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
