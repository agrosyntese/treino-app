import { formatNumber } from './numbers';
import type { ExerciseTemplate, Session, SetLog } from './types';

export type LoadReason = 'first' | 'up' | 'hold' | 'down' | 'bodyweight';
export interface LoadSuggestion {
  weightKg: number | null;
  targetReps: number | null;
  reason: LoadReason;
  message: string;
  last?: { weightKg: number | null; reps: (number | null)[] };
}

const kg = (n: number) => `${formatNumber(n, n % 1 === 0 ? 0 : 1)} kg`;

/** Working sets of `ex` in a session (extras ignored), ordered by set index. */
function workingSets(s: Session, ex: ExerciseTemplate): SetLog[] {
  return s.sets
    .filter((x) => x.exerciseId === ex.id && x.setIndex < ex.sets)
    .sort((a, b) => a.setIndex - b.setIndex);
}

function belowMin(sets: SetLog[], repMin: number): boolean {
  return sets.some((x) => (x.reps ?? 0) < repMin);
}

export function suggestLoad(ex: ExerciseTemplate, history: Session[]): LoadSuggestion {
  const recent = history
    .filter((s) => s.endedAt && s.sets.some((x) => x.exerciseId === ex.id))
    .sort((a, b) => (b.date + b.startedAt).localeCompare(a.date + a.startedAt))
    .slice(0, 2);

  if (recent.length === 0) {
    return { weightKg: null, targetReps: null, reason: 'first', message: 'Primeira vez: escolha a carga' };
  }

  const lastSets = workingSets(recent[0], ex);
  const lastWeight = lastSets.length ? lastSets[lastSets.length - 1].weightKg : null;
  const last = { weightKg: lastWeight, reps: lastSets.map((x) => x.reps) };

  if (ex.kind !== 'weighted' || ex.repMax === null || ex.repMin === null) {
    const best = Math.max(0, ...lastSets.map((x) => x.reps ?? 0));
    return { weightKg: lastWeight, targetReps: best || null, reason: 'bodyweight', message: `Bata ${best} reps ou mais`, last };
  }

  const { repMin, repMax, incrementKg: inc } = ex;
  const sameWeight = lastSets.every((x) => x.weightKg === lastWeight);
  const allTop = lastSets.length >= ex.sets && sameWeight && lastSets.every((x) => (x.reps ?? 0) >= repMax);

  if (allTop && lastWeight !== null) {
    return {
      weightKg: lastWeight + inc, targetReps: repMin, reason: 'up', last,
      message: `↑ +${kg(inc)}: fechou ${repMax} reps em todas as séries`,
    };
  }

  const twoBad = recent.length === 2 && recent.every((s) => belowMin(workingSets(s, ex), repMin));
  if (twoBad && lastWeight !== null) {
    const rounded = Math.round((lastWeight * 0.9) / inc) * inc;
    const weightKg = Math.max(0, Math.min(rounded, lastWeight - inc));
    return {
      weightKg, targetReps: repMin, reason: 'down', last,
      message: `↓ ${kg(weightKg)}: ficou abaixo de ${repMin} reps em 2 treinos seguidos`,
    };
  }

  const minDone = Math.min(...lastSets.map((x) => x.reps ?? 0));
  const targetReps = Math.min(repMax, Math.max(repMin, minDone + 1));
  return {
    weightKg: lastWeight, targetReps, reason: 'hold', last,
    message: lastWeight === null ? 'Mantenha a carga' : `Mantém ${kg(lastWeight)}: busque ${targetReps} reps em todas as séries`,
  };
}
