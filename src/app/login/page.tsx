"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { Lock, Mail, Sparkles } from "lucide-react";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const unauthorized = searchParams.get("error") === "unauthorized_email";

  const [mode, setMode] = useState<"signin" | "signup" | "magic">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(
    unauthorized
      ? "Tu correo no está en la lista de acceso privado de esta instancia."
      : null
  );

  const supabaseReady = isSupabaseConfigured();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (!supabaseReady) {
      router.push("/");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();

      if (mode === "magic") {
        const { error: err } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (err) throw err;
        setMessage("Te enviamos un enlace de acceso a tu correo. Ábrelo desde este dispositivo.");
      } else if (mode === "signup") {
        const { error: err } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (err) throw err;
        setMessage(
          "Cuenta creada. Si tu proyecto de Supabase requiere confirmación por correo, revisa tu bandeja; si no, inicia sesión ahora."
        );
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (err) throw err;
        router.push("/");
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo autenticar.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-dvh bg-[#F6F7F9] flex flex-col justify-center px-5 py-10">
      <div className="w-full max-w-[400px] mx-auto">
        <div className="mb-8">
          <div className="inline-flex items-center gap-2.5 mb-4">
            <span className="w-10 h-10 rounded-2xl bg-[#121826] flex items-center justify-center">
              <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
                <path
                  d="M7 22C7 15 12.5 10 20 10H24"
                  stroke="#2563EB"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
                <path
                  d="M7 22C11.5 22 15.5 20 18.2 16.5"
                  stroke="#0D9488"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span className="text-xl font-extrabold tracking-tight text-[#121826]">
              FitNow
            </span>
          </div>
          <h1 className="text-[28px] font-bold tracking-tight text-[#121826] leading-tight">
            {mode === "signup"
              ? "Crea tu cuenta privada"
              : mode === "magic"
                ? "Acceso sin contraseña"
                : "Bienvenido de vuelta"}
          </h1>
          <p className="text-[15px] text-[#5C667A] mt-1.5">
            Nutrición asistida por IA, composición corporal y gasto real de Garmin en un solo lugar.
          </p>
        </div>

        <div className="bg-white border border-[#E2E6EE] rounded-2xl p-5">
          {!supabaseReady && (
            <div className="mb-4 rounded-xl bg-[#EFF4FF] border border-[#2563EB]/20 p-3.5 text-sm text-[#121826]">
              <p className="font-semibold">Modo vista previa local</p>
              <p className="text-[#5C667A] mt-0.5">
                Aún no configuraste las llaves de Supabase en <code className="text-xs">.env.local</code>. Puedes entrar directo a probar la app.
              </p>
            </div>
          )}

          <div className="grid grid-cols-3 gap-1 p-1 bg-[#EDF0F5] rounded-xl mb-5 text-[13px] font-semibold">
            {(
              [
                ["signin", "Entrar"],
                ["signup", "Registro"],
                ["magic", "Enlace"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setMode(k);
                  setError(null);
                  setMessage(null);
                }}
                className={`py-2 rounded-lg transition-colors ${
                  mode === k
                    ? "bg-white text-[#121826] shadow-xs"
                    : "text-[#5C667A] hover:text-[#121826]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[13px] font-semibold text-[#121826] mb-1.5">
                Correo electrónico
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#5C667A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required={supabaseReady}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@correo.com"
                  autoComplete="email"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[15px] text-[#121826] focus:outline-none focus:border-[#2563EB] focus:bg-white"
                />
              </div>
            </div>

            {mode !== "magic" && (
              <div>
                <label className="block text-[13px] font-semibold text-[#121826] mb-1.5">
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#5C667A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required={supabaseReady}
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[15px] text-[#121826] focus:outline-none focus:border-[#2563EB] focus:bg-white"
                  />
                </div>
              </div>
            )}

            {error && (
              <p className="text-[13px] text-[#DC2626] bg-[#FEF2F2] border border-[#DC2626]/20 rounded-xl px-3.5 py-2.5">
                {error}
              </p>
            )}

            {message && (
              <p className="text-[13px] text-[#0D9488] bg-[#ECFDF8] border border-[#0D9488]/20 rounded-xl px-3.5 py-2.5">
                {message}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-xl bg-[#2563EB] text-white font-semibold text-[15px] hover:bg-[#1D4ED8] active:scale-[0.99] transition disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {loading ? (
                "Verificando..."
              ) : !supabaseReady ? (
                <>
                  <Sparkles className="w-4 h-4" />
                  Abrir vista previa
                </>
              ) : mode === "signup" ? (
                "Crear cuenta"
              ) : mode === "magic" ? (
                "Enviar enlace mágico"
              ) : (
                "Iniciar sesión"
              )}
            </button>
          </form>
        </div>

        <p className="text-center text-[13px] text-[#5C667A] mt-5">
          En tu celular, agrega esta web a la pantalla de inicio para usarla a pantalla completa.
        </p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#F6F7F9]" />}>
      <LoginForm />
    </Suspense>
  );
}
