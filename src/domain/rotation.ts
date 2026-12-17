import { addDays } from './dates';
import type { Session, WorkoutId } from './types';

const ORDER: WorkoutId[] = ['A', 'B', 'C'];
const MAX_STREAK = 3;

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

export function nextWorkout(sessions: Session[], today: string): { workoutId: WorkoutId; restSuggested: boolean } {
  const done = finished(sessions).sort((a, b) => (a.date + a.startedAt).localeCompare(b.date + b.startedAt));
  const last = done[done.length - 1];
  const workoutId = last ? ORDER[(ORDER.indexOf(last.workoutId) + 1) % ORDER.length] : 'A';
  const days = trainedDays(sessions);
  const restSuggested = !days.has(today) && streakEndingOn(days, addDays(today, -1)) >= MAX_STREAK;
  return { workoutId, restSuggested };
}

/** Days from `from` to `to` (inclusive) the user would train following "3 on, 1 off". */
export function planTrainingDays(sessions: Session[], from: string, to: string): string[] {
  const days = trainedDays(sessions);
  let streak = streakEndingOn(days, addDays(from, -1));
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (days.has(d) || streak < MAX_STREAK) {
      out.push(d);
      streak++;
    } else {
      streak = 0;
    }
  }
  return out;
}
