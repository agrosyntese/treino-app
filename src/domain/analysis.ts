import { addDays } from './dates';
import { formatNumber } from './numbers';
import { MUSCLE_GROUPS, type ExerciseTemplate, type MuscleGroup, type Session, type SetLog, type WorkoutTemplate } from './types';

export type Verdict = 'leve' | 'adequado' | 'pesado';

/** Groups judged on weekly sets (the front/rear delts split and lower back/abs are not). */
export const VERDICT_GROUPS: MuscleGroup[] = [
  'peito', 'costas', 'ombro_lateral', 'ombro_posterior', 'biceps', 'triceps', 'quadriceps', 'posteriores', 'gluteos', 'panturrilha',
];

export const LIGHT_BELOW = 10;
export const HEAVY_ABOVE = 20;
export const LONG_WORKOUT_MIN = 75;
export const BALANCE_MIN_RATIO = 0.7;

/** Group names as shown to the user (with accents). */
export const LABEL: Record<MuscleGroup, string> = {
  peito: 'peito', costas: 'costas', ombro_frontal: 'ombro frontal', ombro_lateral: 'ombro lateral', ombro_posterior: 'ombro posterior',
  biceps: 'bíceps', triceps: 'tríceps', quadriceps: 'quadríceps', posteriores: 'posteriores', gluteos: 'glúteos',
  panturrilha: 'panturrilha', lombar: 'lombar', abdomen: 'abdômen',
};

export function verdict(weeklySets: number): Verdict {
  if (weeklySets < LIGHT_BELOW) return 'leve';
  if (weeklySets > HEAVY_ABOVE) return 'pesado';
  return 'adequado';
}

export interface BalanceWarning { weak: MuscleGroup; strong: MuscleGroup; pct: number }

const PAIRS: [MuscleGroup, MuscleGroup][] = [['peito', 'costas'], ['quadriceps', 'posteriores']];

export function balance(weekly: Record<MuscleGroup, number>): BalanceWarning[] {
  const out: BalanceWarning[] = [];
  for (const [a, b] of PAIRS) {
    const [weak, strong] = weekly[a] <= weekly[b] ? [a, b] : [b, a];
    if (weekly[strong] > 0 && weekly[weak] < weekly[strong] * BALANCE_MIN_RATIO) {
      out.push({ weak, strong, pct: Math.round((weekly[weak] / weekly[strong]) * 100) });
    }
  }
  return out;
}

export type Trend = 'subindo' | 'parado';

/** Orders two sets of one exercise: positive when `a` is better than `b`. */
function compareSets(kind: ExerciseTemplate['kind'], a: SetLog, b: SetLog): number {
  if (kind === 'timed') return (a.seconds ?? 0) - (b.seconds ?? 0);
  if (kind === 'bodyweight') return (a.reps ?? 0) - (b.reps ?? 0);
  return (a.weightKg ?? 0) - (b.weightKg ?? 0) || (a.reps ?? 0) - (b.reps ?? 0);
}

export function loadTrends(workouts: WorkoutTemplate[], sessions: Session[]): { exerciseId: string; name: string; trend: Trend }[] {
  const finished = sessions
    .filter((s) => s.endedAt)
    .sort((a, b) => (a.date === b.date ? a.startedAt.localeCompare(b.startedAt) : a.date.localeCompare(b.date)));
  const seen = new Set<string>();
  const out: { exerciseId: string; name: string; trend: Trend }[] = [];
  for (const e of workouts.flatMap((w) => w.exercises)) {
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    const bests: SetLog[] = [];
    for (const s of finished) {
      const mine = s.sets.filter((x) => x.exerciseId === e.id);
      if (mine.length > 0) bests.push(mine.reduce((best, x) => (compareSets(e.kind, x, best) > 0 ? x : best)));
    }
    if (bests.length < 3) continue;
    const [first, ...later] = bests.slice(-3);
    out.push({ exerciseId: e.id, name: e.name, trend: later.some((b) => compareSets(e.kind, b, first) > 0) ? 'subindo' : 'parado' });
  }
  return out;
}

/** Sets logged in the 7 days ending today, primary group 1, each secondary 0.5. */
export function doneWeeklySets(sessions: Session[], workouts: WorkoutTemplate[], today: string): Record<MuscleGroup, number> {
  const r = Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, 0])) as Record<MuscleGroup, number>;
  const groups = new Map(workouts.flatMap((w) => w.exercises.map((e) => [e.id, e.groups] as const)));
  const from = addDays(today, -6);
  for (const s of sessions) {
    if (s.date < from || s.date > today) continue;
    for (const set of s.sets) groups.get(set.exerciseId)?.forEach((g, i) => { r[g] += i === 0 ? 1 : 0.5; });
  }
  return r;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fmt = (n: number) => formatNumber(n, Number.isInteger(n) ? 0 : 1);

export function analysisSummary(input: {
  weekly: Record<MuscleGroup, number>;
  minutes: { letter: string; minutes: number }[];
  stalled: number;
  cutActive: boolean;
}): string[] {
  const out: string[] = [];

  let worst: { group: MuscleGroup; v: Verdict; gap: number } | null = null;
  for (const g of VERDICT_GROUPS) {
    const v = verdict(input.weekly[g]);
    if (v === 'adequado') continue;
    const gap = v === 'leve' ? LIGHT_BELOW - input.weekly[g] : input.weekly[g] - HEAVY_ABOVE;
    if (!worst || gap > worst.gap) worst = { group: g, v, gap };
  }
  if (worst) out.push(`${capitalize(LABEL[worst.group])} ${worst.v} (${fmt(input.weekly[worst.group])}/semana)`);

  const longest = input.minutes.reduce<{ letter: string; minutes: number } | null>((m, x) => (!m || x.minutes > m.minutes ? x : m), null);
  if (longest && longest.minutes > LONG_WORKOUT_MIN) out.push(`Treino ${longest.letter} longo (~${Math.round(longest.minutes)} min)`);

  if (!input.cutActive && input.stalled > 0) out.push(`${input.stalled} ${input.stalled === 1 ? 'exercício parado' : 'exercícios parados'}`);

  // the most unbalanced pair, so the summary is never empty while Equilíbrio warns
  const pair = balance(input.weekly).sort((x, y) => x.pct - y.pct)[0];
  if (pair) out.push(`${capitalize(LABEL[pair.weak])} com ${pair.pct}% do trabalho de ${LABEL[pair.strong]} (mínimo ${Math.round(BALANCE_MIN_RATIO * 100)}%)`);

  return out.slice(0, 3);
}
