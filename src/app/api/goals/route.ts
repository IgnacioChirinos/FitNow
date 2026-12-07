import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/api-auth";
import { todayIso } from "@/lib/date";

const goalSchema = z.object({
  title: z.string().min(2).max(120),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  target_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start_weight_kg: z.number().min(25).max(300).nullable().optional(),
  target_weight_kg: z.number().min(25).max(300).nullable().optional(),
  start_body_fat_pct: z.number().min(3).max(70).nullable().optional(),
  target_body_fat_pct: z.number().min(3).max(70).nullable().optional(),
});

export async function POST(request: Request) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const json = await request.json();
  const parsed = goalSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Revisa los datos del objetivo." },
      { status: 400 }
    );
  }

  const startDate = parsed.data.start_date || todayIso();

  if (auth.ctx.mode === "demo") {
    return NextResponse.json({
      goal: {
        id: `demo-goal-${Date.now()}`,
        title: parsed.data.title,
        start_date: startDate,
        target_date: parsed.data.target_date,
        start_weight_kg: parsed.data.start_weight_kg ?? null,
        target_weight_kg: parsed.data.target_weight_kg ?? null,
        start_body_fat_pct: parsed.data.start_body_fat_pct ?? null,
        target_body_fat_pct: parsed.data.target_body_fat_pct ?? null,
        is_active: true,
      },
    });
  }

  // Mark previous active goals inactive before inserting the new active goal
  await auth.ctx.supabase
    .from("goals")
    .update({ is_active: false })
    .eq("user_id", auth.ctx.user.id)
    .eq("is_active", true);

  const { data, error } = await auth.ctx.supabase
    .from("goals")
    .insert({
      user_id: auth.ctx.user.id,
      title: parsed.data.title,
      start_date: startDate,
      target_date: parsed.data.target_date,
      start_weight_kg: parsed.data.start_weight_kg ?? null,
      target_weight_kg: parsed.data.target_weight_kg ?? null,
      start_body_fat_pct: parsed.data.start_body_fat_pct ?? null,
      target_body_fat_pct: parsed.data.target_body_fat_pct ?? null,
      is_active: true,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    goal: {
      ...data,
      start_weight_kg: data.start_weight_kg !== null ? Number(data.start_weight_kg) : null,
      target_weight_kg: data.target_weight_kg !== null ? Number(data.target_weight_kg) : null,
      start_body_fat_pct:
        data.start_body_fat_pct !== null ? Number(data.start_body_fat_pct) : null,
      target_body_fat_pct:
        data.target_body_fat_pct !== null ? Number(data.target_body_fat_pct) : null,
    },
  });
}

export async function DELETE(request: Request) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Falta el id del objetivo." }, { status: 400 });
  }

  if (auth.ctx.mode === "demo") {
    return NextResponse.json({ deleted: id });
  }

  const { error } = await auth.ctx.supabase
    .from("goals")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.ctx.user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ deleted: id });
}
