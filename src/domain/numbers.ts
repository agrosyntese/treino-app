/** Accepts "42,5", "42.5", " 40 ". Returns null for empty or invalid input (never NaN). */
export function parseDecimal(s: string): number | null {
  const t = s.trim().replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

export function formatNumber(n: number, decimals = 0): string {
  return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n);
}

/** Calorie estimates are shown as a ±20% range, rounded to 10. */
export function kcalRange(kcal: number): [number, number] {
  const r10 = (x: number) => Math.round(x / 10) * 10;
  return [r10(kcal * 0.8), r10(kcal * 1.2)];
}
