export type MealSlot =
  | "desayuno"
  | "almuerzo"
  | "cena"
  | "snack"
  | "post_entreno"
  | "extra";

export type MealSource = "photo" | "text" | "ai_plan" | "manual" | "quick";
export type MealStatus = "planned" | "consumed";

export interface MealItemBreakdown {
  name: string;
  portion?: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export interface MealEntry {
  id: string;
  date: string; // YYYY-MM-DD
  slot: MealSlot;
  name: string;
  items: MealItemBreakdown[];
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  source: MealSource;
  status: MealStatus;
  notes?: string | null;
  created_at?: string;
}

export interface BodyMetric {
  id: string;
  date: string; // YYYY-MM-DD
  weight_kg: number;
  body_fat_pct: number | null;
  notes?: string | null;
}

export interface Goal {
  id: string;
  title: string;
  start_date: string; // YYYY-MM-DD
  target_date: string; // YYYY-MM-DD
  start_weight_kg: number | null;
  target_weight_kg: number | null;
  start_body_fat_pct: number | null;
  target_body_fat_pct: number | null;
  is_active: boolean;
}

export interface DailyEnergy {
  id: string;
  date: string; // YYYY-MM-DD
  total_kcal: number;
  resting_kcal: number | null;
  active_kcal: number | null;
  steps: number | null;
  source: "garmin" | "manual";
  synced_at?: string;
}

export interface WorkoutEntry {
  id: string;
  garmin_activity_id?: string | null;
  date: string; // YYYY-MM-DD
  title: string;
  activity_type: string;
  duration_min: number;
  calories_kcal: number;
  avg_hr: number | null;
  distance_km: number | null;
  source: "garmin" | "manual";
}

export interface UserProfile {
  display_name: string;
  daily_kcal_target: number;
  daily_protein_g: number;
  daily_carbs_g: number;
  daily_fat_g: number;
  daily_deficit_target: number;
  dietary_notes: string;
  has_garmin_key?: boolean;
}

export interface AIAnalyzedMeal {
  name: string;
  suggested_slot: MealSlot;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  confidence: "alta" | "media" | "baja";
  items: MealItemBreakdown[];
  notes?: string;
}

export interface AIGeneratedMealOption {
  slot: MealSlot;
  name: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  prep_minutes: number;
  items: MealItemBreakdown[];
  steps: string[];
  why: string;
}

export interface AppBootstrapData {
  mode: "supabase" | "demo";
  userEmail: string | null;
  profile: UserProfile;
  goals: Goal[];
  meals: MealEntry[];
  bodyMetrics: BodyMetric[];
  dailyEnergy: DailyEnergy[];
  workouts: WorkoutEntry[];
  garminConfiguredByEnv: boolean;
  geminiConfigured: boolean;
}

export const MEAL_SLOTS: { value: MealSlot; label: string }[] = [
  { value: "desayuno", label: "Desayuno" },
  { value: "almuerzo", label: "Almuerzo" },
  { value: "cena", label: "Cena" },
  { value: "snack", label: "Snack" },
  { value: "post_entreno", label: "Post-entreno" },
  { value: "extra", label: "Extra" },
];
