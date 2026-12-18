import { setOrder } from './setOrder';
import type { WorkoutTemplate } from './types';

/** Seconds of work assumed for one set of a rep-based exercise. */
export const SET_WORK_SEC = 45;

/** Seconds of rest after set `setIndex` of exercise `exIndex`. 0 inside a bi-set. */
export function restAfter(workout: WorkoutTemplate, exIndex: number, setIndex: number): number {
  const ex = workout.exercises[exIndex];
  const partner = workout.exercises[exIndex + 1];
  if (ex.pairWithNext && partner && partner.sets > setIndex) return 0;
  return ex.restSec;
}

/** Estimated length of a workout in minutes: work for every set plus the rest after each one except the last. */
export function workoutMinutes(w: WorkoutTemplate): number {
  const order = setOrder(w);
  let total = 0;
  order.forEach((r, i) => {
    const ex = w.exercises[r.exIndex];
    total += ex.kind === 'timed' ? (ex.seconds ?? SET_WORK_SEC) : SET_WORK_SEC;
    if (i < order.length - 1) total += restAfter(w, r.exIndex, r.setIndex);
  });
  return Math.round(total / 60);
}
