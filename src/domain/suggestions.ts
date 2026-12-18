import type { BodyReading } from './body';
import { MUSCLE_GROUPS, type MuscleGroup, type ShapeGoal, type StructuralChange, type Suggestion, type WorkoutTemplate } from './types';
import { plannedSetsPerGroup } from './volume';

/** Minimum sets per cycle (A+B+C) on each primary group, per goal. */
export const GOAL_TARGETS: Record<ShapeGoal, Partial<Record<MuscleGroup, number>>> = {
  V: { costas: 10, ombro_lateral: 9, ombro_posterior: 7 },
  perna: { quadriceps: 13, posteriores: 12, panturrilha: 8 },
  equilibrado: { peito: 8, costas: 8, ombro_lateral: 8, quadriceps: 8, posteriores: 8, panturrilha: 5 },
  peitoral: {}, // filled in Task 8
  bracos: {},
  gluteo_posterior: {},
};

/** A group can give sets only while it stays at or above its floor. abdomen, lombar, gluteos never donate. */
export const DONOR_FLOORS: Partial<Record<MuscleGroup, number>> = {
  peito: 6, costas: 6, ombro_frontal: 2, ombro_lateral: 4, ombro_posterior: 4,
  biceps: 4, triceps: 4, quadriceps: 6, posteriores: 6, panturrilha: 4,
};

const MAX_MOVES = 3;
const MIN_SETS = 2;
const MAX_SETS = 5;

const LABEL: Record<MuscleGroup, string> = {
  peito: 'peito', costas: 'costas', ombro_frontal: 'ombro frontal', ombro_lateral: 'ombro lateral', ombro_posterior: 'ombro posterior',
  biceps: 'bíceps', triceps: 'tríceps', quadriceps: 'quadríceps', posteriores: 'posteriores', gluteos: 'glúteos',
  panturrilha: 'panturrilha', lombar: 'lombar', abdomen: 'abdômen',
};
const GOAL_LABEL: Record<ShapeGoal, string> = { V: 'Objetivo V', perna: 'Foco em perna', equilibrado: 'Equilibrado',
  peitoral: 'Peitoral', bracos: 'Braços', gluteo_posterior: 'Glúteo e posterior',
};

const READING_NEED: Partial<Record<string, Partial<Record<MuscleGroup, number>>>> = {
  v_stalled: { costas: 2, ombro_lateral: 1 },
  'lagging:braco': { biceps: 1, triceps: 1 },
  'lagging:coxa': { quadriceps: 1, posteriores: 1 },
  'lagging:panturrilha': { panturrilha: 2 },
};

export function proposeSuggestion(workouts: WorkoutTemplate[], goal: ShapeGoal, readings: BodyReading[], now: string): Suggestion | null {
  const planned = plannedSetsPerGroup(workouts);
  const counts = { ...planned };
  const need: Partial<Record<MuscleGroup, number>> = {};
  const why: string[] = [];

  for (const [g, target] of Object.entries(GOAL_TARGETS[goal]) as [MuscleGroup, number][]) {
    const gap = target - planned[g];
    if (gap > 0) {
      need[g] = gap;
      why.push(`${GOAL_LABEL[goal]}: ${LABEL[g]} ${planned[g]} de ${target} séries/ciclo.`);
    }
  }
  for (const r of readings) {
    const extra = READING_NEED[r.kind + (r.group ? `:${r.group}` : '')];
    if (!extra) continue;
    for (const [g, n] of Object.entries(extra) as [MuscleGroup, number][]) need[g] = (need[g] ?? 0) + n;
    why.push(r.text);
  }

  const focus = new Set<MuscleGroup>([...(Object.keys(GOAL_TARGETS[goal]) as MuscleGroup[]), ...(Object.keys(need) as MuscleGroup[])]);
  // exercises in workout order (A, B, C, then position), with live set counts
  const exs = workouts.flatMap((w) => w.exercises.map((e) => ({ workoutId: w.id, id: e.id, group: e.groups[0], sets: e.sets })));
  const delta = new Map<string, number>();
  const order = (g: MuscleGroup) => MUSCLE_GROUPS.indexOf(g);

  for (let moves = 0; moves < MAX_MOVES; ) {
    const needy = (Object.keys(need) as MuscleGroup[]).filter((g) => (need[g] ?? 0) > 0).sort((a, b) => need[b]! - need[a]! || order(a) - order(b));
    if (needy.length === 0) break;
    const g = needy[0];
    const receivers = exs.filter((e) => e.group === g && e.sets < MAX_SETS).sort((a, b) => a.sets - b.sets);
    if (receivers.length === 0) {
      need[g] = 0;
      continue;
    }
    const donorGroups = (Object.entries(DONOR_FLOORS) as [MuscleGroup, number][])
      .filter(([dg, floor]) => !focus.has(dg) && counts[dg] - floor > 0 && exs.some((e) => e.group === dg && e.sets > MIN_SETS))
      .sort(([a, fa], [b, fb]) => counts[b] - fb - (counts[a] - fa) || order(a) - order(b));
    if (donorGroups.length === 0) break;
    const dg = donorGroups[0][0];
    const donor = exs.filter((e) => e.group === dg && e.sets > MIN_SETS).sort((a, b) => b.sets - a.sets)[0];
    const receiver = receivers[0];
    donor.sets--;
    receiver.sets++;
    counts[dg]--;
    counts[g]++;
    need[g]!--;
    delta.set(donor.id, (delta.get(donor.id) ?? 0) - 1);
    delta.set(receiver.id, (delta.get(receiver.id) ?? 0) + 1);
    moves++;
  }

  const changes: StructuralChange[] = exs
    .filter((e) => (delta.get(e.id) ?? 0) !== 0)
    .map((e) => ({ workoutId: e.workoutId, exerciseId: e.id, deltaSets: delta.get(e.id)! }));
  if (changes.length === 0) return null;

  const byGroup = new Map<MuscleGroup, number>();
  for (const c of changes) {
    const g = exs.find((e) => e.id === c.exerciseId)!.group;
    byGroup.set(g, (byGroup.get(g) ?? 0) + c.deltaSets);
  }
  const summary = [...byGroup.entries()]
    .sort(([, a], [, b]) => b - a)
    .map(([g, d]) => `${d > 0 ? '+' : '−'}${Math.abs(d)} em ${LABEL[g]}`)
    .join(', ');
  return { id: `sug-${now}`, createdAt: now, reason: `${why.join(' ')} → ${summary}.`, changes, status: 'pending' };
}

export function applySuggestion(workouts: WorkoutTemplate[], s: Suggestion): WorkoutTemplate[] {
  const out: WorkoutTemplate[] = structuredClone(workouts);
  for (const c of s.changes) {
    const ex = out.find((w) => w.id === c.workoutId)?.exercises.find((e) => e.id === c.exerciseId);
    if (ex) ex.sets = Math.max(1, ex.sets + c.deltaSets);
  }
  return out;
}
