import { daysBetween } from './dates';
import type { WeeklyCheckin } from './types';

/** kg lost per week (positive = losing), linear regression over the last 4 weigh-ins. null with fewer than 3. */
export function weeklyLossRate(checkins: WeeklyCheckin[]): number | null {
  const pts = [...checkins].sort((a, b) => a.weekStart.localeCompare(b.weekStart)).slice(-4);
  if (pts.length < 3) return null;
  const xs = pts.map((p) => daysBetween(pts[0].weekStart, p.weekStart) / 7);
  const ys = pts.map((p) => p.weightKg);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0;
  let den = 0;
  xs.forEach((x, i) => {
    num += (x - mx) * (ys[i] - my);
    den += (x - mx) ** 2;
  });
  return den === 0 ? null : -num / den;
}
