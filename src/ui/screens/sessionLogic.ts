import type { WorkoutTemplate } from '../../domain/types';

/** Seconds of rest after set `setIndex` of exercise `exIndex`. 0 inside a bi-set. */
export function restAfter(workout: WorkoutTemplate, exIndex: number, setIndex: number): number {
  const ex = workout.exercises[exIndex];
  const partner = workout.exercises[exIndex + 1];
  if (ex.pairWithNext && partner && partner.sets > setIndex) return 0;
  return ex.restSec;
}

/** Text for a weight in an input: 42.5 → "42,5". */
export const toInput = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n).replace('.', ','));

/** Elapsed time: 65 → "01:05", 3725 → "1:02:05". */
export function clock(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
}
