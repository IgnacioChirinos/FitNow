import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/api-auth";
import { decryptSecret } from "@/lib/crypto";
import { fetchGarminData } from "@/lib/garmin/client";

const syncSchema = z.object({
  days: z.number().min(1).max(30).default(14),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export async function POST(request: Request) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const json = await request.json().catch(() => ({}));
  const parsed = syncSchema.safeParse(json);
  const days = parsed.success ? parsed.data.days : 14;
  const endDate = parsed.success ? parsed.data.endDate : undefined;

  let garminKey = process.env.GARMIN_PERSONAL_API_KEY?.trim() || "";

  if (auth.ctx.mode === "supabase") {
    const { data: profile } = await auth.ctx.supabase
      .from("user_profiles")
      .select("garmin_api_key_enc")
      .eq("user_id", auth.ctx.user.id)
      .maybeSingle();

    if (profile?.garmin_api_key_enc) {
      const decrypted = decryptSecret(profile.garmin_api_key_enc);
      if (decrypted) {
        garminKey = decrypted;
      }
    }
  }

  if (!garminKey) {
    return NextResponse.json(
      {
        error:
          "No hay una Garmin Personal API Key configurada. Agrégala en Ajustes o en la variable GARMIN_PERSONAL_API_KEY.",
      },
      { status: 400 }
    );
  }

  try {
    const { dailyEnergy, workouts, warnings } = await fetchGarminData(garminKey, days, endDate);

    if (auth.ctx.mode === "demo") {
      return NextResponse.json({
        syncedEnergy: dailyEnergy.map((e) => ({
          id: `garmin-energy-${e.date}`,
          ...e,
          source: "garmin" as const,
          synced_at: new Date().toISOString(),
        })),
        syncedWorkouts: workouts.map((w) => ({
          id: `garmin-w-${w.garmin_activity_id}`,
          ...w,
          source: "garmin" as const,
        })),
        warnings,
      });
    }

    const userId = auth.ctx.user.id;
    const syncedEnergy = [];
    const syncedWorkouts = [];

    if (dailyEnergy.length > 0) {
      const energyRows = dailyEnergy.map((e) => ({
        user_id: userId,
        date: e.date,
        total_kcal: e.total_kcal,
        resting_kcal: e.resting_kcal,
        active_kcal: e.active_kcal,
        steps: e.steps,
        source: "garmin",
        synced_at: new Date().toISOString(),
      }));

      const { data, error } = await auth.ctx.supabase
        .from("daily_energy")
        .upsert(energyRows, { onConflict: "user_id,date" })
        .select("*");

      if (error) throw new Error(error.message);
      if (data) syncedEnergy.push(...data);
    }

    if (workouts.length > 0) {
      for (const w of workouts) {
        const { data: existing } = await auth.ctx.supabase
          .from("workouts")
          .select("id")
          .eq("user_id", userId)
          .eq("garmin_activity_id", w.garmin_activity_id)
          .maybeSingle();

        if (existing) {
          const { data } = await auth.ctx.supabase
            .from("workouts")
            .update({
              date: w.date,
              title: w.title,
              activity_type: w.activity_type,
              duration_min: w.duration_min,
              calories_kcal: w.calories_kcal,
              avg_hr: w.avg_hr,
              distance_km: w.distance_km,
            })
            .eq("id", existing.id)
            .select("*")
            .single();
          if (data) syncedWorkouts.push(data);
        } else {
          const { data } = await auth.ctx.supabase
            .from("workouts")
            .insert({
              user_id: userId,
              garmin_activity_id: w.garmin_activity_id,
              date: w.date,
              title: w.title,
              activity_type: w.activity_type,
              duration_min: w.duration_min,
              calories_kcal: w.calories_kcal,
              avg_hr: w.avg_hr,
              distance_km: w.distance_km,
              source: "garmin",
            })
            .select("*")
            .single();
          if (data) syncedWorkouts.push(data);
        }
      }
    }

    return NextResponse.json({
      syncedEnergy,
      syncedWorkouts,
      warnings,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error al sincronizar con Garmin Connect.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
