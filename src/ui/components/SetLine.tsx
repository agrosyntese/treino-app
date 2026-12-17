import type { ExerciseTemplate, SetLog } from '../../domain/types';
import { toInput } from '../screens/sessionLogic';

interface Props {
  ex: ExerciseTemplate;
  setIndex: number;
  logged?: SetLog;
  onSelect: () => void;
}

/** What a confirmed set shows: "40 kg × 6", "12 reps" (no weight) or "60 s". */
function doneText(ex: ExerciseTemplate, l: SetLog): string {
  if (ex.kind === 'timed') return `${l.seconds ?? '–'} s`;
  const reps = l.reps ?? '–';
  return l.weightKg === null ? `${reps} reps` : `${toInput(l.weightKg)} kg × ${reps}`;
}

/** A set that is not in focus: done (tap to correct) or upcoming (tap to jump to it). */
export function SetLine({ ex, setIndex, logged, onSelect }: Props) {
  const n = setIndex + 1;
  return logged ? (
    <button type="button" class="set-line done" aria-label={`Corrigir ${ex.name} série ${n}`} onClick={onSelect}>
      {`${n} · ${doneText(ex, logged)} ✓`}
    </button>
  ) : (
    <button type="button" class="set-line next" aria-label={`Ir para ${ex.name} série ${n}`} onClick={onSelect}>
      {`${n} · a fazer`}
    </button>
  );
}
