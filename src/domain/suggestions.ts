import type { BodyReading } from './body';
import { MUSCLE_GROUPS, type MuscleGroup, type ShapeGoal, type StructuralChange, type Suggestion, type WorkoutTemplate } from './types';
import { trainingDaysPerWeek } from './rotation';
import { plannedSetsPerGroup, weeklySetsPerGroup } from './volume';

/** Minimum weekly sets on each primary group, per goal (each at most 20). */
export const GOAL_TARGETS: Record<ShapeGoal, Partial<Record<MuscleGroup, number>>> = {
  V: { costas: 18, ombro_lateral: 16, ombro_posterior: 12 },
  perna: { quadriceps: 20, posteriores: 20, panturrilha: 14 },
  equilibrado: { peito: 14, costas: 14, ombro_lateral: 14, quadriceps: 14, posteriores: 14, panturrilha: 9 },
  peitoral: { peito: 20, triceps: 12 },
  bracos: { biceps: 20, triceps: 20 },
  gluteo_posterior: { gluteos: 20, posteriores: 20 },
};

/** A typical exercise to add when a target group has no exercise with it as the primary group. */
export const FOCUS_EXAMPLES: Partial<Record<MuscleGroup, string>> = {
  gluteos: 'Elevação pélvica', biceps: 'Rosca direta', triceps: 'Tríceps testa', peito: 'Supino reto', costas: 'Remada curvada',
  quadriceps: 'Cadeira extensora', posteriores: 'Mesa flexora', panturrilha: 'Panturrilha em pé',
  ombro_lateral: 'Elevação lateral', ombro_posterior: 'Crucifixo inverso',
};

export function missingFocus(workouts: WorkoutTemplate[], goal: ShapeGoal): { group: MuscleGroup; example: string }[] {
  const primary = new Set(workouts.flatMap((w) => w.exercises.map((e) => e.groups[0])));
  return (Object.keys(GOAL_TARGETS[goal]) as MuscleGroup[])
    .filter((g) => !primary.has(g) && FOCUS_EXAMPLES[g])
    .map((g) => ({ group: g, example: FOCUS_EXAMPLES[g]! }));
}

/** A group can give sets only while it stays at or above its floor. abdomen, lombar, gluteos never donate. */
export const DONOR_FLOORS: Partial<Record<MuscleGroup, number>> = {
  peito: 6, costas: 6, ombro_frontal: 2, ombro_lateral: 4, ombro_posterior: 4,
  biceps: 4, triceps: 4, quadriceps: 6, posteriores: 6, panturrilha: 4,
};

const MAX_MOVES = 3;
const MIN_SETS = 2;
const MAX_SETS = 5;

export const LABEL: Record<MuscleGroup, string> = {
  peito: 'peito', costas: 'costas', ombro_frontal: 'ombro frontal', ombro_lateral: 'ombro lateral', ombro_posterior: 'ombro posterior',
  biceps: 'bíceps', triceps: 'tríceps', quadriceps: 'quadríceps', posteriores: 'posteriores', gluteos: 'glúteos',
  panturrilha: 'panturrilha', lombar: 'lombar', abdomen: 'abdômen',
};
export const GOAL_LABEL: Record<ShapeGoal, string> = { V: 'Shape em V', perna: 'Foco em perna', equilibrado: 'Equilibrado',
  peitoral: 'Peitoral', bracos: 'Braços', gluteo_posterior: 'Glúteo e posterior',
};

const READING_NEED: Partial<Record<string, Partial<Record<MuscleGroup, number>>>> = {
  v_stalled: { costas: 2, ombro_lateral: 1 },
  'lagging:braco': { biceps: 1, triceps: 1 },
  'lagging:coxa': { quadriceps: 1, posteriores: 1 },
  'lagging:panturrilha': { panturrilha: 2 },
};

export function proposeSuggestion(workouts: WorkoutTemplate[], goal: ShapeGoal, readings: BodyReading[], now: string, daysInRow = 3): Suggestion | null {
  if (workouts.length === 0) return null;
  const planned = weeklySetsPerGroup(workouts, daysInRow);
  const counts = plannedSetsPerGroup(workouts); // per-cycle primary sets, for the donor floors
  const freq = trainingDaysPerWeek(daysInRow) / workouts.length; // times each workout runs per week
  const fmt = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
    const need: Partial<Record<MuscleGroup, number>> = {};
  const why: string[] = [];

  for (const [g, target] of Object.entries(GOAL_TARGETS[goal]) as [MuscleGroup, number][]) {
    const gap = target - planned[g];
    if (gap > 0) {
      need[g] = Math.ceil(gap / freq);
      why.push(`${GOAL_LABEL[goal]}: ${LABEL[g]} ${fmt(planned[g])} de ${target} séries/semana.`);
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
