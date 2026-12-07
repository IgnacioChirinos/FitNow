import { GoogleGenAI, Type } from "@google/genai";
import type { AIAnalyzedMeal, AIGeneratedMealOption, MealSlot } from "@/types/domain";

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY no está configurada. Agrégala en tus variables de entorno (.env.local o Vercel)."
    );
  }
  return {
    ai: new GoogleGenAI({ apiKey }),
    model: process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash",
  };
}

const mealItemSchema = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING },
    portion: { type: Type.STRING },
    kcal: { type: Type.NUMBER },
    protein_g: { type: Type.NUMBER },
    carbs_g: { type: Type.NUMBER },
    fat_g: { type: Type.NUMBER },
  },
  required: ["name", "portion", "kcal", "protein_g", "carbs_g", "fat_g"],
};

const analyzeMealSchema = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING },
    suggested_slot: {
      type: Type.STRING,
      enum: ["desayuno", "almuerzo", "cena", "snack", "post_entreno", "extra"],
    },
    kcal: { type: Type.NUMBER },
    protein_g: { type: Type.NUMBER },
    carbs_g: { type: Type.NUMBER },
    fat_g: { type: Type.NUMBER },
    confidence: {
      type: Type.STRING,
      enum: ["alta", "media", "baja"],
    },
    notes: { type: Type.STRING },
    items: {
      type: Type.ARRAY,
      items: mealItemSchema,
    },
  },
  required: [
    "name",
    "suggested_slot",
    "kcal",
    "protein_g",
    "carbs_g",
    "fat_g",
    "confidence",
    "items",
  ],
};

const generateMealsSchema = {
  type: Type.OBJECT,
  properties: {
    options: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          slot: {
            type: Type.STRING,
            enum: ["desayuno", "almuerzo", "cena", "snack", "post_entreno", "extra"],
          },
          name: { type: Type.STRING },
          kcal: { type: Type.NUMBER },
          protein_g: { type: Type.NUMBER },
          carbs_g: { type: Type.NUMBER },
          fat_g: { type: Type.NUMBER },
          prep_minutes: { type: Type.NUMBER },
          why: { type: Type.STRING },
          items: {
            type: Type.ARRAY,
            items: mealItemSchema,
          },
          steps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: [
          "slot",
          "name",
          "kcal",
          "protein_g",
          "carbs_g",
          "fat_g",
          "prep_minutes",
          "why",
          "items",
          "steps",
        ],
      },
    },
  },
  required: ["options"],
};

export async function analyzeMealWithGemini(params: {
  text?: string;
  imageBase64?: string;
  mimeType?: string;
  dietaryNotes?: string;
}): Promise<AIAnalyzedMeal> {
  const { ai, model } = getGeminiClient();

  const instruction = [
    "Eres un nutricionista deportivo preciso. Analiza la comida descrita y/o fotografiada.",
    "Devuelve una estimación realista de calorías consumidas y macronutrientes (proteína, carbohidratos, grasas en gramos).",
    "Incluye aceites de cocción, salsas o aderezos visibles o habituales en la preparación cuando corresponda.",
    "Desglosa cada ingrediente o componente en 'items' de forma que la suma coincida de cerca con los totales.",
    "Responde estrictamente en español latinoamericano y en el esquema JSON solicitado.",
    params.dietaryNotes ? `Contexto del usuario: ${params.dietaryNotes}` : "",
    params.text ? `Descripción o nota del usuario: "${params.text}"` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const contents: Array<
    string | { inlineData: { data: string; mimeType: string } }
  > = [instruction];

  if (params.imageBase64 && params.mimeType) {
    contents.push({
      inlineData: {
        data: params.imageBase64,
        mimeType: params.mimeType,
      },
    });
  }

  const response = await ai.models.generateContent({
    model,
    contents,
    config: {
      responseMimeType: "application/json",
      responseSchema: analyzeMealSchema,
      temperature: 0.2,
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error("Gemini no devolvió contenido para esta comida.");
  }

  const parsed = JSON.parse(rawText) as AIAnalyzedMeal;
  return {
    ...parsed,
    kcal: Math.max(0, Math.round(parsed.kcal)),
    protein_g: Math.max(0, Math.round(parsed.protein_g * 10) / 10),
    carbs_g: Math.max(0, Math.round(parsed.carbs_g * 10) / 10),
    fat_g: Math.max(0, Math.round(parsed.fat_g * 10) / 10),
    items: (parsed.items || []).map((it) => ({
      ...it,
      kcal: Math.max(0, Math.round(it.kcal)),
      protein_g: Math.max(0, Math.round(it.protein_g * 10) / 10),
      carbs_g: Math.max(0, Math.round(it.carbs_g * 10) / 10),
      fat_g: Math.max(0, Math.round(it.fat_g * 10) / 10),
    })),
  };
}

export async function generateMealsWithGemini(params: {
  mode: "single" | "full_day";
  targetKcal: number;
  targetProteinG: number;
  targetCarbsG: number;
  targetFatG: number;
  slot?: MealSlot;
  prompt?: string;
  dietaryNotes?: string;
  isTrainingDay?: boolean;
}): Promise<AIGeneratedMealOption[]> {
  const { ai, model } = getGeminiClient();

  const goalInstruction =
    params.mode === "full_day"
      ? [
          `Arma un menú completo de 4 comidas (desayuno, almuerzo, ${params.isTrainingDay ? "post_entreno" : "snack"}, cena) cuya suma se acerque a ${params.targetKcal} kcal y ${params.targetProteinG} g de proteína (carbs ~${params.targetCarbsG} g, grasas ~${params.targetFatG} g).`,
          "Cada elemento en 'options' representa una de las comidas del día con su slot correspondiente.",
        ].join(" ")
      : [
          `Genera exactamente 3 opciones distintas y prácticas para el momento "${params.slot || "almuerzo"}".`,
          `Cada opción debe acercarse a ${params.targetKcal} kcal y ${params.targetProteinG} g de proteína (carbs ~${params.targetCarbsG} g, grasas ~${params.targetFatG} g).`,
        ].join(" ");

  const instruction = [
    "Eres un chef y nutricionista deportivo. Diseña comidas realistas, ricas y fáciles de preparar o pedir.",
    goalInstruction,
    params.isTrainingDay ? "Hoy es día de entrenamiento: prioriza proteína de calidad y buena recuperación." : "Día de descanso activo: prioriza saciedad y proteína alta.",
    params.dietaryNotes ? `Preferencias y contexto del usuario: ${params.dietaryNotes}` : "",
    params.prompt ? `Pedido específico del usuario: "${params.prompt}"` : "",
    "Usa porciones claras en gramos o medidas caseras. Responde en español latinoamericano siguiendo estrictamente el JSON.",
  ]
    .filter(Boolean)
    .join("\n");

  const response = await ai.models.generateContent({
    model,
    contents: instruction,
    config: {
      responseMimeType: "application/json",
      responseSchema: generateMealsSchema,
      temperature: 0.6,
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error("Gemini no devolvió opciones de comidas.");
  }

  const parsed = JSON.parse(rawText) as { options: AIGeneratedMealOption[] };
  return (parsed.options || []).map((opt) => ({
    ...opt,
    kcal: Math.max(0, Math.round(opt.kcal)),
    protein_g: Math.max(0, Math.round(opt.protein_g * 10) / 10),
    carbs_g: Math.max(0, Math.round(opt.carbs_g * 10) / 10),
    fat_g: Math.max(0, Math.round(opt.fat_g * 10) / 10),
    prep_minutes: Math.max(1, Math.round(opt.prep_minutes || 15)),
    items: (opt.items || []).map((it) => ({
      ...it,
      kcal: Math.max(0, Math.round(it.kcal)),
      protein_g: Math.max(0, Math.round(it.protein_g * 10) / 10),
      carbs_g: Math.max(0, Math.round(it.carbs_g * 10) / 10),
      fat_g: Math.max(0, Math.round(it.fat_g * 10) / 10),
    })),
    steps: opt.steps || [],
  }));
}
