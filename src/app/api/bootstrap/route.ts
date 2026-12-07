import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/api-auth";
import { buildDemoBootstrap } from "@/lib/demo-data";
import { addDays, todayIso } from "@/lib/date";
import type { AppBootstrapData, UserProfile } from "@/types/domain";

const DEFAULT_PROFILE: UserProfile = {
  display_name: "Mi perfil",
  daily_kcal_target: 1850,
  daily_protein_g: 150,
  daily_carbs_g: 175,
  daily_fat_g: 60,
  daily_deficit_target: 500,
  dietary_notes: "",
  has_garmin_key: false,
};

export async function GET() {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  if (auth.ctx.mode === "demo") {
    return NextResponse.json(buildDemoBootstrap());
  }

  const { supabase, user } = auth.ctx;
  const today = todayIso();
  const mealsFrom = addDays(today, -365);
  const metricsFrom = addDays(today, -730);
  const energyFrom = addDays(today, -365);

  const [profileRes, goalsRes, mealsRes, metricsRes, energyRes, workoutsRes] = await Promise.all([
    supabase
      .from("user_profiles")
      .select(
        "display_name, daily_kcal_target, daily_protein_g, daily_carbs_g, daily_fat_g, daily_deficit_target, dietary_notes, garmin_api_key_enc"
      )
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("goals")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("meal_entries")
      .select("*")
      .eq("user_id", user.id)
      .gte("date", mealsFrom)
      .order("created_at", { ascending: true }),
    supabase
      .from("body_metrics")
      .select("*")
      .eq("user_id", user.id)
      .gte("date", metricsFrom)
      .order("date", { ascending: true }),
    supabase
      .from("daily_energy")
      .select("*")
      .eq("user_id", user.id)
      .gte("date", energyFrom)
      .order("date", { ascending: true }),
    supabase
      .from("workouts")
      .select("*")
      .eq("user_id", user.id)
      .gte("date", energyFrom)
      .order("date", { ascending: false }),
  ]);

  let profile: UserProfile = DEFAULT_PROFILE;

  if (profileRes.data) {
    profile = {
      display_name: profileRes.data.display_name,
      daily_kcal_target: profileRes.data.daily_kcal_target,
      daily_protein_g: profileRes.data.daily_protein_g,
      daily_carbs_g: profileRes.data.daily_carbs_g,
      daily_fat_g: profileRes.data.daily_fat_g,
      daily_deficit_target: profileRes.data.daily_deficit_target,
      dietary_notes: profileRes.data.dietary_notes || "",
      has_garmin_key: Boolean(profileRes.data.garmin_api_key_enc),
    };
  } else {
    // Auto-create default profile row for first login
    const fallbackName = user.email?.split("@")[0] || "Mi perfil";
    await supabase.from("user_profiles").upsert({
      user_id: user.id,
      display_name: fallbackName,
    });
    profile = { ...DEFAULT_PROFILE, display_name: fallbackName };
  }

  const payload: AppBootstrapData = {
    mode: "supabase",
    userEmail: user.email ?? null,
    profile,
    goals: (goalsRes.data || []).map((g) => ({
      ...g,
      start_weight_kg: g.start_weight_kg !== null ? Number(g.start_weight_kg) : null,
      target_weight_kg: g.target_weight_kg !== null ? Number(g.target_weight_kg) : null,
      start_body_fat_pct: g.start_body_fat_pct !== null ? Number(g.start_body_fat_pct) : null,
      target_body_fat_pct: g.target_body_fat_pct !== null ? Number(g.target_body_fat_pct) : null,
    })),
    meals: (mealsRes.data || []).map((m) => ({
      ...m,
      kcal: Number(m.kcal),
      protein_g: Number(m.protein_g),
      carbs_g: Number(m.carbs_g),
      fat_g: Number(m.fat_g),
      items: Array.isArray(m.items) ? m.items : [],
    })),
    bodyMetrics: (metricsRes.data || []).map((b) => ({
      ...b,
      weight_kg: Number(b.weight_kg),
      body_fat_pct: b.body_fat_pct !== null ? Number(b.body_fat_pct) : null,
    })),
    dailyEnergy: (energyRes.data || []).map((e) => ({
      ...e,
      total_kcal: Number(e.total_kcal),
      resting_kcal: e.resting_kcal !== null ? Number(e.resting_kcal) : null,
      active_kcal: e.active_kcal !== null ? Number(e.active_kcal) : null,
      steps: e.steps !== null ? Number(e.steps) : null,
    })),
    workouts: (workoutsRes.data || []).map((w) => ({
      ...w,
      duration_min: Number(w.duration_min),
      calories_kcal: Number(w.calories_kcal),
      avg_hr: w.avg_hr !== null ? Number(w.avg_hr) : null,
      distance_km: w.distance_km !== null ? Number(w.distance_km) : null,
    })),
    garminConfiguredByEnv: Boolean(process.env.GARMIN_PERSONAL_API_KEY?.trim()),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
  };

  return NextResponse.json(payload);
}
