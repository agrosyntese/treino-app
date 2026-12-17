import { useState } from 'preact/hooks';
import { parseDecimal } from '../../domain/numbers';
import type { ExerciseTemplate, SetLog } from '../../domain/types';
import { toInput } from '../screens/sessionLogic';

export interface SetValues { weightKg: number | null; reps: number | null; seconds?: number; }

interface Props {
  ex: ExerciseTemplate;
  setIndex: number;
  defaultWeight: number | null;
  defaultReps: number | null;
  logged?: SetLog;
  onConfirm: (v: SetValues) => void;
}

export function SetRow({ ex, setIndex, defaultWeight, defaultReps, logged, onConfirm }: Props) {
  const n = setIndex + 1;
  const [w, setW] = useState(toInput(logged ? logged.weightKg : defaultWeight));
  const [r, setR] = useState(toInput(logged ? (ex.kind === 'timed' ? logged.seconds : logged.reps) : ex.kind === 'timed' ? ex.seconds : defaultReps));
  const timed = ex.kind === 'timed';
  const repsLabel = timed ? 'Segundos' : 'Reps';

  const confirm = () => {
    const value = parseDecimal(r);
    const weightKg = timed ? null : parseDecimal(w);
    onConfirm(timed ? { weightKg, reps: null, seconds: value ?? undefined } : { weightKg, reps: value === null ? null : Math.round(value) });
  };

  return (
    <div class={logged ? 'set-row done' : 'set-row'}>
      <span class="set-n">{n}</span>
      {!timed && (
        <label class="field">
          <input
            id={`w-${ex.id}-${setIndex}`}
            aria-label={`Peso ${ex.name} série ${n}`}
            inputMode="decimal"
            placeholder={ex.kind === 'bodyweight' ? '+kg' : 'kg'}
            value={w}
            onInput={(e) => setW((e.target as HTMLInputElement).value)}
          />
          <span>kg</span>
        </label>
      )}
      <label class="field">
        <input
          id={`r-${ex.id}-${setIndex}`}
          aria-label={`${repsLabel} ${ex.name} série ${n}`}
          inputMode="numeric"
          placeholder={ex.repMin === null && !timed ? 'falha' : ''}
          value={r}
          onInput={(e) => setR((e.target as HTMLInputElement).value)}
        />
        <span>{timed ? 's' : 'reps'}</span>
      </label>
      <button type="button" class="confirm" aria-label={`Confirmar ${ex.name} série ${n}`} onClick={confirm}>
        {logged ? '✓' : '○'}
      </button>
    </div>
  );
}
