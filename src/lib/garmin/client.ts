import { addDays, todayIso } from "@/lib/date";

const GARMIN_BASE = "https://personal.connectapi.garmin.com";
const TOKEN_ENDPOINT = `${GARMIN_BASE}/personalapitoken-service/personal-api/personal-api-key/token`;

export interface GarminDailyEnergySync {
  date: string;
  total_kcal: number;
  resting_kcal: number | null;
  active_kcal: number | null;
  steps: number | null;
}

export interface GarminWorkoutSync {
  garmin_activity_id: string;
  date: string;
  title: string;
  activity_type: string;
  duration_min: number;
  calories_kcal: number;
  avg_hr: number | null;
  distance_km: number | null;
}

async function exchangePersonalApiKeyForToken(apiKey: string): Promise<string> {
  const res = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `ApiKey ${apiKey.trim()}`,
      Accept: "application/json, text/plain",
    },
    cache: "no-store",
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `Garmin rechazó la Personal API Key (${res.status}). Verifica que siga vigente en Garmin Connect Web. ${body.slice(0, 140)}`
    );
  }

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const json = (await res.json()) as Record<string, unknown>;
    const token =
      (typeof json.token === "string" && json.token) ||
      (typeof json.access_token === "string" && json.access_token) ||
      (typeof json.accessToken === "string" && json.accessToken);
    if (!token) {
      throw new Error("Garmin devolvió una respuesta de token sin formato reconocido.");
    }
    return token;
  }

  const raw = (await res.text()).trim().replace(/^"|"$/g, "");
  if (!raw) {
    throw new Error("Garmin devolvió un token vacío.");
  }
  return raw;
}

async function fetchGarminJson(path: string, bearer: string): Promise<unknown | null> {
  const res = await fetch(`${GARMIN_BASE}${path}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${bearer}`,
      Accept: "application/json",
    },
    cache: "no-store",
  });

  if (!res.ok) {
    return null;
  }
  return res.json();
}

function asNumber(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) {
    return Number(v);
  }
  return null;
}

function parseDailySummaryRecord(
  rec: Record<string, unknown>,
  fallbackDate: string
): GarminDailyEnergySync | null {
  const dateRaw =
    (typeof rec.calendarDate === "string" && rec.calendarDate.slice(0, 10)) || fallbackDate;

  const resting = asNumber(rec.bmrKilocalories ?? rec.restingKilocalories);
  const active = asNumber(rec.activeKilocalories);
  const totalRaw = asNumber(rec.totalKilocalories);
  const total =
    totalRaw ?? (resting !== null || active !== null ? (resting ?? 0) + (active ?? 0) : null);

  if (total === null || total <= 0) return null;

  return {
    date: dateRaw,
    total_kcal: Math.round(total),
    resting_kcal: resting !== null ? Math.round(resting) : null,
    active_kcal: active !== null ? Math.round(active) : null,
    steps: asNumber(rec.totalSteps) !== null ? Math.round(asNumber(rec.totalSteps)!) : null,
  };
}

export async function fetchGarminData(apiKey: string, days = 7): Promise<{
  dailyEnergy: GarminDailyEnergySync[];
  workouts: GarminWorkoutSync[];
  warnings: string[];
}> {
  const clampedDays = Math.min(Math.max(days, 1), 14);
  const bearer = await exchangePersonalApiKeyForToken(apiKey);
  const endDate = todayIso();
  const startDate = addDays(endDate, -(clampedDays - 1));
  const warnings: string[] = [];

  // 1. Daily summaries (try v2 range first, then per-day fallback)
  const dailyEnergy: GarminDailyEnergySync[] = [];
  const v2Range = await fetchGarminJson(
    `/usersummary-service/v2/dailysummaries?startDate=${startDate}&endDate=${endDate}`,
    bearer
  );

  if (Array.isArray(v2Range) && v2Range.length > 0) {
    for (const item of v2Range) {
      if (item && typeof item === "object") {
        const parsed = parseDailySummaryRecord(item as Record<string, unknown>, endDate);
        if (parsed) dailyEnergy.push(parsed);
      }
    }
  } else {
    // Fallback to single-day endpoint for recent days
    const dates = Array.from({ length: clampedDays }, (_, i) => addDays(endDate, -i));
    const results = await Promise.all(
      dates.map(async (d) => {
        const payload = await fetchGarminJson(
          `/usersummary-service/usersummary/daily?calendarDate=${d}`,
          bearer
        );
        if (payload && typeof payload === "object") {
          return parseDailySummaryRecord(payload as Record<string, unknown>, d);
        }
        return null;
      })
    );
    for (const r of results) {
      if (r) dailyEnergy.push(r);
    }
  }

  if (dailyEnergy.length === 0) {
    warnings.push(
      "No se encontraron resúmenes diarios de calorías en Garmin para los últimos días."
    );
  }

  // 2. Activities / Workouts
  const workouts: GarminWorkoutSync[] = [];
  const activitiesPayload = await fetchGarminJson(
    `/activitylist-service/activities/search/activities?startDate=${startDate}&endDate=${endDate}&limit=25`,
    bearer
  );

  if (Array.isArray(activitiesPayload)) {
    for (const raw of activitiesPayload) {
      if (!raw || typeof raw !== "object") continue;
      const act = raw as Record<string, unknown>;
      const id = act.activityId !== undefined ? String(act.activityId) : null;
      if (!id) continue;

      const startLocal =
        typeof act.startTimeLocal === "string"
          ? act.startTimeLocal.slice(0, 10)
          : typeof act.startTimeGMT === "string"
            ? act.startTimeGMT.slice(0, 10)
            : endDate;

      const typeObj =
        act.activityType && typeof act.activityType === "object"
          ? (act.activityType as Record<string, unknown>)
          : null;
      const typeKey =
        (typeObj && typeof typeObj.typeKey === "string" && typeObj.typeKey) || "other";

      const durationSec = asNumber(act.duration) ?? 0;
      const distanceMeters = asNumber(act.distance);
      const calories = asNumber(act.calories) ?? 0;
      const avgHr = asNumber(act.averageHR);

      workouts.push({
        garmin_activity_id: id,
        date: startLocal,
        title:
          (typeof act.activityName === "string" && act.activityName.trim()) ||
          formatGarminType(typeKey),
        activity_type: typeKey,
        duration_min: Math.max(1, Math.round(durationSec / 60)),
        calories_kcal: Math.max(0, Math.round(calories)),
        avg_hr: avgHr !== null ? Math.round(avgHr) : null,
        distance_km:
          distanceMeters !== null && distanceMeters > 100
            ? Math.round((distanceMeters / 1000) * 100) / 100
            : null,
      });
    }
  } else {
    warnings.push("No se pudieron listar actividades de Garmin en este intento.");
  }

  return { dailyEnergy, workouts, warnings };
}

function formatGarminType(key: string): string {
  const map: Record<string, string> = {
    running: "Carrera",
    strength_training: "Entrenamiento de fuerza",
    cycling: "Ciclismo",
    indoor_cycling: "Bici indoor",
    walking: "Caminata",
    soccer: "Fútbol",
    swimming: "Natación",
    hiit: "HIIT",
  };
  return map[key] || key.replace(/_/g, " ");
}
