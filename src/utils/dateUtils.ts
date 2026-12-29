/**
 * Timezone-safe YYYY-MM-DD date helpers for the TSH 7-day protocol.
 * Avoids UTC midnight shift bugs from `new Date('YYYY-MM-DD')`.
 */

export function parseLocalDate(ymd: string): Date {
  const parts = ymd.split('-').map((n) => parseInt(n, 10));
  if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export function formatLocalDateYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayYMD(): string {
  return formatLocalDateYMD(new Date());
}

export function addDaysYMD(ymd: string, days: number): string {
  const d = parseLocalDate(ymd);
  d.setDate(d.getDate() + days);
  return formatLocalDateYMD(d);
}
