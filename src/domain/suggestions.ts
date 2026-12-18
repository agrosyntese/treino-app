import type { BodyReading } from './body';
import { MUSCLE_GROUPS, type MuscleGroup, type ShapeGoal, type StructuralChange, type Suggestion, type WorkoutTemplate } from './types';
import { trainingDaysPerWeek } from './rotation';
import { plannedSetsPerGroup, weeklySetsPerGroup } from './volume';
import { BALANCE_MIN_RATIO, HEAVY_ABOVE, LIGHT_BELOW, VERDICT_GROUPS, balance, verdict } from './analysis';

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

export const missingFocusText = (group: MuscleGroup, example: string) =>
  `Nenhum exercício com ${LABEL[group]} como foco nos seus treinos. Para crescer isso, adicione um em Meus treinos (ex.: ${example}).`;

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

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fmt = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
/** Times each workout runs per week. */
const workoutFreq = (workouts: WorkoutTemplate[], daysInRow: number) => trainingDaysPerWeek(daysInRow) / workouts.length;

export function proposeSuggestion(workouts: WorkoutTemplate[], goal: ShapeGoal, readings: BodyReading[], now: string, daysInRow = 3): Suggestion | null {
  if (workouts.length === 0) return null;
  const planned = weeklySetsPerGroup(workouts, daysInRow);
  const freq = workoutFreq(workouts, daysInRow);
  const need: Partial<Record<MuscleGroup, number>> = {};
  const why: string[] = [];

  for (const [g, target] of Object.entries(GOAL_TARGETS[goal]) as [MuscleGroup, number][]) {
    const gap = target - planned[g];
    need[g] = gap > 0 ? Math.ceil(gap / freq) : 0; // listed even when met, so no goal group donates
    if (gap > 0) {
      why.push(`${GOAL_LABEL[goal]}: ${LABEL[g]} ${fmt(planned[g])} de ${target} séries/semana.`);
    }
  }
  for (const r of readings) {
    const extra = READING_NEED[r.kind + (r.group ? `:${r.group}` : '')];
    if (!extra) continue;
    for (const [g, n] of Object.entries(extra) as [MuscleGroup, number][]) need[g] = (need[g] ?? 0) + n;
    why.push(r.text);
  }
  return redistribute(workouts, need, [], why, now);
}

/**
 * Moves sets, one at a time, into the groups of `need` (sets per cycle), at most MAX_MOVES, keeping
 * each exercise within MIN_SETS..MAX_SETS and each donor group at or above its DONOR_FLOORS entry.
 * Every group listed in `need`, even at 0, never donates. `preferredDonors` give first, in order;
 * then the group with the biggest surplus over its floor. Null when nothing can move.
 */
export function redistribute(
  workouts: WorkoutTemplate[],
  needIn: Partial<Record<MuscleGroup, number>>,
  preferredDonors: MuscleGroup[],
  why: string[],
  now: string,
): Suggestion | null {
  const need = { ...needIn };
  const counts = plannedSetsPerGroup(workouts); // per-cycle primary sets, for the donor floors
  const focus = new Set(Object.keys(need) as MuscleGroup[]);
  // exercises in workout order (A, B, C, then position), with live set counts
  const exs = workouts.flatMap((w) => w.exercises.map((e) => ({ workoutId: w.id, id: e.id, group: e.groups[0], sets: e.sets })));
  const delta = new Map<string, number>();
  const order = (g: MuscleGroup) => MUSCLE_GROUPS.indexOf(g);
  const rank = (g: MuscleGroup) => (preferredDonors.includes(g) ? preferredDonors.indexOf(g) : preferredDonors.length);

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
      .sort(([a, fa], [b, fb]) => rank(a) - rank(b) || counts[b] - fb - (counts[a] - fa) || order(a) - order(b));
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

/** One finding of the training analysis to fix: a light or heavy group, or an unbalanced pair. */
export type AdjustFocus = { kind: 'leve' | 'pesado'; group: MuscleGroup } | { kind: 'balance'; weak: MuscleGroup; strong: MuscleGroup };

const LIMITS_REASON = 'Os exercícios já estão no limite de 2 a 5 séries.';

/**
 * Análise → Sugerir ajuste: the same set mover as the goal suggestions, aimed at one finding.
 * leve: the group receives up to 10/week. pesado: the group gives sets away down to 20/week,
 * to the lightest groups below 20. balance: the weak side receives up to 70% of the strong
 * side, which donates first. No snooze here: the user asked. When nothing moves, `reason` says why.
 */
export function proposeAdjustment(
  workouts: WorkoutTemplate[],
  focus: AdjustFocus,
  daysInRow: number,
  now: string,
): { suggestion: Suggestion | null; reason?: string } {
  const weekly = weeklySetsPerGroup(workouts, daysInRow);
  const primary = (g: MuscleGroup) => workouts.flatMap((w) => w.exercises).filter((e) => e.groups[0] === g);
  const receiver = focus.kind === 'leve' ? focus.group : focus.kind === 'balance' ? focus.weak : null;
  if (receiver && primary(receiver).length === 0) {
    const example = FOCUS_EXAMPLES[receiver];
    return { suggestion: null, reason: example ? missingFocusText(receiver, example) : LIMITS_REASON };
  }

  const freq = workoutFreq(workouts, daysInRow);
  const need: Partial<Record<MuscleGroup, number>> = {};
  let donors: MuscleGroup[] = [];
  let why: string;
  if (focus.kind === 'balance') {
    const { weak, strong } = focus;
    const warning = balance(weekly).find((b) => b.weak === weak && b.strong === strong);
    if (!warning) return { suggestion: null };
    let n = 1; // sets moved from strong to weak until weak has 70% of strong
    while (weekly[weak] + n * freq < BALANCE_MIN_RATIO * (weekly[strong] - n * freq)) n++;
    need[weak] = n;
    donors = [strong];
    why = `Equilíbrio: ${LABEL[weak]} recebe ${warning.pct}% do trabalho de ${LABEL[strong]} (mínimo ${Math.round(BALANCE_MIN_RATIO * 100)}%).`;
  } else if (focus.kind === 'leve') {
    const g = focus.group;
    if (verdict(weekly[g]) !== 'leve') return { suggestion: null };
    need[g] = Math.ceil((LIGHT_BELOW - weekly[g]) / freq);
    why = `Análise: ${LABEL[g]} leve (${fmt(weekly[g])} séries/semana, mínimo ${LIGHT_BELOW}).`;
  } else {
    const g = focus.group;
    if (verdict(weekly[g]) !== 'pesado') return { suggestion: null };
    const floor = DONOR_FLOORS[g];
    if (floor === undefined) return { suggestion: null, reason: `${capitalize(LABEL[g])} não perde séries automaticamente: reduza manualmente em Meus treinos se quiser.` };
    // what g can give without breaking its floor or an exercise's minimum, so no other group donates in its place
    const spare = floor === undefined ? 0
      : Math.min(plannedSetsPerGroup(workouts)[g] - floor, primary(g).reduce((n, e) => n + Math.max(0, e.sets - MIN_SETS), 0));
    let left = Math.min(MAX_MOVES, Math.ceil((weekly[g] - HEAVY_ABOVE) / freq), spare);
    const lightest = VERDICT_GROUPS.filter((r) => r !== g && weekly[r] < HEAVY_ABOVE)
      .sort((a, b) => weekly[a] - weekly[b] || MUSCLE_GROUPS.indexOf(a) - MUSCLE_GROUPS.indexOf(b));
    for (const r of lightest) {
      if (left <= 0) break;
      const room = Math.min(
        primary(r).reduce((n, e) => n + Math.max(0, MAX_SETS - e.sets), 0),
        Math.floor((HEAVY_ABOVE - weekly[r]) / freq), // the receiver stays at or under 20
      );
      const n = Math.min(left, room);
      if (n > 0) {
        need[r] = n;
        left -= n;
      }
    }
    donors = [g];
    why = `Análise: ${LABEL[g]} pesado (${fmt(weekly[g])} séries/semana, máximo ${HEAVY_ABOVE}).`;
  }

  const suggestion = redistribute(workouts, need, donors, [why], now);
  if (suggestion) return { suggestion };
  // a light group whose exercises are all at the cap can only grow with a new exercise
  const example = focus.kind === 'leve' ? FOCUS_EXAMPLES[focus.group] : undefined;
  if (focus.kind === 'leve' && example && primary(focus.group).every((e) => e.sets >= MAX_SETS)) {
    return { suggestion: null, reason: `${capitalize(LABEL[focus.group])}: os exercícios já estão no máximo de ${MAX_SETS} séries. Para crescer isso, adicione outro em Meus treinos (ex.: ${example}).` };
  }
  return { suggestion: null, reason: LIMITS_REASON };
}

export function applySuggestion(workouts: WorkoutTemplate[], s: Suggestion): WorkoutTemplate[] {
  const out: WorkoutTemplate[] = structuredClone(workouts);
  for (const c of s.changes) {
    const ex = out.find((w) => w.id === c.workoutId)?.exercises.find((e) => e.id === c.exerciseId);
    if (ex) ex.sets = Math.max(1, ex.sets + c.deltaSets);
  }
  return out;
}
