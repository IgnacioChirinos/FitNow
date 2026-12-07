"use client";

import { useRef, useState } from "react";
import {
  BarChart3,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Flame,
  RefreshCw,
  Sparkles,
  Trash2,
  Watch,
} from "lucide-react";
import type { DailyEnergy, MealEntry, MealSlot, UserProfile, WorkoutEntry } from "@/types/domain";
import { MEAL_SLOTS } from "@/types/domain";
import {
  addDays,
  formatMonthYear,
  formatShortDate,
  getDayLabel,
  startOfWeekIso,
  todayIso,
} from "@/lib/date";
import { computeDailyMacros } from "@/lib/metrics";

interface TodayViewProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  profile: UserProfile;
  meals: MealEntry[];
  energy: DailyEnergy | null;
  workouts: WorkoutEntry[];
  syncingGarmin: boolean;
  canSyncGarmin: boolean;
  onSyncGarmin: () => void;
  onToggleMealStatus: (meal: MealEntry) => void;
  onDeleteMeal: (id: string) => void;
  onOpenLogger: (tab: "photo" | "text" | "manual") => void;
  onGoToCoach: () => void;
  onGoToAnalytics: () => void;
  onSaveManualBurn: (date: string, totalKcal: number) => Promise<void>;
}

const SLOT_ORDER: Record<MealSlot, number> = {
  desayuno: 1,
  almuerzo: 2,
  snack: 3,
  post_entreno: 4,
  cena: 5,
  extra: 6,
};

const SOURCE_LABEL: Record<MealEntry["source"], string> = {
  photo: "Foto IA",
  text: "Texto IA",
  ai_plan: "Plan IA",
  manual: "Manual",
  quick: "Rápido",
};

export function TodayView({
  selectedDate,
  onSelectDate,
  profile,
  meals,
  energy,
  workouts,
  syncingGarmin,
  canSyncGarmin,
  onSyncGarmin,
  onToggleMealStatus,
  onDeleteMeal,
  onOpenLogger,
  onGoToCoach,
  onGoToAnalytics,
  onSaveManualBurn,
}: TodayViewProps) {
  const today = todayIso();
  const datePickerRef = useRef<HTMLInputElement>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingBurn, setEditingBurn] = useState(false);
  const [burnInput, setBurnInput] = useState("");
  const [savingBurn, setSavingBurn] = useState(false);

  const dayMeals = meals
    .filter((m) => m.date === selectedDate)
    .sort((a, b) => SLOT_ORDER[a.slot] - SLOT_ORDER[b.slot]);

  const macros = computeDailyMacros(meals, selectedDate);
  const dayWorkouts = workouts.filter((w) => w.date === selectedDate);

  // Build Monday–Sunday strip for the week of selectedDate so user can browse any week freely
  const weekStart = startOfWeekIso(selectedDate);
  const stripDates = Array.from({ length: 7 }, (_, idx) => addDays(weekStart, idx));

  const targetKcal = profile.daily_kcal_target;
  const remainingKcal = targetKcal - macros.kcal;
  const kcalRatio = Math.min(1, macros.kcal / Math.max(1, targetKcal));
  const isOverBudget = macros.kcal > targetKcal + 80;

  const deficit = energy && macros.kcal > 0 ? energy.total_kcal - macros.kcal : null;
  const deficitGood = deficit !== null && deficit >= profile.daily_deficit_target - 80;

  // Precision SVG arc geometry (200x112 half-gauge)
  const radius = 78;
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - kcalRatio);

  async function submitManualBurn(e: React.FormEvent) {
    e.preventDefault();
    const val = Number(burnInput);
    if (!Number.isFinite(val) || val < 500) return;
    setSavingBurn(true);
    try {
      await onSaveManualBurn(selectedDate, Math.round(val));
      setEditingBurn(false);
    } finally {
      setSavingBurn(false);
    }
  }

  return (
    <div className="pb-28">
      {/* Top full-bleed white instrument band */}
      <section className="bg-white border-b border-[#E2E6EE] px-5 pt-3 pb-6">
        {/* Free date & week navigator */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onSelectDate(addDays(selectedDate, -7))}
              aria-label="Semana anterior"
              className="p-1.5 rounded-lg text-[#5C667A] hover:text-[#121826] hover:bg-[#F6F7F9]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const input = datePickerRef.current;
                if (!input) return;
                if ("showPicker" in input && typeof input.showPicker === "function") {
                  input.showPicker();
                } else {
                  input.focus();
                  input.click();
                }
              }}
              className="relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-[#F6F7F9] text-[13px] font-bold text-[#121826] capitalize"
            >
              <Calendar className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>{formatMonthYear(selectedDate)}</span>
              <input
                ref={datePickerRef}
                type="date"
                aria-label="Elegir fecha"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) onSelectDate(e.target.value);
                }}
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => onSelectDate(addDays(selectedDate, 7))}
              aria-label="Semana siguiente"
              className="p-1.5 rounded-lg text-[#5C667A] hover:text-[#121826] hover:bg-[#F6F7F9]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {selectedDate !== today && (
              <button
                type="button"
                onClick={() => onSelectDate(today)}
                className="px-2.5 py-1 rounded-full bg-[#EFF4FF] text-[#2563EB] text-[12px] font-semibold"
              >
                Ir a hoy
              </button>
            )}
            <button
              type="button"
              onClick={onGoToAnalytics}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F6F7F9] border border-[#E2E6EE] text-[#121826] text-[12px] font-semibold hover:border-[#2563EB]"
            >
              <BarChart3 className="w-3.5 h-3.5 text-[#2563EB]" />
              Promedios
            </button>
          </div>
        </div>

        {/* 7-day compact selector */}
        <div className="grid grid-cols-7 gap-1.5 mb-5">
          {stripDates.map((d) => {
            const { weekday, day } = getDayLabel(d);
            const active = d === selectedDate;
            const isToday = d === today;
            const hasMeals = meals.some((m) => m.date === d && m.status === "consumed");
            return (
              <button
                key={d}
                type="button"
                onClick={() => onSelectDate(d)}
                className={`flex flex-col items-center py-2 rounded-xl transition-colors ${
                  active
                    ? "bg-[#121826] text-white"
                    : isToday
                      ? "bg-[#EFF4FF] text-[#2563EB]"
                      : "bg-transparent text-[#5C667A] hover:bg-[#F6F7F9]"
                }`}
              >
                <span className="text-[11px] font-medium capitalize">{weekday}</span>
                <span className="text-[15px] font-bold tabular mt-0.5">{day}</span>
                <span
                  className={`w-1.5 h-1.5 rounded-full mt-1 ${
                    hasMeals
                      ? active
                        ? "bg-[#0D9488]"
                        : "bg-[#2563EB]"
                      : "bg-transparent"
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Date caption & quick camera trigger */}
        <div className="flex items-center justify-between mb-2">
          <div>
            <p className="text-[13px] font-medium text-[#5C667A]">
              {selectedDate === today ? "Hoy" : formatShortDate(selectedDate)}
            </p>
            <h2 className="text-[19px] font-bold tracking-tight text-[#121826]">
              Balance energético
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onOpenLogger("photo")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EFF4FF] text-[#2563EB] text-[13px] font-semibold hover:bg-[#DBEAFE] transition-colors"
          >
            <Camera className="w-3.5 h-3.5" />
            Foto comida
          </button>
        </div>

        {/* Precision Energy Gauge */}
        <div className="relative flex flex-col items-center pt-1 pb-2">
          <svg
            viewBox="0 0 200 112"
            className="w-[228px] h-[126px] overflow-visible"
            role="img"
            aria-label={`Consumido ${macros.kcal} de ${targetKcal} kcal`}
          >
            <path
              d="M 22 98 A 78 78 0 0 1 178 98"
              fill="none"
              stroke="#EDF0F5"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d="M 22 98 A 78 78 0 0 1 178 98"
              fill="none"
              stroke={isOverBudget ? "#DC2626" : "#2563EB"}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-[stroke-dashoffset] duration-300"
            />
          </svg>

          <div className="-mt-14 text-center">
            <p className="text-[38px] leading-none font-extrabold tracking-tight text-[#121826] tabular">
              {macros.kcal.toLocaleString("es-PE")}
            </p>
            <p className="text-[12px] font-medium text-[#5C667A] mt-1">kcal consumidas</p>
          </div>
          <p className="text-[13px] text-[#5C667A] mt-3 tabular text-center">
            Meta {targetKcal.toLocaleString("es-PE")} kcal{" "}
            <span
              className={
                remainingKcal < 0
                  ? "text-[#DC2626] font-semibold"
                  : "text-[#0D9488] font-semibold"
              }
            >
              ({remainingKcal >= 0 ? `quedan ${remainingKcal}` : `+${Math.abs(remainingKcal)} sobre meta`})
            </span>
          </p>
        </div>

        {/* Macro strips */}
        <div className="grid grid-cols-3 gap-3 mt-5 pt-4 border-t border-[#E2E6EE]">
          <MacroBar
            label="Proteína"
            value={macros.protein_g}
            target={profile.daily_protein_g}
            color="#2563EB"
          />
          <MacroBar
            label="Carbos"
            value={macros.carbs_g}
            target={profile.daily_carbs_g}
            color="#121826"
          />
          <MacroBar
            label="Grasas"
            value={macros.fat_g}
            target={profile.daily_fat_g}
            color="#0D9488"
          />
        </div>

        {/* Garmin Burn & Net Deficit strip */}
        <div className="mt-5 rounded-2xl bg-[#F6F7F9] border border-[#E2E6EE] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-white border border-[#E2E6EE] flex items-center justify-center shrink-0">
                <Watch className="w-4 h-4 text-[#121826]" />
              </span>
              <div className="min-w-0">
                <p className="text-[12px] text-[#5C667A] font-medium">
                  Gasto {energy?.source === "garmin" ? "Garmin" : "diario"}
                </p>
                <p className="text-[15px] font-bold text-[#121826] tabular">
                  {energy ? `${energy.total_kcal.toLocaleString("es-PE")} kcal` : "Sin registrar"}
                </p>
                {energy?.active_kcal ? (
                  <p className="text-[11.5px] text-[#5C667A] tabular">
                    {energy.active_kcal} kcal activas
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {deficit !== null && (
                <span
                  className={`px-2.5 py-1 rounded-full text-[12px] font-bold tabular ${
                    deficitGood
                      ? "bg-[#ECFDF8] text-[#0D9488]"
                      : deficit > 0
                        ? "bg-[#FFFBEB] text-[#D97706]"
                        : "bg-[#FEF2F2] text-[#DC2626]"
                  }`}
                >
                  {deficit >= 0 ? `−${deficit} kcal` : `+${Math.abs(deficit)} kcal`}
                </span>
              )}
              {canSyncGarmin ? (
                <button
                  type="button"
                  onClick={onSyncGarmin}
                  disabled={syncingGarmin}
                  title="Sincronizar Garmin"
                  className="p-2 rounded-xl bg-white border border-[#E2E6EE] text-[#121826] hover:bg-[#EDF0F5] disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingGarmin ? "animate-spin" : ""}`} />
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  setBurnInput(energy ? String(energy.total_kcal) : "");
                  setEditingBurn((v) => !v);
                }}
                className="px-2.5 py-1.5 rounded-xl bg-white border border-[#E2E6EE] text-[12px] font-semibold text-[#121826] hover:bg-[#EDF0F5]"
              >
                {energy ? "Editar" : "Ingresar"}
              </button>
            </div>
          </div>

          {editingBurn && (
            <form onSubmit={submitManualBurn} className="mt-3 pt-3 border-t border-[#E2E6EE] flex gap-2">
              <input
                type="number"
                inputMode="numeric"
                min={500}
                max={9000}
                required
                value={burnInput}
                onChange={(e) => setBurnInput(e.target.value)}
                placeholder="Ej. 2350 kcal totales"
                className="flex-1 px-3 py-2 rounded-xl bg-white border border-[#E2E6EE] text-[14px] tabular focus:outline-none focus:border-[#2563EB]"
              />
              <button
                type="submit"
                disabled={savingBurn}
                className="px-3.5 py-2 rounded-xl bg-[#121826] text-white text-[13px] font-semibold disabled:opacity-50"
              >
                Guardar
              </button>
            </form>
          )}

          {dayWorkouts.length > 0 && (
            <div className="mt-2.5 pt-2.5 border-t border-[#E2E6EE] flex flex-wrap gap-2">
              {dayWorkouts.map((w) => (
                <span
                  key={w.id}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[#121826] bg-white border border-[#E2E6EE] rounded-lg px-2 py-1"
                >
                  <Flame className="w-3 h-3 text-[#2563EB]" />
                  {w.title} ({w.duration_min} min, {w.calories_kcal} kcal)
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Meal timeline on Glacier Paper */}
      <section className="px-5 pt-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-[16px] font-bold text-[#121826]">Comidas del día</h3>
          <button
            type="button"
            onClick={onGoToCoach}
            className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#2563EB] hover:underline"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Armar con IA
          </button>
        </div>

        {dayMeals.length === 0 ? (
          <div className="bg-white border border-dashed border-[#CBD2DF] rounded-2xl p-6 text-center">
            <p className="text-[15px] font-semibold text-[#121826]">
              Aún no registraste comidas hoy
            </p>
            <p className="text-[13px] text-[#5C667A] mt-1">
              Toma una foto, escribe lo que comiste o pídele a la IA que arme tu menú.
            </p>
            <div className="flex items-center justify-center gap-2 mt-4">
              <button
                type="button"
                onClick={() => onOpenLogger("photo")}
                className="px-4 py-2 rounded-xl bg-[#2563EB] text-white text-[13px] font-semibold"
              >
                Registrar comida
              </button>
              <button
                type="button"
                onClick={onGoToCoach}
                className="px-4 py-2 rounded-xl bg-[#EDF0F5] text-[#121826] text-[13px] font-semibold"
              >
                Armar con IA
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-white border border-[#E2E6EE] rounded-2xl divide-y divide-[#E2E6EE]">
            {dayMeals.map((meal) => {
              const slotLabel =
                MEAL_SLOTS.find((s) => s.value === meal.slot)?.label ?? meal.slot;
              const isConsumed = meal.status === "consumed";
              const isOpen = expandedId === meal.id;

              return (
                <div key={meal.id} className="p-4">
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => onToggleMealStatus(meal)}
                      aria-label={isConsumed ? "Marcar como pendiente" : "Marcar como comida"}
                      className={`mt-0.5 w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                        isConsumed
                          ? "bg-[#0D9488] border-[#0D9488] text-white"
                          : "bg-white border-[#CBD2DF] text-transparent hover:border-[#2563EB]"
                      }`}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[12px] font-semibold text-[#5C667A]">
                          {slotLabel}
                        </span>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F6F7F9] text-[#5C667A]">
                          {SOURCE_LABEL[meal.source]}
                        </span>
                        {!isConsumed && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#EFF4FF] text-[#2563EB]">
                            Planificada
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setExpandedId(isOpen ? null : meal.id)}
                        className="w-full text-left mt-1 flex items-center justify-between gap-2"
                      >
                        <span
                          className={`text-[15px] font-semibold leading-snug ${
                            isConsumed ? "text-[#121826]" : "text-[#5C667A]"
                          }`}
                        >
                          {meal.name}
                        </span>
                        {meal.items.length > 0 &&
                          (isOpen ? (
                            <ChevronUp className="w-4 h-4 text-[#5C667A] shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-[#5C667A] shrink-0" />
                          ))}
                      </button>

                      <div className="flex items-center justify-between mt-1.5">
                        <p className="text-[13px] text-[#5C667A] tabular">
                          <strong className="text-[#121826] font-bold">{meal.kcal} kcal</strong>
                          {"  "}
                          P {Math.round(meal.protein_g)}g · C {Math.round(meal.carbs_g)}g · G{" "}
                          {Math.round(meal.fat_g)}g
                        </p>
                        <button
                          type="button"
                          onClick={() => onDeleteMeal(meal.id)}
                          aria-label={`Eliminar ${meal.name}`}
                          className="p-1.5 rounded-lg text-[#5C667A] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {isOpen && meal.items.length > 0 && (
                        <ul className="mt-3 pt-2.5 border-t border-[#EDF0F5] space-y-1.5">
                          {meal.items.map((it, idx) => (
                            <li
                              key={idx}
                              className="flex items-baseline justify-between gap-2 text-[13px]"
                            >
                              <span className="text-[#5C667A]">
                                {it.name}
                                {it.portion ? (
                                  <span className="text-[#8B95A9]"> ({it.portion})</span>
                                ) : null}
                              </span>
                              <span className="text-[#121826] font-medium tabular shrink-0">
                                {it.kcal} kcal
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {macros.plannedCount > 0 && (
          <p className="text-[12px] text-[#5C667A] mt-3 tabular px-1">
            Tienes {macros.plannedCount} comida{macros.plannedCount > 1 ? "s" : ""} planificada
            {macros.plannedCount > 1 ? "s" : ""} ({macros.plannedKcal} kcal,{" "}
            {Math.round(macros.plannedProtein_g)} g proteína). Márcala cuando la comas.
          </p>
        )}
      </section>
    </div>
  );
}

function MacroBar({
  label,
  value,
  target,
  color,
}: {
  label: string;
  value: number;
  target: number;
  color: string;
}) {
  const pct = Math.min(100, (value / Math.max(1, target)) * 100);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-1 mb-1">
        <span className="text-[12px] font-semibold text-[#5C667A]">{label}</span>
        <span className="text-[12px] font-bold text-[#121826] tabular">
          {Math.round(value)}
          <span className="font-normal text-[#8B95A9]">/{target}g</span>
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-[#EDF0F5] overflow-hidden">
        <div
          className="h-full rounded-full transition-[width] duration-300"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}
