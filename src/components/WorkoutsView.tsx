"use client";

import { useState } from "react";
import {
  Activity,
  Flame,
  Footprints,
  Heart,
  Plus,
  RefreshCw,
  Settings2,
  Trash2,
  Watch,
} from "lucide-react";
import type { DailyEnergy, WorkoutEntry } from "@/types/domain";
import { formatDayMonth, todayIso } from "@/lib/date";

interface WorkoutsViewProps {
  selectedDate: string;
  dailyEnergy: DailyEnergy[];
  workouts: WorkoutEntry[];
  canSyncGarmin: boolean;
  syncingGarmin: boolean;
  garminWarnings: string[];
  onSyncGarmin: (days?: number) => void;
  onOpenSettings: () => void;
  onSaveManualBurn: (date: string, totalKcal: number) => Promise<void>;
  onAddManualWorkout: (payload: {
    date: string;
    title: string;
    activity_type: string;
    duration_min: number;
    calories_kcal: number;
  }) => Promise<void>;
  onDeleteWorkout: (id: string) => Promise<void>;
}

const ACTIVITY_TYPES = [
  { value: "strength_training", label: "Pesas / Fuerza" },
  { value: "running", label: "Correr" },
  { value: "soccer", label: "Fútbol" },
  { value: "cycling", label: "Ciclismo" },
  { value: "walking", label: "Caminata" },
  { value: "hiit", label: "HIIT / Funcional" },
];

export function WorkoutsView({
  selectedDate,
  dailyEnergy,
  workouts,
  canSyncGarmin,
  syncingGarmin,
  garminWarnings,
  onSyncGarmin,
  onOpenSettings,
  onSaveManualBurn,
  onAddManualWorkout,
  onDeleteWorkout,
}: WorkoutsViewProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [title, setTitle] = useState("");
  const [actType, setActType] = useState("strength_training");
  const [duration, setDuration] = useState("45");
  const [kcal, setKcal] = useState("350");
  const [date, setDate] = useState(selectedDate || todayIso());
  const [saving, setSaving] = useState(false);

  const [burnDate, setBurnDate] = useState(selectedDate || todayIso());
  const [burnKcal, setBurnKcal] = useState("");
  const [savingBurn, setSavingBurn] = useState(false);

  const sortedEnergy = [...dailyEnergy].sort((a, b) => b.date.localeCompare(a.date));
  const latestEnergy = sortedEnergy[0] ?? null;

  async function submitWorkout(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onAddManualWorkout({
        date,
        title: title.trim(),
        activity_type: actType,
        duration_min: Math.max(1, Number(duration) || 30),
        calories_kcal: Math.max(0, Number(kcal) || 0),
      });
      setTitle("");
      setShowAddForm(false);
    } finally {
      setSaving(false);
    }
  }

  async function submitBurn(e: React.FormEvent) {
    e.preventDefault();
    const val = Number(burnKcal);
    if (!Number.isFinite(val) || val < 500) return;
    setSavingBurn(true);
    try {
      await onSaveManualBurn(burnDate, Math.round(val));
      setBurnKcal("");
    } finally {
      setSavingBurn(false);
    }
  }

  return (
    <div className="px-5 pt-4 pb-28 space-y-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-[22px] font-bold tracking-tight text-[#121826]">
            Garmin y entrenos
          </h2>
          <p className="text-[14px] text-[#5C667A] mt-0.5">
            Calorías quemadas totales y sesiones registradas.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-[#E2E6EE] text-[13px] font-semibold text-[#121826]"
        >
          <Plus className="w-3.5 h-3.5" />
          Entreno
        </button>
      </div>

      {/* Garmin Connect card */}
      <section className="bg-[#121826] text-white rounded-2xl p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center">
              <Watch className="w-4.5 h-4.5 text-[#60A5FA]" />
            </span>
            <div>
              <p className="text-[15px] font-bold">Garmin Connect</p>
              <p className="text-[12px] text-white/70">
                {canSyncGarmin
                  ? "Personal API lista para sincronizar"
                  : "Conecta tu Personal API Key"}
              </p>
            </div>
          </div>

          {canSyncGarmin ? (
            <button
              type="button"
              disabled={syncingGarmin}
              onClick={() => onSyncGarmin(14)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] text-white text-[13px] font-semibold hover:bg-[#1D4ED8] disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingGarmin ? "animate-spin" : ""}`} />
              {syncingGarmin ? "Sincronizando..." : "Sincronizar"}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 text-white text-[13px] font-semibold hover:bg-white/20"
            >
              <Settings2 className="w-3.5 h-3.5" />
              Configurar
            </button>
          )}
        </div>

        {latestEnergy && (
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 tabular">
            <div>
              <p className="text-[11px] text-white/65">Último gasto ({formatDayMonth(latestEnergy.date)})</p>
              <p className="text-[16px] font-bold">{latestEnergy.total_kcal.toLocaleString("es-PE")} kcal</p>
            </div>
            <div>
              <p className="text-[11px] text-white/65">Activas</p>
              <p className="text-[16px] font-bold">
                {latestEnergy.active_kcal !== null ? `${latestEnergy.active_kcal} kcal` : "—"}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-white/65">Pasos</p>
              <p className="text-[16px] font-bold inline-flex items-center gap-1">
                <Footprints className="w-3.5 h-3.5 text-[#0D9488]" />
                {latestEnergy.steps !== null ? latestEnergy.steps.toLocaleString("es-PE") : "—"}
              </p>
            </div>
          </div>
        )}

        {garminWarnings.length > 0 && (
          <div className="rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-[12px] text-amber-200 space-y-1">
            {garminWarnings.map((w, idx) => (
              <p key={idx}>{w}</p>
            ))}
          </div>
        )}
      </section>

      {/* Manual workout form */}
      {showAddForm && (
        <form
          onSubmit={submitWorkout}
          className="bg-white border border-[#2563EB]/30 rounded-2xl p-4 space-y-3"
        >
          <h3 className="text-[15px] font-bold text-[#121826]">Agregar entrenamiento manual</h3>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="col-span-2 text-[12px] font-semibold text-[#5C667A]">
              Título
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Pesas tren inferior"
                className="mt-1 w-full px-3 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] text-[#121826]"
              />
            </label>
            <label className="text-[12px] font-semibold text-[#5C667A]">
              Tipo
              <select
                value={actType}
                onChange={(e) => setActType(e.target.value)}
                className="mt-1 w-full px-2.5 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[13px] text-[#121826]"
              >
                {ACTIVITY_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[12px] font-semibold text-[#5C667A]">
              Fecha
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full px-2.5 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[13px] tabular text-[#121826]"
              />
            </label>
            <label className="text-[12px] font-semibold text-[#5C667A]">
              Duración (min)
              <input
                type="number"
                min={1}
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] tabular text-[#121826]"
              />
            </label>
            <label className="text-[12px] font-semibold text-[#5C667A]">
              Calorías quemadas
              <input
                type="number"
                min={0}
                value={kcal}
                onChange={(e) => setKcal(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] tabular text-[#121826]"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-xl bg-[#2563EB] text-white text-[14px] font-semibold disabled:opacity-50"
          >
            {saving ? "Guardando..." : "Guardar entrenamiento"}
          </button>
        </form>
      )}

      {/* Manual daily total burn fallback */}
      <form
        onSubmit={submitBurn}
        className="bg-white border border-[#E2E6EE] rounded-2xl p-4 space-y-2.5"
      >
        <p className="text-[14px] font-bold text-[#121826]">
          Registrar gasto total diario manualmente
        </p>
        <p className="text-[12px] text-[#5C667A]">
          Útil si un día no usaste el reloj o aún no conectas Garmin Connect.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="date"
            value={burnDate}
            onChange={(e) => setBurnDate(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[13px] tabular"
          />
          <input
            type="number"
            inputMode="numeric"
            min={500}
            max={9000}
            required
            value={burnKcal}
            onChange={(e) => setBurnKcal(e.target.value)}
            placeholder="Ej. 2350 kcal"
            className="w-full px-3 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] tabular"
          />
        </div>
        <button
          type="submit"
          disabled={savingBurn}
          className="w-full py-2.5 rounded-xl bg-[#121826] text-white text-[13px] font-semibold disabled:opacity-50"
        >
          Guardar gasto diario
        </button>
      </form>

      {/* Workouts list */}
      <section className="space-y-2.5">
        <h3 className="text-[15px] font-bold text-[#121826]">Sesiones recientes</h3>
        {workouts.length === 0 ? (
          <div className="bg-white border border-dashed border-[#CBD2DF] rounded-2xl p-6 text-center text-[14px] text-[#5C667A]">
            Sin entrenamientos todavía. Sincroniza Garmin o agrega una sesión manual.
          </div>
        ) : (
          <div className="bg-white border border-[#E2E6EE] rounded-2xl divide-y divide-[#E2E6EE]">
            {workouts.map((w) => (
              <div key={w.id} className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-[#EFF4FF] text-[#2563EB] flex items-center justify-center shrink-0">
                    <Activity className="w-4.5 h-4.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-[15px] font-bold text-[#121826] truncate">{w.title}</p>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F6F7F9] text-[#5C667A] shrink-0">
                        {w.source === "garmin" ? "Garmin" : "Manual"}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[12.5px] text-[#5C667A] mt-1 tabular flex-wrap">
                      <span>{formatDayMonth(w.date)}</span>
                      <span>{w.duration_min} min</span>
                      <span className="inline-flex items-center gap-0.5 text-[#121826] font-semibold">
                        <Flame className="w-3.5 h-3.5 text-[#2563EB]" />
                        {w.calories_kcal} kcal
                      </span>
                      {w.avg_hr && (
                        <span className="inline-flex items-center gap-0.5">
                          <Heart className="w-3 h-3 text-[#DC2626]" />
                          {w.avg_hr} bpm
                        </span>
                      )}
                      {w.distance_km && <span>{w.distance_km} km</span>}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteWorkout(w.id)}
                  aria-label={`Eliminar ${w.title}`}
                  className="p-1.5 text-[#8B95A9] hover:text-[#DC2626] shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
