"use client";

import { useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, Pencil, Sparkles, Type, X } from "lucide-react";
import type { AIAnalyzedMeal, MealEntry, MealSlot } from "@/types/domain";
import { MEAL_SLOTS } from "@/types/domain";
import { compressImageToBase64 } from "@/lib/image-compress";

interface LogMealSheetProps {
  open: boolean;
  initialTab: "photo" | "text" | "manual";
  selectedDate: string;
  dietaryNotes: string;
  geminiConfigured: boolean;
  onClose: () => void;
  onSaveMeal: (meal: Omit<MealEntry, "id">) => Promise<void>;
}

const QUICK_ITEMS: Array<{
  name: string;
  slot: MealSlot;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}> = [
  { name: "Scoop de proteína con agua", slot: "post_entreno", kcal: 120, protein_g: 24, carbs_g: 3, fat_g: 1.5 },
  { name: "Lata de atún en agua", slot: "snack", kcal: 110, protein_g: 25, carbs_g: 0, fat_g: 1 },
  { name: "Café con leche light", slot: "snack", kcal: 70, protein_g: 6, carbs_g: 9, fat_g: 1 },
  { name: "Manzana mediana", slot: "snack", kcal: 95, protein_g: 0.5, carbs_g: 25, fat_g: 0.3 },
  { name: "Yogurt griego natural (200 g)", slot: "snack", kcal: 140, protein_g: 20, carbs_g: 8, fat_g: 2 },
];

export function LogMealSheet({
  open,
  initialTab,
  selectedDate,
  dietaryNotes,
  geminiConfigured,
  onClose,
  onSaveMeal,
}: LogMealSheetProps) {
  const [tab, setTab] = useState<"photo" | "text" | "manual">(initialTab);
  const [textInput, setTextInput] = useState("");
  const [photoNote, setPhotoNote] = useState("");
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoPayload, setPhotoPayload] = useState<{
    base64: string;
    mimeType: "image/jpeg";
  } | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<AIAnalyzedMeal | null>(null);

  // Manual form fields
  const [mName, setMName] = useState("");
  const [mSlot, setMSlot] = useState<MealSlot>("almuerzo");
  const [mKcal, setMKcal] = useState("");
  const [mProt, setMProt] = useState("");
  const [mCarb, setMCarb] = useState("");
  const [mFat, setMFat] = useState("");

  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  function resetState() {
    setError(null);
    setDraft(null);
    setTextInput("");
    setPhotoNote("");
    setPhotoPreview(null);
    setPhotoPayload(null);
    setMName("");
    setMKcal("");
    setMProt("");
    setMCarb("");
    setMFat("");
  }

  function handleClose() {
    resetState();
    onClose();
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImageToBase64(file);
      setPhotoPreview(compressed.previewUrl);
      setPhotoPayload({ base64: compressed.base64, mimeType: compressed.mimeType });
      setDraft(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo procesar la foto.");
    }
  }

  async function runAiAnalysis() {
    setError(null);
    setAnalyzing(true);
    try {
      const body =
        tab === "photo"
          ? {
              imageBase64: photoPayload?.base64,
              mimeType: photoPayload?.mimeType,
              text: photoNote.trim() || undefined,
              dietaryNotes,
            }
          : {
              text: textInput.trim(),
              dietaryNotes,
            };

      const res = await fetch("/api/ai/analyze-meal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "No se pudo analizar la comida.");
      }
      setDraft(json.analysis as AIAnalyzedMeal);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error analizando con Gemini.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function confirmAiDraft() {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      await onSaveMeal({
        date: selectedDate,
        slot: draft.suggested_slot,
        name: draft.name,
        items: draft.items,
        kcal: Math.round(draft.kcal),
        protein_g: draft.protein_g,
        carbs_g: draft.carbs_g,
        fat_g: draft.fat_g,
        source: tab === "photo" ? "photo" : "text",
        status: "consumed",
        notes: draft.notes || null,
      });
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la comida.");
    } finally {
      setSaving(false);
    }
  }

  async function submitManual(e: React.FormEvent) {
    e.preventDefault();
    const kcal = Number(mKcal);
    if (!mName.trim() || !Number.isFinite(kcal)) {
      setError("Ingresa el nombre y las calorías.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSaveMeal({
        date: selectedDate,
        slot: mSlot,
        name: mName.trim(),
        items: [],
        kcal: Math.round(kcal),
        protein_g: Number(mProt) || 0,
        carbs_g: Number(mCarb) || 0,
        fat_g: Number(mFat) || 0,
        source: "manual",
        status: "consumed",
      });
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  async function addQuickItem(item: (typeof QUICK_ITEMS)[number]) {
    setSaving(true);
    try {
      await onSaveMeal({
        date: selectedDate,
        slot: item.slot,
        name: item.name,
        items: [],
        kcal: item.kcal,
        protein_g: item.protein_g,
        carbs_g: item.carbs_g,
        fat_g: item.fat_g,
        source: "quick",
        status: "consumed",
      });
      handleClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Registrar comida"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#121826]/45 backdrop-blur-[2px]"
    >
      <div className="animate-sheet-up w-full max-w-[460px] max-h-[92dvh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl border border-[#E2E6EE] p-5 safe-bottom">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-[18px] font-bold text-[#121826]">Registrar comida</h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar"
            className="p-2 rounded-full bg-[#F6F7F9] text-[#5C667A] hover:text-[#121826]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode switch */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#EDF0F5] rounded-xl mb-4 text-[13px] font-semibold">
          {(
            [
              ["photo", "Foto", Camera],
              ["text", "Escribir", Type],
              ["manual", "Manual", Pencil],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setDraft(null);
                setError(null);
              }}
              className={`py-2 rounded-lg flex items-center justify-center gap-1.5 transition-colors ${
                tab === id ? "bg-white text-[#121826] shadow-xs" : "text-[#5C667A]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {!geminiConfigured && tab !== "manual" && (
          <div className="mb-4 rounded-xl bg-[#FFFBEB] border border-[#D97706]/25 p-3 text-[13px] text-[#92400E]">
            Configura <code className="font-semibold">GEMINI_API_KEY</code> en tus variables de entorno para activar el análisis por foto y texto. Mientras tanto puedes usar la pestaña Manual.
          </div>
        )}

        {/* PHOTO TAB */}
        {tab === "photo" && !draft && (
          <div className="space-y-3.5">
            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="hidden"
            />
            <input
              ref={galleryRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />

            {photoPreview ? (
              <div className="relative rounded-2xl overflow-hidden border border-[#E2E6EE]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoPreview}
                  alt="Vista previa de comida"
                  className="w-full max-h-56 object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    setPhotoPreview(null);
                    setPhotoPayload(null);
                  }}
                  className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-[#121826]/80 text-white text-[12px] font-semibold"
                >
                  Cambiar foto
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => cameraRef.current?.click()}
                  className="flex flex-col items-center justify-center gap-2 py-7 rounded-2xl border-2 border-dashed border-[#CBD2DF] bg-[#F6F7F9] hover:border-[#2563EB] transition-colors"
                >
                  <Camera className="w-6 h-6 text-[#2563EB]" />
                  <span className="text-[13px] font-semibold text-[#121826]">Tomar foto</span>
                </button>
                <button
                  type="button"
                  onClick={() => galleryRef.current?.click()}
                  className="flex flex-col items-center justify-center gap-2 py-7 rounded-2xl border-2 border-dashed border-[#CBD2DF] bg-[#F6F7F9] hover:border-[#2563EB] transition-colors"
                >
                  <ImagePlus className="w-6 h-6 text-[#5C667A]" />
                  <span className="text-[13px] font-semibold text-[#121826]">Subir galería</span>
                </button>
              </div>
            )}

            <div>
              <label className="block text-[12px] font-semibold text-[#5C667A] mb-1">
                Aclaración opcional (porción, bebida o salsa)
              </label>
              <input
                type="text"
                value={photoNote}
                onChange={(e) => setPhotoNote(e.target.value)}
                placeholder="Ej. Pechuga 200 g, arroz media taza, sin aceite extra"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] focus:outline-none focus:border-[#2563EB] focus:bg-white"
              />
            </div>

            <button
              type="button"
              disabled={!photoPayload || analyzing}
              onClick={runAiAnalysis}
              className="w-full py-3 rounded-xl bg-[#2563EB] text-white font-semibold text-[15px] disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {analyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Analizando plato con Gemini...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Calcular calorías y macros
                </>
              )}
            </button>
            <p className="text-[12px] text-[#5C667A] text-center">
              La imagen solo se usa para el cálculo y no se almacena.
            </p>
          </div>
        )}

        {/* TEXT TAB */}
        {tab === "text" && !draft && (
          <div className="space-y-3.5">
            <div>
              <label className="block text-[13px] font-semibold text-[#121826] mb-1.5">
                ¿Qué comiste o tomaste?
              </label>
              <textarea
                rows={4}
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Ej. 2 huevos revueltos con 2 claras, 1/4 de palta, 2 tostadas integrales y café con leche descremada"
                className="w-full px-3.5 py-3 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] resize-none focus:outline-none focus:border-[#2563EB] focus:bg-white"
              />
            </div>

            <button
              type="button"
              disabled={!textInput.trim() || analyzing}
              onClick={runAiAnalysis}
              className="w-full py-3 rounded-xl bg-[#2563EB] text-white font-semibold text-[15px] disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {analyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Estimando con Gemini...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Estimar calorías y macros
                </>
              )}
            </button>
          </div>
        )}

        {/* AI REVIEW DRAFT */}
        {draft && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#F6F7F9] border border-[#E2E6EE] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-[#2563EB]">
                  Estimación lista para revisar
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white border border-[#E2E6EE] text-[#5C667A]">
                  Confianza {draft.confidence}
                </span>
              </div>

              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E2E6EE] text-[15px] font-bold text-[#121826]"
              />

              <div className="grid grid-cols-2 gap-2">
                <label className="text-[12px] font-semibold text-[#5C667A]">
                  Momento
                  <select
                    value={draft.suggested_slot}
                    onChange={(e) =>
                      setDraft({ ...draft, suggested_slot: e.target.value as MealSlot })
                    }
                    className="mt-1 w-full px-2.5 py-2 rounded-xl bg-white border border-[#E2E6EE] text-[13px] font-semibold text-[#121826]"
                  >
                    {MEAL_SLOTS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-[12px] font-semibold text-[#5C667A]">
                  Calorías (kcal)
                  <input
                    type="number"
                    value={draft.kcal}
                    onChange={(e) => setDraft({ ...draft, kcal: Number(e.target.value) || 0 })}
                    className="mt-1 w-full px-2.5 py-2 rounded-xl bg-white border border-[#E2E6EE] text-[14px] font-bold tabular text-[#121826]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="text-[12px] font-semibold text-[#5C667A]">
                  Prot (g)
                  <input
                    type="number"
                    step="0.5"
                    value={draft.protein_g}
                    onChange={(e) =>
                      setDraft({ ...draft, protein_g: Number(e.target.value) || 0 })
                    }
                    className="mt-1 w-full px-2.5 py-2 rounded-xl bg-white border border-[#E2E6EE] text-[14px] font-bold tabular text-[#121826]"
                  />
                </label>
                <label className="text-[12px] font-semibold text-[#5C667A]">
                  Carbs (g)
                  <input
                    type="number"
                    step="0.5"
                    value={draft.carbs_g}
                    onChange={(e) =>
                      setDraft({ ...draft, carbs_g: Number(e.target.value) || 0 })
                    }
                    className="mt-1 w-full px-2.5 py-2 rounded-xl bg-white border border-[#E2E6EE] text-[14px] font-bold tabular text-[#121826]"
                  />
                </label>
                <label className="text-[12px] font-semibold text-[#5C667A]">
                  Grasa (g)
                  <input
                    type="number"
                    step="0.5"
                    value={draft.fat_g}
                    onChange={(e) =>
                      setDraft({ ...draft, fat_g: Number(e.target.value) || 0 })
                    }
                    className="mt-1 w-full px-2.5 py-2 rounded-xl bg-white border border-[#E2E6EE] text-[14px] font-bold tabular text-[#121826]"
                  />
                </label>
              </div>

              {draft.items.length > 0 && (
                <div className="pt-2 border-t border-[#E2E6EE]">
                  <p className="text-[12px] font-semibold text-[#5C667A] mb-1.5">
                    Desglose estimado
                  </p>
                  <ul className="space-y-1 text-[13px]">
                    {draft.items.map((it, idx) => (
                      <li key={idx} className="flex justify-between gap-2">
                        <span className="text-[#5C667A]">
                          {it.name} {it.portion ? `(${it.portion})` : ""}
                        </span>
                        <span className="font-semibold text-[#121826] tabular shrink-0">
                          {it.kcal} kcal
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="flex-1 py-3 rounded-xl bg-[#EDF0F5] text-[#121826] font-semibold text-[14px]"
              >
                Volver
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={confirmAiDraft}
                className="flex-[2] py-3 rounded-xl bg-[#0D9488] text-white font-semibold text-[14px] disabled:opacity-50"
              >
                {saving ? "Guardando..." : "Guardar comida"}
              </button>
            </div>
          </div>
        )}

        {/* MANUAL TAB */}
        {tab === "manual" && (
          <div className="space-y-4">
            <div>
              <p className="text-[12px] font-semibold text-[#5C667A] mb-2">Atajos rápidos</p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_ITEMS.map((q) => (
                  <button
                    key={q.name}
                    type="button"
                    disabled={saving}
                    onClick={() => addQuickItem(q)}
                    className="px-3 py-1.5 rounded-full bg-[#F6F7F9] border border-[#E2E6EE] text-[12px] font-semibold text-[#121826] hover:border-[#2563EB]"
                  >
                    + {q.name}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={submitManual} className="space-y-3 pt-3 border-t border-[#E2E6EE]">
              <div className="grid grid-cols-3 gap-2">
                <label className="col-span-2 text-[12px] font-semibold text-[#5C667A]">
                  Comida
                  <input
                    type="text"
                    required
                    value={mName}
                    onChange={(e) => setMName(e.target.value)}
                    placeholder="Ej. Pollo con arroz"
                    className="mt-1 w-full px-3 py-2.5 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] text-[#121826]"
                  />
                </label>
                <label className="text-[12px] font-semibold text-[#5C667A]">
                  Momento
                  <select
                    value={mSlot}
                    onChange={(e) => setMSlot(e.target.value as MealSlot)}
                    className="mt-1 w-full px-2 py-2.5 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[13px] text-[#121826]"
                  >
                    {MEAL_SLOTS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-4 gap-2">
                <label className="text-[12px] font-semibold text-[#5C667A]">
                  kcal
                  <input
                    type="number"
                    inputMode="numeric"
                    required
                    min={0}
                    value={mKcal}
                    onChange={(e) => setMKcal(e.target.value)}
                    className="mt-1 w-full px-2.5 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] tabular text-[#121826]"
                  />
                </label>
                <label className="text-[12px] font-semibold text-[#5C667A]">
                  Prot g
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.5"
                    value={mProt}
                    onChange={(e) => setMProt(e.target.value)}
                    className="mt-1 w-full px-2.5 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] tabular text-[#121826]"
                  />
                </label>
                <label className="text-[12px] font-semibold text-[#5C667A]">
                  Carbs g
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.5"
                    value={mCarb}
                    onChange={(e) => setMCarb(e.target.value)}
                    className="mt-1 w-full px-2.5 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] tabular text-[#121826]"
                  />
                </label>
                <label className="text-[12px] font-semibold text-[#5C667A]">
                  Grasa g
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.5"
                    value={mFat}
                    onChange={(e) => setMFat(e.target.value)}
                    className="mt-1 w-full px-2.5 py-2 rounded-xl bg-[#F6F7F9] border border-[#E2E6EE] text-[14px] tabular text-[#121826]"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-3 rounded-xl bg-[#121826] text-white font-semibold text-[15px] disabled:opacity-50"
              >
                {saving ? "Guardando..." : "Guardar comida"}
              </button>
            </form>
          </div>
        )}

        {error && (
          <p className="mt-3 text-[13px] text-[#DC2626] bg-[#FEF2F2] border border-[#DC2626]/20 rounded-xl px-3.5 py-2.5">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
