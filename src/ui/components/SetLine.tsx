import type { ExerciseTemplate, SetLog } from '../../domain/types';
import { toInput } from '../screens/sessionLogic';

interface Props {
  ex: ExerciseTemplate;
  setIndex: number;
  logged?: SetLog;
  /** what the set is expected to be (shown dimmed on an upcoming line) */
  predictedWeight?: number | null;
  predictedReps?: number | null;
  onSelect: () => void;
}

/** What a confirmed set shows: "40 kg × 6", "12 reps" (no weight) or "60 s". */
function valueText(ex: ExerciseTemplate, weightKg: number | null | undefined, reps: number | null | undefined, seconds: number | undefined): string {
  if (ex.kind === 'timed') return `${seconds ?? '–'} s`;
  const r = reps ?? '–';
  return weightKg === null || weightKg === undefined ? `${r} reps` : `${toInput(weightKg)} kg × ${r}`;
}

/** A set that is not in focus: done (tap to correct) or upcoming (tap to jump to it). */
export function SetLine({ ex, setIndex, logged, predictedWeight, predictedReps, onSelect }: Props) {
  const n = setIndex + 1;
  return logged ? (
    <button type="button" class="set-line done" aria-label={`Corrigir ${ex.name} série ${n}`} onClick={onSelect}>
      {`${n} · ${valueText(ex, logged.weightKg, logged.reps, logged.seconds)} ✓`}
    </button>
  ) : (
    <button type="button" class="set-line next" aria-label={`Ir para ${ex.name} série ${n}`} onClick={onSelect}>
      {`${n} · ${valueText(ex, predictedWeight, predictedReps, ex.seconds)}`}
    </button>
  );
}
