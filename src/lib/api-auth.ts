import { NextResponse } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createServerSupabase } from "./supabase/server";
import { isEmailAllowed, isSupabaseConfigured } from "./supabase/config";

export type ApiAuthContext =
  | {
      mode: "supabase";
      supabase: SupabaseClient;
      user: User;
    }
  | {
      mode: "demo";
      supabase: null;
      user: null;
    };

export async function requireApiAuth(): Promise<
  { ok: true; ctx: ApiAuthContext } | { ok: false; response: NextResponse }
> {
  if (!isSupabaseConfigured()) {
    return {
      ok: true,
      ctx: { mode: "demo", supabase: null, user: null },
    };
  }

  const supabase = await createServerSupabase();
  if (!supabase) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Supabase no disponible." }, { status: 500 }),
    };
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Inicia sesión para continuar." }, { status: 401 }),
    };
  }

  if (!isEmailAllowed(user.email)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Este correo no está autorizado en esta instancia privada." },
        { status: 403 }
      ),
    };
  }

  return {
    ok: true,
    ctx: { mode: "supabase", supabase, user },
  };
}
