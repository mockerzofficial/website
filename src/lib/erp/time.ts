// Operasional berjalan di Makassar (WITA, UTC+8, tanpa DST).
const OFFSET = "+08:00";
const TZ = "Asia/Makassar";
const DAY_MS = 86_400_000;

const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });
const hourFormat = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false });

export const dayOf = (date: Date) => dayFormat.format(date);
export const today = () => dayOf(new Date());
export const hourOf = (date: Date) => Number(hourFormat.format(date)) % 24;
export const startOfDay = (day: string) => new Date(`${day}T00:00:00${OFFSET}`);
export const endOfDay = (day: string) => new Date(startOfDay(day).getTime() + DAY_MS);
export const addDays = (day: string, n: number) => dayOf(new Date(startOfDay(day).getTime() + n * DAY_MS));

export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = startOfDay(value);
  return !Number.isNaN(date.getTime()) && dayOf(date) === value;
}

/** Nilai <input type="datetime-local"> dibaca sebagai jam WITA. */
export const fromLocalInput = (value: string) => new Date(`${value}:00${OFFSET}`);
export const toLocalInput = (date: Date) =>
  new Date(date.getTime() + 8 * 3_600_000).toISOString().slice(0, 16);

export const formatDateTime = (date: Date) =>
  date.toLocaleString("id-ID", { timeZone: TZ, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
export const formatDay = (day: string) =>
  startOfDay(day).toLocaleDateString("id-ID", { timeZone: TZ, weekday: "short", day: "2-digit", month: "short", year: "numeric" });
