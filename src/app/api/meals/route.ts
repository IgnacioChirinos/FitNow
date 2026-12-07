import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/api-auth";

const itemSchema = z.object({
  name: z.string().min(1),
  portion: z.string().optional(),
  kcal: z.number().min(0),
  protein_g: z.number().min(0),
  carbs_g: z.number().min(0),
  fat_g: z.number().min(0),
});

const mealCreateSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slot: z.enum(["desayuno", "almuerzo", "cena", "snack", "post_entreno", "extra"]),
  name: z.string().min(1).max(200),
  items: z.array(itemSchema).default([]),
  kcal: z.number().min(0).max(10000),
  protein_g: z.number().min(0).max(500).default(0),
  carbs_g: z.number().min(0).max(1000).default(0),
  fat_g: z.number().min(0).max(500).default(0),
  source: z.enum(["photo", "text", "ai_plan", "manual", "quick"]).default("manual"),
  status: z.enum(["planned", "consumed"]).default("consumed"),
  notes: z.string().max(600).nullable().optional(),
});

const batchCreateSchema = z.object({
  meals: z.array(mealCreateSchema).min(1).max(10),
});

const patchSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["planned", "consumed"]).optional(),
  name: z.string().min(1).max(200).optional(),
  slot: z.enum(["desayuno", "almuerzo", "cena", "snack", "post_entreno", "extra"]).optional(),
  kcal: z.number().min(0).max(10000).optional(),
  protein_g: z.number().min(0).max(500).optional(),
  carbs_g: z.number().min(0).max(1000).optional(),
  fat_g: z.number().min(0).max(500).optional(),
});

export async function POST(request: Request) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const json = await request.json();
  const isBatch = Array.isArray(json?.meals);

  if (isBatch) {
    const parsed = batchCreateSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    if (auth.ctx.mode === "demo") {
      const created = parsed.data.meals.map((m, idx) => ({
        ...m,
        id: `demo-meal-${Date.now()}-${idx}`,
      }));
      return NextResponse.json({ meals: created });
    }

    const { supabase, user } = auth.ctx;
    const rows = parsed.data.meals.map((m) => ({
      ...m,
      kcal: Math.round(m.kcal),
      user_id: user.id,
    }));

    const { data, error } = await supabase
      .from("meal_entries")
      .insert(rows)
      .select("*");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ meals: data });
  }

  const parsed = mealCreateSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Datos inválidos." },
      { status: 400 }
    );
  }

  if (auth.ctx.mode === "demo") {
    return NextResponse.json({
      meal: { ...parsed.data, kcal: Math.round(parsed.data.kcal), id: `demo-meal-${Date.now()}` },
    });
  }

  const { data, error } = await auth.ctx.supabase
    .from("meal_entries")
    .insert({
      ...parsed.data,
      kcal: Math.round(parsed.data.kcal),
      user_id: auth.ctx.user.id,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ meal: data });
}

export async function PATCH(request: Request) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const json = await request.json();
  const parsed = patchSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Datos inválidos." },
      { status: 400 }
    );
  }

  const { id, ...updates } = parsed.data;
  if (auth.ctx.mode === "demo") {
    return NextResponse.json({ meal: { id, ...updates } });
  }

  const { data, error } = await auth.ctx.supabase
    .from("meal_entries")
    .update(updates)
    .eq("id", id)
    .eq("user_id", auth.ctx.user.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ meal: data });
}

export async function DELETE(request: Request) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Falta el id de la comida." }, { status: 400 });
  }

  if (auth.ctx.mode === "demo") {
    return NextResponse.json({ deleted: id });
  }

  const { error } = await auth.ctx.supabase
    .from("meal_entries")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.ctx.user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ deleted: id });
}
