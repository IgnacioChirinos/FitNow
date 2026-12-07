import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/api-auth";
import { encryptSecret } from "@/lib/crypto";

const profileSchema = z.object({
  display_name: z.string().min(1).max(80).optional(),
  daily_kcal_target: z.number().min(800).max(6000).optional(),
  daily_protein_g: z.number().min(30).max(400).optional(),
  daily_carbs_g: z.number().min(0).max(800).optional(),
  daily_fat_g: z.number().min(15).max(250).optional(),
  daily_deficit_target: z.number().min(-1500).max(2000).optional(),
  dietary_notes: z.string().max(800).optional(),
  garmin_personal_api_key: z.string().max(400).nullable().optional(),
});

export async function PATCH(request: Request) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const json = await request.json();
  const parsed = profileSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Datos inválidos." },
      { status: 400 }
    );
  }

  const { garmin_personal_api_key, ...fields } = parsed.data;

  if (auth.ctx.mode === "demo") {
    return NextResponse.json({
      profile: {
        ...fields,
        has_garmin_key:
          garmin_personal_api_key !== undefined
            ? Boolean(garmin_personal_api_key)
            : Boolean(process.env.GARMIN_PERSONAL_API_KEY?.trim()),
      },
    });
  }

  const updatePayload: Record<string, unknown> = {
    user_id: auth.ctx.user.id,
    ...fields,
    updated_at: new Date().toISOString(),
  };

  if (garmin_personal_api_key !== undefined) {
    if (garmin_personal_api_key === null || garmin_personal_api_key.trim() === "") {
      updatePayload.garmin_api_key_enc = null;
    } else {
      try {
        updatePayload.garmin_api_key_enc = encryptSecret(garmin_personal_api_key.trim());
      } catch (err) {
        return NextResponse.json(
          {
            error:
              err instanceof Error
                ? err.message
                : "Configura APP_ENCRYPTION_SECRET en Vercel para guardar llaves desde la app.",
          },
          { status: 400 }
        );
      }
    }
  }

  const { data, error } = await auth.ctx.supabase
    .from("user_profiles")
    .upsert(updatePayload, { onConflict: "user_id" })
    .select(
      "display_name, daily_kcal_target, daily_protein_g, daily_carbs_g, daily_fat_g, daily_deficit_target, dietary_notes, garmin_api_key_enc"
    )
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    profile: {
      display_name: data.display_name,
      daily_kcal_target: data.daily_kcal_target,
      daily_protein_g: data.daily_protein_g,
      daily_carbs_g: data.daily_carbs_g,
      daily_fat_g: data.daily_fat_g,
      daily_deficit_target: data.daily_deficit_target,
      dietary_notes: data.dietary_notes || "",
      has_garmin_key: Boolean(data.garmin_api_key_enc),
    },
  });
}
