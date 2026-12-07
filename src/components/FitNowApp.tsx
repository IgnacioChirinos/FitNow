"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ChefHat,
  Flame,
  Plus,
  Settings,
  TrendingDown,
} from "lucide-react";
import type {
  AppBootstrapData,
  BodyMetric,
  DailyEnergy,
  Goal,
  MealEntry,
  UserProfile,
  WorkoutEntry,
} from "@/types/domain";
import { todayIso } from "@/lib/date";
import { createClient } from "@/lib/supabase/client";
import { TodayView } from "./TodayView";
import { MealsCoachView } from "./MealsCoachView";
import { ProgressView } from "./ProgressView";
import { WorkoutsView } from "./WorkoutsView";
import { LogMealSheet } from "./LogMealSheet";
import { SettingsModal } from "./SettingsModal";

type TabId = "hoy" | "comidas" | "progreso" | "entrenos";

export function FitNowApp() {
  const router = useRouter();
  const [data, setData] = useState<AppBootstrapData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("hoy");
  const [progressSection, setProgressSection] = useState<"body" | "analytics">("body");
  const [selectedDate, setSelectedDate] = useState<string>(todayIso());

  const [loggerOpen, setLoggerOpen] = useState(false);
  const [loggerTab, setLoggerTab] = useState<"photo" | "text" | "manual">("photo");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [syncingGarmin, setSyncingGarmin] = useState(false);
  const [garminWarnings, setGarminWarnings] = useState<string[]>([]);
  const [toast, setToast] = useState<{ text: string; tone?: "ok" | "err" } | null>(null);

  const showToast = useCallback((text: string, tone: "ok" | "err" = "ok") => {
    setToast({ text, tone });
    setTimeout(() => {
      setToast((cur) => (cur?.text === text ? null : cur));
    }, 3400);
  }, []);

  const loadBootstrap = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await fetch("/api/bootstrap", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "No se pudo cargar FitNow.");
      setData(json as AppBootstrapData);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Error de conexión.");
    }
  }, [router]);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  if (loadError) {
    return (
      <main className="min-h-dvh flex items-center justify-center p-6 bg-[#F6F7F9]">
        <div className="max-w-[380px] w-full bg-white border border-[#E2E6EE] rounded-2xl p-6 text-center space-y-3">
          <p className="text-[16px] font-bold text-[#121826]">No se pudo cargar tu sesión</p>
          <p className="text-[13px] text-[#5C667A]">{loadError}</p>
          <button
            type="button"
            onClick={loadBootstrap}
            className="px-4 py-2 rounded-xl bg-[#2563EB] text-white text-[14px] font-semibold"
          >
            Reintentar
          </button>
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="min-h-dvh flex items-center justify-center bg-[#F6F7F9]">
        <div className="flex flex-col items-center gap-3">
          <span className="w-10 h-10 rounded-2xl bg-[#121826] flex items-center justify-center animate-pulse">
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
          <p className="text-[13px] font-medium text-[#5C667A]">Cargando FitNow...</p>
        </div>
      </main>
    );
  }

  const canSyncGarmin = Boolean(data.garminConfiguredByEnv || data.profile.has_garmin_key);
  const selectedEnergy = data.dailyEnergy.find((e) => e.date === selectedDate) ?? null;
  const hasWorkoutSelectedDay = data.workouts.some((w) => w.date === selectedDate);

  async function handleSaveMeal(meal: Omit<MealEntry, "id">) {
    const res = await fetch("/api/meals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(meal),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "No se pudo guardar la comida.");
    setData((prev) => (prev ? { ...prev, meals: [...prev.meals, json.meal as MealEntry] } : prev));
    showToast(`Guardado: ${meal.name}`);
  }

  async function handleAddMeals(newMeals: Array<Omit<MealEntry, "id">>) {
    const res = await fetch("/api/meals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ meals: newMeals }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "No se pudieron guardar las comidas.");
    const created = (json.meals || []) as MealEntry[];
    setData((prev) => (prev ? { ...prev, meals: [...prev.meals, ...created] } : prev));
    showToast(
      created.length > 1
        ? `Se agregaron ${created.length} comidas al día.`
        : `Agregada: ${created[0]?.name}`
    );
  }

  async function handleToggleMealStatus(meal: MealEntry) {
    const nextStatus = meal.status === "consumed" ? "planned" : "consumed";
    setData((prev) =>
      prev
        ? {
            ...prev,
            meals: prev.meals.map((m) => (m.id === meal.id ? { ...m, status: nextStatus } : m)),
          }
        : prev
    );
    const res = await fetch("/api/meals", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: meal.id, status: nextStatus }),
    });
    if (!res.ok) {
      showToast("No se pudo actualizar el estado.", "err");
      loadBootstrap();
    }
  }

  async function handleDeleteMeal(id: string) {
    setData((prev) =>
      prev ? { ...prev, meals: prev.meals.filter((m) => m.id !== id) } : prev
    );
    const res = await fetch(`/api/meals?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!res.ok) {
      showToast("No se pudo eliminar la comida.", "err");
      loadBootstrap();
    } else {
      showToast("Comida eliminada.");
    }
  }

  async function handleSaveMetric(payload: {
    date: string;
    weight_kg: number;
    body_fat_pct: number | null;
  }) {
    const res = await fetch("/api/body-metrics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error || "No se pudo guardar el pesaje.", "err");
      return;
    }
    const saved = json.metric as BodyMetric;
    setData((prev) => {
      if (!prev) return prev;
      const filtered = prev.bodyMetrics.filter((b) => b.date !== saved.date);
      return { ...prev, bodyMetrics: [...filtered, saved] };
    });
    showToast("Pesaje guardado.");
  }

  async function handleDeleteMetric(id: string) {
    setData((prev) =>
      prev ? { ...prev, bodyMetrics: prev.bodyMetrics.filter((b) => b.id !== id) } : prev
    );
    const res = await fetch(`/api/body-metrics?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      showToast("No se pudo eliminar el pesaje.", "err");
      loadBootstrap();
    }
  }

  async function handleSaveGoal(payload: {
    title: string;
    start_date: string;
    target_date: string;
    start_weight_kg: number | null;
    target_weight_kg: number | null;
    start_body_fat_pct: number | null;
    target_body_fat_pct: number | null;
  }) {
    const res = await fetch("/api/goals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error || "No se pudo guardar la meta.", "err");
      return;
    }
    const created = json.goal as Goal;
    setData((prev) =>
      prev
        ? {
            ...prev,
            goals: [created, ...prev.goals.map((g) => ({ ...g, is_active: false }))],
          }
        : prev
    );
    showToast(`Objetivo activo: ${created.title}`);
  }

  async function handleSaveManualBurn(date: string, totalKcal: number) {
    const res = await fetch("/api/energy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "daily_energy", date, total_kcal: totalKcal }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error || "No se pudo guardar el gasto.", "err");
      return;
    }
    const saved = json.dailyEnergy as DailyEnergy;
    setData((prev) => {
      if (!prev) return prev;
      const others = prev.dailyEnergy.filter((e) => e.date !== saved.date);
      return { ...prev, dailyEnergy: [...others, saved] };
    });
    showToast("Gasto diario actualizado.");
  }

  async function handleAddManualWorkout(payload: {
    date: string;
    title: string;
    activity_type: string;
    duration_min: number;
    calories_kcal: number;
  }) {
    const res = await fetch("/api/energy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "workout", ...payload }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error || "No se pudo guardar el entrenamiento.", "err");
      return;
    }
    const saved = json.workout as WorkoutEntry;
    setData((prev) => (prev ? { ...prev, workouts: [saved, ...prev.workouts] } : prev));
    showToast("Entrenamiento guardado.");
  }

  async function handleDeleteWorkout(id: string) {
    setData((prev) =>
      prev ? { ...prev, workouts: prev.workouts.filter((w) => w.id !== id) } : prev
    );
    const res = await fetch(`/api/energy?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!res.ok) {
      showToast("No se pudo eliminar el entrenamiento.", "err");
      loadBootstrap();
    }
  }

  async function handleSyncGarmin(days = 14) {
    setSyncingGarmin(true);
    setGarminWarnings([]);
    try {
      const res = await fetch("/api/garmin/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ days, endDate: todayIso() }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "No se pudo sincronizar con Garmin.");
      }
      const syncedEnergy = (json.syncedEnergy || []) as DailyEnergy[];
      const syncedWorkouts = (json.syncedWorkouts || []) as WorkoutEntry[];
      const warnings = (json.warnings || []) as string[];
      setGarminWarnings(warnings);

      setData((prev) => {
        if (!prev) return prev;
        const energyMap = new Map(prev.dailyEnergy.map((e) => [e.date, e]));
        for (const e of syncedEnergy) energyMap.set(e.date, e);

        const workoutMap = new Map(
          prev.workouts.map((w) => [w.garmin_activity_id || w.id, w])
        );
        for (const w of syncedWorkouts) workoutMap.set(w.garmin_activity_id || w.id, w);

        return {
          ...prev,
          dailyEnergy: Array.from(energyMap.values()),
          workouts: Array.from(workoutMap.values()).sort((a, b) =>
            b.date.localeCompare(a.date)
          ),
        };
      });
      showToast(
        `Garmin sincronizado: ${syncedEnergy.length} días de gasto y ${syncedWorkouts.length} sesiones.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Error al sincronizar Garmin.", "err");
    } finally {
      setSyncingGarmin(false);
    }
  }

  async function handleSaveProfile(
    updates: Partial<UserProfile> & { garmin_personal_api_key?: string | null }
  ) {
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "No se pudieron guardar los ajustes.");
    setData((prev) =>
      prev ? { ...prev, profile: { ...prev.profile, ...(json.profile as UserProfile) } } : prev
    );
    showToast("Ajustes guardados.");
  }

  async function handleSignOut() {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  return (
    <div className="min-h-dvh bg-[#ECEFF4] flex justify-center">
      <div className="w-full max-w-[460px] min-h-dvh bg-[#F6F7F9] sm:border-x sm:border-[#E2E6EE] relative flex flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2E6EE] px-5 pb-3 safe-top flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-[#121826] flex items-center justify-center">
              <svg viewBox="0 0 32 32" className="w-4 h-4" fill="none">
                <path
                  d="M7 22C7 15 12.5 10 20 10H24"
                  stroke="#2563EB"
                  strokeWidth="3.8"
                  strokeLinecap="round"
                />
                <path
                  d="M7 22C11.5 22 15.5 20 18.2 16.5"
                  stroke="#0D9488"
                  strokeWidth="3.8"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span className="text-[17px] font-extrabold tracking-tight text-[#121826]">
              FitNow
            </span>
            {data.mode === "demo" && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#EFF4FF] text-[#2563EB]">
                Demo
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Ajustes"
            className="p-2 rounded-xl text-[#5C667A] hover:text-[#121826] hover:bg-[#F6F7F9]"
          >
            <Settings className="w-5 h-5" />
          </button>
        </header>

        {/* Demo setup notice */}
        {data.mode === "demo" && (
          <div className="bg-[#EFF4FF] border-b border-[#2563EB]/15 px-5 py-2.5 text-[12px] text-[#1E3A8A]">
            Vista previa local con datos de ejemplo. Configura Supabase y Gemini en{" "}
            <code className="font-semibold">.env.local</code> o Vercel para guardar en tu cuenta.
          </div>
        )}

        {/* Active screen */}
        <main className="flex-1">
          {tab === "hoy" && (
            <TodayView
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              profile={data.profile}
              meals={data.meals}
              energy={selectedEnergy}
              workouts={data.workouts}
              syncingGarmin={syncingGarmin}
              canSyncGarmin={canSyncGarmin}
              onSyncGarmin={handleSyncGarmin}
              onToggleMealStatus={handleToggleMealStatus}
              onDeleteMeal={handleDeleteMeal}
              onOpenLogger={(initial) => {
                setLoggerTab(initial);
                setLoggerOpen(true);
              }}
              onGoToCoach={() => setTab("comidas")}
              onGoToAnalytics={() => {
                setProgressSection("analytics");
                setTab("progreso");
              }}
              onSaveManualBurn={handleSaveManualBurn}
            />
          )}

          {tab === "comidas" && (
            <MealsCoachView
              selectedDate={selectedDate}
              profile={data.profile}
              meals={data.meals}
              hasWorkoutToday={hasWorkoutSelectedDay}
              geminiConfigured={data.geminiConfigured}
              onAddMeals={handleAddMeals}
            />
          )}

          {tab === "progreso" && (
            <ProgressView
              key={progressSection}
              initialSection={progressSection}
              profile={data.profile}
              meals={data.meals}
              metrics={data.bodyMetrics}
              goals={data.goals}
              dailyEnergy={data.dailyEnergy}
              workouts={data.workouts}
              onJumpToDate={(date) => {
                setSelectedDate(date);
                setTab("hoy");
              }}
              onSaveMetric={handleSaveMetric}
              onDeleteMetric={handleDeleteMetric}
              onSaveGoal={handleSaveGoal}
            />
          )}

          {tab === "entrenos" && (
            <WorkoutsView
              selectedDate={selectedDate}
              dailyEnergy={data.dailyEnergy}
              workouts={data.workouts}
              canSyncGarmin={canSyncGarmin}
              syncingGarmin={syncingGarmin}
              garminWarnings={garminWarnings}
              onSyncGarmin={handleSyncGarmin}
              onOpenSettings={() => setSettingsOpen(true)}
              onSaveManualBurn={handleSaveManualBurn}
              onAddManualWorkout={handleAddManualWorkout}
              onDeleteWorkout={handleDeleteWorkout}
            />
          )}
        </main>

        {/* Toast notification */}
        {toast && (
          <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-32px)] max-w-[420px] pointer-events-none">
            <div
              className={`px-4 py-2.5 rounded-xl text-[13px] font-semibold shadow-lg text-center ${
                toast.tone === "err"
                  ? "bg-[#DC2626] text-white"
                  : "bg-[#121826] text-white"
              }`}
            >
              {toast.text}
            </div>
          </div>
        )}

        {/* Bottom mobile navigation dock with central + trigger */}
        <nav
          aria-label="Navegación principal"
          className="fixed bottom-0 left-1/2 -translate-x-1/2 z-30 w-full max-w-[460px] bg-white/95 backdrop-blur-md border-t border-[#E2E6EE] px-2 pt-2 safe-bottom"
        >
          <div className="grid grid-cols-5 items-center">
            <NavButton
              active={tab === "hoy"}
              label="Hoy"
              icon={Flame}
              onClick={() => setTab("hoy")}
            />
            <NavButton
              active={tab === "comidas"}
              label="Comidas"
              icon={ChefHat}
              onClick={() => setTab("comidas")}
            />

            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => {
                  setLoggerTab("photo");
                  setLoggerOpen(true);
                }}
                aria-label="Registrar comida"
                className="-mt-6 w-13 h-13 rounded-2xl bg-[#2563EB] text-white shadow-md shadow-[#2563EB]/30 flex items-center justify-center hover:bg-[#1D4ED8] active:scale-95 transition"
              >
                <Plus className="w-6 h-6 stroke-[2.5]" />
              </button>
            </div>

            <NavButton
              active={tab === "progreso"}
              label="Progreso"
              icon={TrendingDown}
              onClick={() => {
                setProgressSection("body");
                setTab("progreso");
              }}
            />
            <NavButton
              active={tab === "entrenos"}
              label="Garmin"
              icon={Activity}
              onClick={() => setTab("entrenos")}
            />
          </div>
        </nav>

        {/* Sheets & Modals */}
        <LogMealSheet
          key={`${loggerOpen}-${loggerTab}`}
          open={loggerOpen}
          initialTab={loggerTab}
          selectedDate={selectedDate}
          dietaryNotes={data.profile.dietary_notes}
          geminiConfigured={data.geminiConfigured}
          onClose={() => setLoggerOpen(false)}
          onSaveMeal={handleSaveMeal}
        />

        <SettingsModal
          key={String(settingsOpen)}
          open={settingsOpen}
          mode={data.mode}
          userEmail={data.userEmail}
          profile={data.profile}
          garminConfiguredByEnv={data.garminConfiguredByEnv}
          onClose={() => setSettingsOpen(false)}
          onSaveProfile={handleSaveProfile}
          onSignOut={handleSignOut}
        />
      </div>
    </div>
  );
}

function NavButton({
  active,
  label,
  icon: Icon,
  onClick,
}: {
  active: boolean;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-0.5 py-1 transition-colors ${
        active ? "text-[#2563EB]" : "text-[#5C667A] hover:text-[#121826]"
      }`}
    >
      <Icon className="w-5 h-5" />
      <span className="text-[11px] font-semibold">{label}</span>
    </button>
  );
}
