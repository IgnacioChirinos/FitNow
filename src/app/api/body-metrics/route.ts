import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/api-auth";

const createSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  weight_kg: z.number().min(25).max(300),
  body_fat_pct: z.number().min(3).max(70).nullable().optional(),
  notes: z.string().max(300).nullable().optional(),
});

export async function POST(request: Request) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const json = await request.json();
  const parsed = createSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Revisa el peso y porcentaje de grasa." },
      { status: 400 }
    );
  }

  if (auth.ctx.mode === "demo") {
    return NextResponse.json({
      metric: {
        id: `demo-bm-${parsed.data.date}`,
        date: parsed.data.date,
        weight_kg: parsed.data.weight_kg,
        body_fat_pct: parsed.data.body_fat_pct ?? null,
        notes: parsed.data.notes ?? null,
      },
    });
  }

  const { data, error } = await auth.ctx.supabase
    .from("body_metrics")
    .upsert(
      {
        user_id: auth.ctx.user.id,
        date: parsed.data.date,
        weight_kg: parsed.data.weight_kg,
        body_fat_pct: parsed.data.body_fat_pct ?? null,
        notes: parsed.data.notes ?? null,
      },
      { onConflict: "user_id,date" }
    )
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    metric: {
      ...data,
      weight_kg: Number(data.weight_kg),
      body_fat_pct: data.body_fat_pct !== null ? Number(data.body_fat_pct) : null,
    },
  });
}

export async function DELETE(request: Request) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Falta el id del registro." }, { status: 400 });
  }

  if (auth.ctx.mode === "demo") {
    return NextResponse.json({ deleted: id });
  }

  const { error } = await auth.ctx.supabase
    .from("body_metrics")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.ctx.user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ deleted: id });
}
