"use client";

import { useState } from "react";
import { Check, Clock, Dumbbell, Loader2, Plus, Sparkles } from "lucide-react";
import type {
  AIGeneratedMealOption,
  MealEntry,
  MealSlot,
  UserProfile,
} from "@/types/domain";
import { MEAL_SLOTS } from "@/types/domain";
import { computeDailyMacros } from "@/lib/metrics";

interface MealsCoachViewProps {
  selectedDate: string;
  profile: UserProfile;
  meals: MealEntry[];
  hasWorkoutToday: boolean;
  geminiConfigured: boolean;
  onAddMeals: (newMeals: Array<Omit<MealEntry, "id">>) => Promise<void>;
}

export function MealsCoachView({
  selectedDate,
  profile,
  meals,
  hasWorkoutToday,
  geminiConfigured,
  onAddMeals,
}: MealsCoachViewProps) {
  const macros = computeDailyMacros(meals, selectedDate);
  const remKcal = Math.max(300, profile.daily_kcal_target - macros.kcal);
  const remProt = Math.max(25, Math.round(profile.daily_protein_g - macros.protein_g));
  const remCarb = Math.max(20, Math.round(profile.daily_carbs_g - macros.carbs_g));
  const remFat = Math.max(10, Math.round(profile.daily_fat_g - macros.fat_g));

  const [mode, setMode] = useState<"single" | "full_day">("single");
  const [slot, setSlot] = useState<MealSlot>("cena");
  const [targetKcal, setTargetKcal] = useState<number>(Math.min(remKcal, 550));
  const [targetProt, setTargetProt] = useState<number>(Math.min(remProt, 45));
  const [isTrainingDay, setIsTrainingDay] = useState<boolean>(hasWorkoutToday);
  const [prompt, setPrompt] = useState("");

  const [loading, setLoading] = useState(false);
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [addedKeys, setAddedKeys] = useState<Record<string, boolean>>({});
  const [options, setOptions] = useState<AIGeneratedMealOption[]>([]);
  const [error, setError] = useState<string | null>(null);

  function switchMode(next: "single" | "full_day") {
    setMode(next);
    setOptions([]);
    setAddedKeys({});
    if (next === "full_day") {
      setTargetKcal(profile.daily_kcal_target);
      setTargetProt(profile.daily_protein_g);
    } else {
      setTargetKcal(Math.min(remKcal, 550));
      setTargetProt(Math.min(remProt, 45));
    }
  }

  async function generate() {
    setError(null);
    setLoading(true);
    setAddedKeys({});
    try {
      const res = await fetch("/api/ai/plan-meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          slot: mode === "single" ? slot : undefined,
          targetKcal,
          targetProteinG: targetProt,
          targetCarbsG: mode === "full_day" ? profile.daily_carbs_g : remCarb,
          targetFatG: mode === "full_day" ? profile.daily_fat_g : remFat,
          prompt: prompt.trim() || undefined,
          dietaryNotes: profile.dietary_notes,
          isTrainingDay,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "No se pudo generar el plan.");
      setOptions(json.options || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error generando comidas.");
    } finally {
      setLoading(false);
    }
  }

  async function saveOption(opt: AIGeneratedMealOption, idx: number, status: "planned" | "consumed") {
    const key = `${idx}-${status}`;
    setAddingKey(key);
    try {
      await onAddMeals([
        {
          date: selectedDate,
          slot: opt.slot,
          name: opt.name,
          items: opt.items,
          kcal: opt.kcal,
          protein_g: opt.protein_g,
          carbs_g: opt.carbs_g,
          fat_g: opt.fat_g,
          source: "ai_plan",
          status,
          notes: opt.why,
        },
      ]);
      setAddedKeys((prev) => ({ ...prev, [idx]: true }));
    } finally {
      setAddingKey(null);
    }
  }

  async function saveEntireDayPlan() {
    if (options.length === 0) return;
    setAddingKey("all");
    try {
      await onAddMeals(
        options.map((opt) => ({
          date: selectedDate,
          slot: opt.slot,
          name: opt.name,
          items: opt.items,
          kcal: opt.kcal,
          protein_g: opt.protein_g,
          carbs_g: opt.carbs_g,
          fat_g: opt.fat_g,
          source: "ai_plan",
          status: "planned",
          notes: opt.why,
        }))
      );
      const allMarked: Record<string, boolean> = {};
      options.forEach((_, idx) => {
        allMarked[idx] = true;
      });
      setAddedKeys(allMarked);
    } finally {
      setAddingKey(null);
    }
  }

  return (
    <div className="px-5 pt-4 pb-28 space-y-5">
      <div>
        <h2 className="text-[22px] font-bold tracking-tight text-[#121826]">
          Armar comidas con IA
        </h2>
        <p className="text-[14px] text-[#5C667A] mt-0.5 tabular">
          Te quedan hoy <strong className="text-[#121826]">{Math.max(0, profile.daily_kcal_target - macros.kcal)} kcal</strong> y{" "}
          <strong className="text-[#121826]">{Math.max(0, Math.round(profile.daily_protein_g - macros.protein_g))} g</strong> de proteína.
        </p>
      </div>

      {!geminiConfigured && (
        <div className="rounded-2xl bg-[#FFFBEB] border border-[#D97706]/25 p-3.5 text-[13px] text-[#92400E]">
          Agrega <code className="font-semibold">GEMINI_API_KEY</code> en <code className="font-semibold">.env.local</code> o en Vercel para generar comidas personalizadas.
        </div>
      )}

      {/* Generator controls */}
      <section className="bg-white border border-[#E2E6EE] rounded-2xl p-4 space-y-4">
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#EDF0F5] rounded-xl text-[13px] font-semibold">
          <button
            type="button"
            onClick={() => switchMode("single")}
            className={`py-2 rounded-lg transition-colors ${
              mode === "single" ? "bg-white text-[#121826] shadow-xs" : "text-[#5C667A]"
            }`}
          >
            Una comida (3 ideas)
          </button>
          <button
            type="button"
            onClick={() => switchMode("full_day")}
            className={`py-2 rounded-lg transition-colors ${
              mode === "full_day" ? "bg-white text-[#121826] shadow-xs" : "text-[#5C667A]"
            }`}
          >
            Menú completo del día
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {mode === "single" && (
            <label className="text-[12px] font-semibold text-[#5C667A]">
              Momento
              <select
                value={slot}
                onChange={(e) => setSlot(e.target.value as MealSlot)}
                className="mt-1 w-full px-2.5 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[13px] font-semibold text-[#121826]"
              >
                {MEAL_SLOTS.filter((s) => s.value !== "extra").map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="text-[12px] font-semibold text-[#5C667A]">
            Objetivo kcal
            <input
              type="number"
              inputMode="numeric"
              min={150}
              max={4500}
              value={targetKcal}
              onChange={(e) => setTargetKcal(Number(e.target.value) || 0)}
              className="mt-1 w-full px-2.5 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] font-bold tabular text-[#121826]"
            />
          </label>
          <label className="text-[12px] font-semibold text-[#5C667A]">
            Proteína (g)
            <input
              type="number"
              inputMode="numeric"
              min={10}
              max={300}
              value={targetProt}
              onChange={(e) => setTargetProt(Number(e.target.value) || 0)}
              className="mt-1 w-full px-2.5 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] font-bold tabular text-[#121826]"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={() => setIsTrainingDay((v) => !v)}
          className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-[13px] font-semibold transition-colors ${
            isTrainingDay
              ? "bg-[#EFF4FF] border-[#2563EB]/30 text-[#2563EB]"
              : "bg-[#F6F7F9] border-[#E2E6EE] text-[#5C667A]"
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <Dumbbell className="w-4 h-4" />
            Día de entrenamiento
          </span>
          <span>{isTrainingDay ? "Activado" : "Descanso"}</span>
        </button>

        <div>
          <label className="block text-[12px] font-semibold text-[#5C667A] mb-1">
            ¿Qué tienes en casa o qué te provoca? (opcional)
          </label>
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ej. Tengo pechuga de pollo, huevos y palta; máximo 15 min"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] focus:outline-none focus:border-[#2563EB] focus:bg-white"
          />
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={generate}
          className="w-full py-3 rounded-xl bg-[#2563EB] text-white font-semibold text-[15px] hover:bg-[#1D4ED8] disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Diseñando opciones con Gemini...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              {mode === "full_day" ? "Generar menú del día" : "Sugerir 3 comidas"}
            </>
          )}
        </button>

        {error && (
          <p className="text-[13px] text-[#DC2626] bg-[#FEF2F2] border border-[#DC2626]/20 rounded-xl px-3.5 py-2.5">
            {error}
          </p>
        )}
      </section>

      {/* Results */}
      {options.length > 0 && (
        <section className="space-y-3">
          {mode === "full_day" && (
            <div className="flex items-center justify-between bg-[#121826] text-white rounded-2xl p-4">
              <div>
                <p className="text-[13px] text-white/75">Total del menú generado</p>
                <p className="text-[16px] font-bold tabular">
                  {options.reduce((a, o) => a + o.kcal, 0)} kcal ·{" "}
                  {Math.round(options.reduce((a, o) => a + o.protein_g, 0))} g proteína
                </p>
              </div>
              <button
                type="button"
                disabled={addingKey === "all"}
                onClick={saveEntireDayPlan}
                className="px-3.5 py-2 rounded-xl bg-[#2563EB] text-white text-[13px] font-semibold disabled:opacity-50"
              >
                {addingKey === "all" ? "Guardando..." : "Usar menú hoy"}
              </button>
            </div>
          )}

          {options.map((opt, idx) => {
            const slotLabel = MEAL_SLOTS.find((s) => s.value === opt.slot)?.label ?? opt.slot;
            const added = Boolean(addedKeys[idx]);

            return (
              <article
                key={idx}
                className="bg-white border border-[#E2E6EE] rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-[12px] text-[#5C667A] font-semibold">
                      <span>{slotLabel}</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {opt.prep_minutes} min
                      </span>
                    </div>
                    <h3 className="text-[16px] font-bold text-[#121826] mt-0.5">{opt.name}</h3>
                  </div>
                  <div className="text-right tabular shrink-0">
                    <p className="text-[15px] font-extrabold text-[#121826]">{opt.kcal} kcal</p>
                    <p className="text-[12px] font-semibold text-[#2563EB]">
                      {Math.round(opt.protein_g)} g prot
                    </p>
                  </div>
                </div>

                <p className="text-[13px] text-[#5C667A]">{opt.why}</p>

                <ul className="space-y-1 text-[13px] border-t border-[#EDF0F5] pt-2.5">
                  {opt.items.map((it, j) => (
                    <li key={j} className="flex justify-between gap-2">
                      <span className="text-[#121826]">
                        {it.name}{" "}
                        {it.portion ? <span className="text-[#5C667A]">({it.portion})</span> : null}
                      </span>
                      <span className="text-[#5C667A] tabular shrink-0">{it.kcal} kcal</span>
                    </li>
                  ))}
                </ul>

                {opt.steps.length > 0 && (
                  <ol className="list-decimal list-inside space-y-1 text-[12.5px] text-[#5C667A] bg-[#F6F7F9] rounded-xl p-3">
                    {opt.steps.map((st, k) => (
                      <li key={k}>{st}</li>
                    ))}
                  </ol>
                )}

                <div className="flex gap-2 pt-1">
                  {added ? (
                    <span className="w-full py-2.5 rounded-xl bg-[#ECFDF8] text-[#0D9488] text-[13px] font-semibold flex items-center justify-center gap-1.5">
                      <Check className="w-4 h-4" />
                      Agregada a tu día
                    </span>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={addingKey !== null}
                        onClick={() => saveOption(opt, idx, "planned")}
                        className="flex-1 py-2.5 rounded-xl bg-[#EDF0F5] text-[#121826] text-[13px] font-semibold flex items-center justify-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Al plan de hoy
                      </button>
                      <button
                        type="button"
                        disabled={addingKey !== null}
                        onClick={() => saveOption(opt, idx, "consumed")}
                        className="flex-1 py-2.5 rounded-xl bg-[#121826] text-white text-[13px] font-semibold"
                      >
                        Ya la comí
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
