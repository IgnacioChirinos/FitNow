const DAYS_ES = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MONTHS_ES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];
const MONTHS_FULL_ES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayIso(): string {
  return toIsoDate(new Date());
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(iso: string, delta: number): string {
  const d = parseIsoDate(iso);
  d.setDate(d.getDate() + delta);
  return toIsoDate(d);
}

export function diffDays(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso).getTime();
  const b = parseIsoDate(toIso).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function formatShortDate(iso: string): string {
  const d = parseIsoDate(iso);
  return `${DAYS_ES[d.getDay()]} ${d.getDate()} ${MONTHS_ES[d.getMonth()]}`;
}

export function formatDayMonth(iso: string): string {
  const d = parseIsoDate(iso);
  return `${d.getDate()} ${MONTHS_ES[d.getMonth()]}`;
}

export function formatMonthYear(iso: string): string {
  const d = parseIsoDate(iso);
  return `${MONTHS_FULL_ES[d.getMonth()]} ${d.getFullYear()}`;
}

export function getMonthEndIso(year: number, monthIndex0: number): string {
  const d = new Date(year, monthIndex0 + 1, 0);
  return toIsoDate(d);
}

export function getDayLabel(iso: string): { weekday: string; day: number } {
  const d = parseIsoDate(iso);
  return { weekday: DAYS_ES[d.getDay()], day: d.getDate() };
}

/** Returns Monday (YYYY-MM-DD) of the ISO week containing `iso`. */
export function startOfWeekIso(iso: string): string {
  const d = parseIsoDate(iso);
  const dow = d.getDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  d.setDate(d.getDate() + diffToMon);
  return toIsoDate(d);
}

export function getMonthBounds(year: number, monthIndex0: number): {
  start: string;
  end: string;
  label: string;
} {
  const start = toIsoDate(new Date(year, monthIndex0, 1));
  const end = toIsoDate(new Date(year, monthIndex0 + 1, 0));
  return {
    start,
    end,
    label: `${MONTHS_FULL_ES[monthIndex0]} ${year}`,
  };
}

export function getMonthShortName(monthIndex0: number): string {
  return MONTHS_ES[monthIndex0] ?? "";
}

