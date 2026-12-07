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

interface FetchResult {
  ok: boolean;
  status: number;
  data: unknown;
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

async function fetchGarminJson(path: string, bearer: string): Promise<FetchResult> {
  const res = await fetch(`${GARMIN_BASE}${path}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${bearer}`,
      Accept: "application/json",
    },
    cache: "no-store",
  });

  if (!res.ok) {
    return { ok: false, status: res.status, data: null };
  }
  try {
    const data = await res.json();
    return { ok: true, status: res.status, data };
  } catch {
    return { ok: true, status: res.status, data: null };
  }
}

function asNumber(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) {
    return Number(v);
  }
  return null;
}

function extractRecords(payload: unknown): Array<{ record: Record<string, unknown>; keyDate?: string }> {
  if (!payload) return [];

  if (Array.isArray(payload)) {
    return payload
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
      .map((record) => ({ record }));
  }

  if (typeof payload !== "object") return [];
  const obj = payload as Record<string, unknown>;

  // Check common wrapper arrays (e.g. { dailySummaries: [...] }, { data: [...] }, { items: [...] })
  const wrapperKeys = [
    "dailySummaries",
    "userSummaries",
    "summaries",
    "data",
    "items",
    "values",
    "results",
    "wellnessSummaries",
  ];
  for (const key of wrapperKeys) {
    if (Array.isArray(obj[key])) {
      return (obj[key] as unknown[])
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
        .map((record) => ({ record }));
    }
  }

  // Check if any property is an array of summary objects
  for (const val of Object.values(obj)) {
    if (Array.isArray(val) && val.length > 0 && typeof val[0] === "object" && val[0] !== null) {
      return (val as unknown[])
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
        .map((record) => ({ record }));
    }
  }

  // Check if object is a date-keyed map like { "2026-12-06": { ... } }
  const dateEntries = Object.entries(obj).filter(
    ([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && v && typeof v === "object"
  );
  if (dateEntries.length > 0) {
    return dateEntries.map(([k, v]) => ({
      record: v as Record<string, unknown>,
      keyDate: k,
    }));
  }

  // Otherwise treat the object itself as a single daily summary record
  return [{ record: obj }];
}

function parseDailySummaryRecord(
  rawRec: Record<string, unknown>,
  fallbackDate: string
): GarminDailyEnergySync | null {
  // Some Garmin v2 responses nest metrics inside summary / dailySummary / allDaySummary
  const nested =
    (rawRec.dailySummary && typeof rawRec.dailySummary === "object"
      ? (rawRec.dailySummary as Record<string, unknown>)
      : null) ||
    (rawRec.summary && typeof rawRec.summary === "object"
      ? (rawRec.summary as Record<string, unknown>)
      : null) ||
    (rawRec.allDaySummary && typeof rawRec.allDaySummary === "object"
      ? (rawRec.allDaySummary as Record<string, unknown>)
      : null);

  const rec = nested ? { ...rawRec, ...nested } : rawRec;

  const dateCandidate =
    (typeof rec.calendarDate === "string" && rec.calendarDate.slice(0, 10)) ||
    (typeof rec.date === "string" && rec.date.slice(0, 10)) ||
    (typeof rec.summaryDate === "string" && rec.summaryDate.slice(0, 10)) ||
    (typeof rec.startDate === "string" && rec.startDate.slice(0, 10)) ||
    fallbackDate;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateCandidate)) return null;

  const resting = asNumber(
    rec.bmrKilocalories ??
      rec.restingKilocalories ??
      rec.bmrCalories ??
      rec.restingCalories
  );
  const active = asNumber(
    rec.activeKilocalories ??
      rec.wellnessActiveKilocalories ??
      rec.activeCalories ??
      rec.burnedKilocalories
  );
  const totalRaw = asNumber(
    rec.totalKilocalories ??
      rec.wellnessKilocalories ??
      rec.totalCalories ??
      rec.calories
  );

  const computedSum =
    resting !== null || active !== null ? (resting ?? 0) + (active ?? 0) : null;
  const total =
    totalRaw !== null && totalRaw > 0
      ? totalRaw
      : computedSum !== null && computedSum > 0
        ? computedSum
        : null;

  if (total === null) return null;

  const steps = asNumber(rec.totalSteps ?? rec.steps);

  return {
    date: dateCandidate,
    total_kcal: Math.round(total),
    resting_kcal: resting !== null ? Math.round(resting) : null,
    active_kcal: active !== null ? Math.round(active) : null,
    steps: steps !== null ? Math.round(steps) : null,
  };
}

async function resolveDisplayName(bearer: string): Promise<string | null> {
  const candidates = [
    "/userprofile-service/socialProfile",
    "/userprofile-service/userprofile/personal-information",
  ];
  for (const path of candidates) {
    const res = await fetchGarminJson(path, bearer);
    if (res.ok && res.data && typeof res.data === "object") {
      const d = res.data as Record<string, unknown>;
      const name =
        (typeof d.displayName === "string" && d.displayName.trim()) ||
        (typeof d.userName === "string" && d.userName.trim());
      if (name) return name;
    }
  }
  return null;
}

export async function fetchGarminData(
  apiKey: string,
  days = 14,
  endDateOverride?: string
): Promise<{
  dailyEnergy: GarminDailyEnergySync[];
  workouts: GarminWorkoutSync[];
  warnings: string[];
}> {
  const clampedDays = Math.min(Math.max(days, 1), 30);
  const bearer = await exchangePersonalApiKeyForToken(apiKey);
  const endDate =
    endDateOverride && /^\d{4}-\d{2}-\d{2}$/.test(endDateOverride)
      ? endDateOverride
      : todayIso();
  const startDate = addDays(endDate, -(clampedDays - 1));
  const warnings: string[] = [];
  const diagnostics: string[] = [];

  const energyByDate = new Map<string, GarminDailyEnergySync>();

  // Strategy 1: v2 range endpoint
  const v2Res = await fetchGarminJson(
    `/usersummary-service/v2/dailysummaries?startDate=${startDate}&endDate=${endDate}`,
    bearer
  );
  if (v2Res.ok && v2Res.data) {
    const items = extractRecords(v2Res.data);
    for (const { record, keyDate } of items) {
      const parsed = parseDailySummaryRecord(record, keyDate || endDate);
      if (parsed) energyByDate.set(parsed.date, parsed);
    }
    if (energyByDate.size === 0 && typeof v2Res.data === "object") {
      const keys = Object.keys(v2Res.data as Record<string, unknown>).slice(0, 6);
      diagnostics.push(`v2/dailysummaries 200 sin calorías (claves: ${keys.join(", ") || "vacío"})`);
    }
  } else {
    diagnostics.push(`v2/dailysummaries HTTP ${v2Res.status}`);
  }

  // Strategy 2: Per-day usersummary endpoint (direct query param)
  if (energyByDate.size === 0) {
    const dates = Array.from({ length: clampedDays }, (_, i) => addDays(endDate, -i));
    let firstStatus = 0;
    let sampleKeys = "";

    const results = await Promise.all(
      dates.map(async (d) => {
        const res = await fetchGarminJson(
          `/usersummary-service/usersummary/daily?calendarDate=${d}`,
          bearer
        );
        if (!firstStatus) firstStatus = res.status;
        if (res.ok && res.data && typeof res.data === "object") {
          const items = extractRecords(res.data);
          if (!sampleKeys && items[0]) {
            sampleKeys = Object.keys(items[0].record).slice(0, 6).join(", ");
          }
          for (const { record, keyDate } of items) {
            const parsed = parseDailySummaryRecord(record, keyDate || d);
            if (parsed) return parsed;
          }
        }
        return null;
      })
    );
    for (const r of results) {
      if (r) energyByDate.set(r.date, r);
    }
    if (energyByDate.size === 0) {
      diagnostics.push(
        `usersummary/daily HTTP ${firstStatus}${sampleKeys ? ` (claves: ${sampleKeys})` : ""}`
      );
    }
  }

  // Strategy 3: Legacy displayName path if profile endpoint is available
  if (energyByDate.size === 0) {
    const displayName = await resolveDisplayName(bearer);
    if (displayName) {
      const dates = Array.from({ length: Math.min(clampedDays, 14) }, (_, i) =>
        addDays(endDate, -i)
      );
      const results = await Promise.all(
        dates.map(async (d) => {
          const res = await fetchGarminJson(
            `/usersummary-service/usersummary/daily/${encodeURIComponent(displayName)}?calendarDate=${d}`,
            bearer
          );
          if (res.ok && res.data) {
            for (const { record, keyDate } of extractRecords(res.data)) {
              const parsed = parseDailySummaryRecord(record, keyDate || d);
              if (parsed) return parsed;
            }
          }
          return null;
        })
      );
      for (const r of results) {
        if (r) energyByDate.set(r.date, r);
      }
    }
  }

  // Strategy 4: Wellness activity summary range fallback
  if (energyByDate.size === 0) {
    const wellnessRes = await fetchGarminJson(
      `/wellnessactivity-service/activity/summary/range/${startDate}/${endDate}`,
      bearer
    );
    if (wellnessRes.ok && wellnessRes.data) {
      for (const { record, keyDate } of extractRecords(wellnessRes.data)) {
        const parsed = parseDailySummaryRecord(record, keyDate || endDate);
        if (parsed) energyByDate.set(parsed.date, parsed);
      }
    } else {
      diagnostics.push(`wellnessactivity HTTP ${wellnessRes.status}`);
    }
  }

  // Activities / Workouts
  const workouts: GarminWorkoutSync[] = [];
  const activitiesRes = await fetchGarminJson(
    `/activitylist-service/activities/search/activities?startDate=${startDate}&endDate=${endDate}&limit=40`,
    bearer
  );

  if (activitiesRes.ok && Array.isArray(activitiesRes.data)) {
    for (const raw of activitiesRes.data) {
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
    warnings.push(
      `No se pudieron listar actividades de Garmin (HTTP ${activitiesRes.status}).`
    );
  }

  const dailyEnergy = Array.from(energyByDate.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  if (dailyEnergy.length === 0) {
    warnings.push(
      `Garmin no devolvió calorías diarias (${diagnostics.join(" · ")}). Verifica en Garmin Connect Web que tu Personal API Key tenga permisos de datos diarios/bienestar.`
    );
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
