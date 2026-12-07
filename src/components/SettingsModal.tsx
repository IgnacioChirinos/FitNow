"use client";

import { useState } from "react";
import { KeyRound, LogOut, Save, Watch, X } from "lucide-react";
import type { UserProfile } from "@/types/domain";

interface SettingsModalProps {
  open: boolean;
  mode: "supabase" | "demo";
  userEmail: string | null;
  profile: UserProfile;
  garminConfiguredByEnv: boolean;
  onClose: () => void;
  onSaveProfile: (
    updates: Partial<UserProfile> & { garmin_personal_api_key?: string | null }
  ) => Promise<void>;
  onSignOut: () => void;
}

export function SettingsModal({
  open,
  mode,
  userEmail,
  profile,
  garminConfiguredByEnv,
  onClose,
  onSaveProfile,
  onSignOut,
}: SettingsModalProps) {
  const [name, setName] = useState(profile.display_name);
  const [kcal, setKcal] = useState(String(profile.daily_kcal_target));
  const [prot, setProt] = useState(String(profile.daily_protein_g));
  const [carbs, setCarbs] = useState(String(profile.daily_carbs_g));
  const [fat, setFat] = useState(String(profile.daily_fat_g));
  const [deficit, setDeficit] = useState(String(profile.daily_deficit_target));
  const [notes, setNotes] = useState(profile.dietary_notes);
  const [garminKey, setGarminKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onSaveProfile({
        display_name: name.trim() || "Mi perfil",
        daily_kcal_target: Number(kcal) || 1850,
        daily_protein_g: Number(prot) || 150,
        daily_carbs_g: Number(carbs) || 175,
        daily_fat_g: Number(fat) || 60,
        daily_deficit_target: Number(deficit) || 500,
        dietary_notes: notes.trim(),
        ...(garminKey.trim() ? { garmin_personal_api_key: garminKey.trim() } : {}),
      });
      setGarminKey("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron guardar los ajustes.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ajustes y conexiones"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#121826]/45 backdrop-blur-[2px]"
    >
      <div className="animate-sheet-up w-full max-w-[460px] max-h-[92dvh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl border border-[#E2E6EE] p-5 safe-bottom">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-[18px] font-bold text-[#121826]">Ajustes y conexiones</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ajustes"
            className="p-2 rounded-full bg-[#F6F7F9] text-[#5C667A]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <label className="block text-[12px] font-semibold text-[#5C667A]">
            Nombre
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] text-[#121826]"
            />
          </label>

          <div>
            <p className="text-[13px] font-bold text-[#121826] mb-2">Metas diarias</p>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="text-[12px] font-semibold text-[#5C667A]">
                Calorías objetivo
                <input
                  type="number"
                  value={kcal}
                  onChange={(e) => setKcal(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] tabular text-[#121826]"
                />
              </label>
              <label className="text-[12px] font-semibold text-[#5C667A]">
                Déficit deseado (kcal)
                <input
                  type="number"
                  value={deficit}
                  onChange={(e) => setDeficit(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] tabular text-[#121826]"
                />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-2.5">
              <label className="text-[12px] font-semibold text-[#5C667A]">
                Prot (g)
                <input
                  type="number"
                  value={prot}
                  onChange={(e) => setProt(e.target.value)}
                  className="mt-1 w-full px-2.5 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] tabular text-[#121826]"
                />
              </label>
              <label className="text-[12px] font-semibold text-[#5C667A]">
                Carbs (g)
                <input
                  type="number"
                  value={carbs}
                  onChange={(e) => setCarbs(e.target.value)}
                  className="mt-1 w-full px-2.5 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] tabular text-[#121826]"
                />
              </label>
              <label className="text-[12px] font-semibold text-[#5C667A]">
                Grasas (g)
                <input
                  type="number"
                  value={fat}
                  onChange={(e) => setFat(e.target.value)}
                  className="mt-1 w-full px-2.5 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] tabular text-[#121826]"
                />
              </label>
            </div>
          </div>

          <label className="block text-[12px] font-semibold text-[#5C667A]">
            Preferencias para la IA (país, gustos, restricciones)
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Comida en Perú, alta proteína, sin mariscos, comidas rápidas de preparar."
              className="mt-1 w-full px-3 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[13px] text-[#121826] resize-none"
            />
          </label>

          {/* Garmin Connect Personal API section */}
          <div className="rounded-2xl bg-[#F6F7F9] border border-[#E2E6EE] p-3.5 space-y-2.5">
            <div className="flex items-center gap-2">
              <Watch className="w-4 h-4 text-[#2563EB]" />
              <p className="text-[13px] font-bold text-[#121826]">
                Garmin Connect Personal API
              </p>
            </div>

            {garminConfiguredByEnv ? (
              <p className="text-[12px] text-[#0D9488] font-semibold">
                Conectado mediante variable de entorno GARMIN_PERSONAL_API_KEY en el servidor.
              </p>
            ) : profile.has_garmin_key ? (
              <p className="text-[12px] text-[#0D9488] font-semibold">
                Tienes una Personal API Key guardada y cifrada en tu cuenta.
              </p>
            ) : (
              <p className="text-[12px] text-[#5C667A]">
                Genera tu llave gratuita en{" "}
                <strong>Garmin Connect Web → Configuración de cuenta → Personal API Key</strong>.
              </p>
            )}

            <div className="relative">
              <KeyRound className="w-4 h-4 text-[#5C667A] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={garminKey}
                onChange={(e) => setGarminKey(e.target.value)}
                placeholder={
                  profile.has_garmin_key
                    ? "Pega una nueva llave para reemplazarla"
                    : "Pega tu Personal API Key (opcional si usas env)"
                }
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-[#E2E6EE] text-[13px] text-[#121826]"
              />
            </div>
          </div>

          {error && (
            <p className="text-[13px] text-[#DC2626] bg-[#FEF2F2] border border-[#DC2626]/20 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl bg-[#2563EB] text-white font-semibold text-[15px] disabled:opacity-50 flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4" />
            {saving ? "Guardando..." : "Guardar cambios"}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-[#E2E6EE] flex items-center justify-between text-[13px]">
          <span className="text-[#5C667A] truncate">
            {mode === "demo" ? "Modo vista previa local" : userEmail}
          </span>
          {mode === "supabase" && (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 text-[#DC2626] font-semibold hover:underline"
            >
              <LogOut className="w-4 h-4" />
              Cerrar sesión
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
