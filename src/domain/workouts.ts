import type { Profile, Session, WorkoutId, WorkoutTemplate } from './types';

export const MAX_WORKOUTS = 6;

const LETTERS = 'ABCDEF';

/** "PUSH" → "Push"; names the user typed in their own case stay as they are. */
export const prettyName = (name: string) =>
  name === name.toUpperCase() ? name.charAt(0) + name.slice(1).toLowerCase() : name;

/** Displayed letter: 'A'… by position in the list, null if the id is missing. */
export function workoutLetter(workouts: WorkoutTemplate[], id: WorkoutId): string | null {
  const i = workouts.findIndex((w) => w.id === id);
  return i < 0 ? null : (LETTERS[i] ?? String(i + 1));
}

/** Letter shown for a session: the one saved when it started, else the current one, else the raw id. */
export function sessionLetter(s: Session, workouts: WorkoutTemplate[]): string {
  return s.workoutLetter ?? workoutLetter(workouts, s.workoutId) ?? s.workoutId;
}

/** "B · Pull": from the snapshot, else the current letter and name, else "Treino <id>". */
export function sessionLabel(s: Session, workouts: WorkoutTemplate[]): string {
  if (s.workoutLetter && s.workoutName) return `${s.workoutLetter} · ${s.workoutName}`;
  const w = workouts.find((x) => x.id === s.workoutId);
  const letter = workoutLetter(workouts, s.workoutId);
  return w && letter ? `${letter} · ${prettyName(w.name)}` : `Treino ${s.workoutId}`;
}

export function trainDaysInRow(p: Profile): number {
  return p.trainDaysInRow ?? 3;
}
