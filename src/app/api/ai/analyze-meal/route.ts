import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/api-auth";
import { analyzeMealWithGemini } from "@/lib/ai/gemini";

const bodySchema = z
  .object({
    text: z.string().max(1000).optional(),
    imageBase64: z.string().max(6_000_000).optional(),
    mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]).optional(),
    dietaryNotes: z.string().max(500).optional(),
  })
  .refine((d) => Boolean(d.text?.trim() || d.imageBase64), {
    message: "Envía una descripción o una foto de la comida.",
  });

export async function POST(request: Request) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  try {
    const json = await request.json();
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const analysis = await analyzeMealWithGemini({
      text: parsed.data.text?.trim(),
      imageBase64: parsed.data.imageBase64,
      mimeType: parsed.data.mimeType,
      dietaryNotes: parsed.data.dietaryNotes,
    });

    return NextResponse.json({ analysis });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "No se pudo analizar la comida con Gemini.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
