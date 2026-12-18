import { addDays } from './dates';
import type { Session, WorkoutId, WorkoutTemplate } from './types';

const MAX_DAYS_IN_ROW = 7;

/** Days in a row before a rest day, clamped to 1-7 (anything unusable falls back to 3). */
function clampDaysInRow(d: number): number {
  return Number.isFinite(d) ? Math.min(MAX_DAYS_IN_ROW, Math.max(1, Math.round(d))) : 3;
}

/** Average training days per week for "d on, 1 off" (7 when there is no rest day). */
export function trainingDaysPerWeek(daysInRow: number): number {
  const d = clampDaysInRow(daysInRow);
  return d >= MAX_DAYS_IN_ROW ? 7 : (7 * d) / (d + 1);
}

function finished(sessions: Session[]): Session[] {
  return sessions.filter((s) => !!s.endedAt);
}

function trainedDays(sessions: Session[]): Set<string> {
  return new Set(finished(sessions).map((s) => s.date));
}

/** Consecutive trained days ending on `day` (inclusive). */
function streakEndingOn(days: Set<string>, day: string): number {
  let n = 0;
  while (days.has(addDays(day, -n))) n++;
  return n;
}

export function nextWorkout(
  sessions: Session[],
  today: string,
  workouts: WorkoutTemplate[],
  daysInRow = 3,
): { workoutId: WorkoutId; restSuggested: boolean } {
  const max = clampDaysInRow(daysInRow);
  const done = finished(sessions).sort((a, b) => (a.date + a.startedAt).localeCompare(b.date + b.startedAt));
  const last = done[done.length - 1];
  const at = last ? workouts.findIndex((w) => w.id === last.workoutId) : -1;
  // no history, or the last workout is no longer in the list: start from the top
  const workoutId = (at < 0 ? workouts[0] : workouts[(at + 1) % workouts.length])?.id ?? 'A';
  const days = trainedDays(sessions);
  const restSuggested = max < MAX_DAYS_IN_ROW && !days.has(today) && streakEndingOn(days, addDays(today, -1)) >= max;
  return { workoutId, restSuggested };
}

/** Days from `from` to `to` (inclusive) the user would train following "d on, 1 off". */
export function planTrainingDays(sessions: Session[], from: string, to: string, daysInRow = 3): string[] {
  const max = clampDaysInRow(daysInRow);
  const days = trainedDays(sessions);
  let streak = streakEndingOn(days, addDays(from, -1));
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (days.has(d) || max >= MAX_DAYS_IN_ROW || streak < max) {
      out.push(d);
      streak++;
    } else {
      streak = 0;
    }
  }
  return out;
}
