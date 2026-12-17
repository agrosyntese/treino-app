import type { Session, SetLog, WorkoutId } from '../src/domain/types';

let n = 0;
export function mkSession(workoutId: WorkoutId, date: string, opts: Partial<Session> = {}): Session {
  n++;
  return {
    id: `s${n}`,
    workoutId,
    date,
    startedAt: `${date}T18:00:00`,
    endedAt: `${date}T19:00:00`,
    bodyWeightKg: 88,
    sets: [],
    ...opts,
  };
}

/** sets for one exercise: [weight, reps][] */
export function mkSets(exerciseId: string, rows: [number | null, number | null][]): SetLog[] {
  return rows.map(([weightKg, reps], setIndex) => ({ exerciseId, setIndex, weightKg, reps, doneAt: '2026-12-01T18:00:00' }));
}
