import { addDays } from './dates';
import { trainingDaysPerWeek } from './rotation';
import { MUSCLE_GROUPS, type MuscleGroup, type Session, type SetLog, type WorkoutTemplate } from './types';

const zero = (): Record<MuscleGroup, number> => Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, 0])) as Record<MuscleGroup, number>;

export function tonnage(sets: SetLog[]): number {
  return sets.reduce(
    (n, s) => n + (s.weightKg ?? 0) * (s.reps ?? 0) + (s.extras ?? []).reduce((m, x) => m + (x.weightKg ?? 0) * x.reps, 0),
    0,
  );
}

export const sessionTonnage = (s: Session): number => tonnage(s.sets);

export function weeklyTonnage(sessions: Session[], weekStart: string): number {
  const end = addDays(weekStart, 6);
  return sessions.filter((s) => s.endedAt && s.date >= weekStart && s.date <= end).reduce((n, s) => n + sessionTonnage(s), 0);
}

/** Sets per cycle (A+B+C once), counted on each exercise's primary group. */
export function plannedSetsPerGroup(workouts: WorkoutTemplate[]): Record<MuscleGroup, number> {
  const r = zero();
  for (const w of workouts) for (const e of w.exercises) r[e.groups[0]] += e.sets;
  return r;
}

/**
 * Weekly sets per group: primary group counts 1 per set, each secondary 0.5,
 * times how often each workout runs per week (trainingDaysPerWeek / workouts).
 * Empty workouts count in N.
 */
export function weeklySetsPerGroup(workouts: WorkoutTemplate[], daysInRow: number): Record<MuscleGroup, number> {
  const r = zero();
  if (workouts.length === 0) return r;
  const freq = trainingDaysPerWeek(daysInRow) / workouts.length;
  for (const w of workouts) {
    for (const e of w.exercises) {
      e.groups.forEach((g, i) => { r[g] += e.sets * (i === 0 ? 1 : 0.5) * freq; });
    }
  }
  return r;
}

export const groupLabel = (g: MuscleGroup) => g.replace('_', ' ');

/** "ombro frontal 2 · peito 1": non-zero groups, most sets first. */
export function groupSummary(r: Record<MuscleGroup, number>): { group: MuscleGroup; sets: number }[] {
  return MUSCLE_GROUPS.filter((g) => r[g] > 0)
    .map((g) => ({ group: g, sets: r[g] }))
    .sort((a, b) => b.sets - a.sets);
}

export function doneSetsPerGroup(sessions: Session[], workouts: WorkoutTemplate[], from: string, to: string): Record<MuscleGroup, number> {
  const primary = new Map(workouts.flatMap((w) => w.exercises.map((e) => [e.id, e.groups[0]] as const)));
  const r = zero();
  for (const s of sessions) {
    if (s.date < from || s.date > to) continue;
    for (const set of s.sets) {
      const g = primary.get(set.exerciseId);
      if (g) r[g] += 1;
    }
  }
  return r;
}
