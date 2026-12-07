import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/api-auth";
import { generateMealsWithGemini } from "@/lib/ai/gemini";

const bodySchema = z.object({
  mode: z.enum(["single", "full_day"]),
  targetKcal: z.number().min(150).max(5000),
  targetProteinG: z.number().min(5).max(350),
  targetCarbsG: z.number().min(0).max(600),
  targetFatG: z.number().min(0).max(250),
  slot: z
    .enum(["desayuno", "almuerzo", "cena", "snack", "post_entreno", "extra"])
    .optional(),
  prompt: z.string().max(600).optional(),
  dietaryNotes: z.string().max(500).optional(),
  isTrainingDay: z.boolean().optional(),
});

export async function POST(request: Request) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  try {
    const json = await request.json();
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Parámetros inválidos." },
        { status: 400 }
      );
    }

    const options = await generateMealsWithGemini(parsed.data);
    return NextResponse.json({ options });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "No se pudieron generar comidas con Gemini.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
