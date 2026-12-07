import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/api-auth";

const dailyEnergySchema = z.object({
  kind: z.literal("daily_energy"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  total_kcal: z.number().min(500).max(10000),
  resting_kcal: z.number().min(0).max(5000).nullable().optional(),
  active_kcal: z.number().min(0).max(7000).nullable().optional(),
  steps: z.number().min(0).max(150000).nullable().optional(),
});

const workoutSchema = z.object({
  kind: z.literal("workout"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z.string().min(1).max(140),
  activity_type: z.string().min(1).max(60).default("strength_training"),
  duration_min: z.number().min(1).max(1000),
  calories_kcal: z.number().min(0).max(6000),
  avg_hr: z.number().min(30).max(240).nullable().optional(),
  distance_km: z.number().min(0).max(300).nullable().optional(),
});

const payloadSchema = z.discriminatedUnion("kind", [dailyEnergySchema, workoutSchema]);

export async function POST(request: Request) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const json = await request.json();
  const parsed = payloadSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Datos inválidos." },
      { status: 400 }
    );
  }

  if (parsed.data.kind === "daily_energy") {
    const row = {
      date: parsed.data.date,
      total_kcal: Math.round(parsed.data.total_kcal),
      resting_kcal:
        parsed.data.resting_kcal != null ? Math.round(parsed.data.resting_kcal) : null,
      active_kcal:
        parsed.data.active_kcal != null ? Math.round(parsed.data.active_kcal) : null,
      steps: parsed.data.steps != null ? Math.round(parsed.data.steps) : null,
      source: "manual" as const,
      synced_at: new Date().toISOString(),
    };

    if (auth.ctx.mode === "demo") {
      return NextResponse.json({
        dailyEnergy: { id: `demo-energy-${row.date}`, ...row },
      });
    }

    const { data, error } = await auth.ctx.supabase
      .from("daily_energy")
      .upsert(
        {
          user_id: auth.ctx.user.id,
          ...row,
        },
        { onConflict: "user_id,date" }
      )
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ dailyEnergy: data });
  }

  // Manual workout
  const wRow = {
    date: parsed.data.date,
    title: parsed.data.title,
    activity_type: parsed.data.activity_type,
    duration_min: Math.round(parsed.data.duration_min),
    calories_kcal: Math.round(parsed.data.calories_kcal),
    avg_hr: parsed.data.avg_hr != null ? Math.round(parsed.data.avg_hr) : null,
    distance_km: parsed.data.distance_km ?? null,
    source: "manual" as const,
  };

  if (auth.ctx.mode === "demo") {
    return NextResponse.json({
      workout: { id: `demo-w-${Date.now()}`, ...wRow },
    });
  }

  const { data, error } = await auth.ctx.supabase
    .from("workouts")
    .insert({ user_id: auth.ctx.user.id, ...wRow })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ workout: data });
}

export async function DELETE(request: Request) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Falta el id del entrenamiento." }, { status: 400 });
  }

  if (auth.ctx.mode === "demo") {
    return NextResponse.json({ deleted: id });
  }

  const { error } = await auth.ctx.supabase
    .from("workouts")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.ctx.user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ deleted: id });
}
