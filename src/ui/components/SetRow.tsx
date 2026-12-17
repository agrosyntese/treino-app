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

  const wStep = ex.incrementKg > 0 ? ex.incrementKg : 1;
  const rStep = timed ? 5 : 1;
  const unit = timed ? 'segundos' : 'reps';
  /** Adds delta to a typed value; never below 0; an empty field stays empty on "−". */
  const step = (s: string, delta: number) => {
    if (s.trim() === '' && delta < 0) return s;
    const next = Math.max(0, Math.round(((parseDecimal(s) ?? 0) + delta) * 100) / 100);
    return toInput(next);
  };

  const confirm = () => {
    const value = parseDecimal(r);
    const weightKg = timed ? null : parseDecimal(w);
    onConfirm(timed ? { weightKg, reps: null, seconds: value ?? undefined } : { weightKg, reps: value === null ? null : Math.round(value) });
  };

  return (
    <div class={`set-row${timed ? ' timed' : ''}${logged ? ' done' : ''}`}>
      <span class="set-n">{n}</span>
      {!timed && (
        <div class="stepper">
          <button type="button" class="step" aria-label={`Diminuir peso ${ex.name} série ${n}`} onClick={() => setW(step(w, -wStep))}>−</button>
          <input
            id={`w-${ex.id}-${setIndex}`}
            aria-label={`Peso ${ex.name} série ${n}`}
            inputMode="decimal"
            placeholder={ex.kind === 'bodyweight' ? '+kg' : 'kg'}
            value={w}
            onInput={(e) => setW((e.target as HTMLInputElement).value)}
          />
          <button type="button" class="step" aria-label={`Aumentar peso ${ex.name} série ${n}`} onClick={() => setW(step(w, wStep))}>+</button>
        </div>
      )}
      <div class="stepper">
        <button type="button" class="step" aria-label={`Diminuir ${unit} ${ex.name} série ${n}`} onClick={() => setR(step(r, -rStep))}>−</button>
        <input
          id={`r-${ex.id}-${setIndex}`}
          aria-label={`${repsLabel} ${ex.name} série ${n}`}
          inputMode="numeric"
          placeholder={ex.repMin === null && !timed ? 'falha' : ''}
          value={r}
          onInput={(e) => setR((e.target as HTMLInputElement).value)}
        />
        <button type="button" class="step" aria-label={`Aumentar ${unit} ${ex.name} série ${n}`} onClick={() => setR(step(r, rStep))}>+</button>
      </div>
      <button type="button" class="confirm" aria-label={`Confirmar ${ex.name} série ${n}`} onClick={confirm}>
        {logged ? '✓' : '○'}
      </button>
    </div>
  );
}
