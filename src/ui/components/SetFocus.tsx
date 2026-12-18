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
  /** set when correcting an already confirmed set */
  logged?: SetLog;
  /** visible text of the confirm button */
  confirmText: string;
  /** inside a bi-set: the card takes the pair color */
  pair?: boolean;
  onConfirm: (v: SetValues) => void;
}

/** The set being done now: big −/+ steppers around the value and a full-width confirm button. */
export function SetFocus({ ex, setIndex, defaultWeight, defaultReps, logged, confirmText, pair, onConfirm }: Props) {
  const n = setIndex + 1;
  const timed = ex.kind === 'timed';
  const [w, setW] = useState(toInput(logged ? logged.weightKg : defaultWeight));
  const [r, setR] = useState(toInput(logged ? (timed ? logged.seconds : logged.reps) : timed ? ex.seconds : defaultReps));

  const wStep = ex.incrementKg > 0 ? ex.incrementKg : 1;
  const rStep = timed ? 5 : 1;
  const unit = timed ? 'segundos' : 'reps';
  const target = timed
    ? `meta ${ex.seconds ?? 60} s`
    : ex.repMin === null || ex.repMax === null ? 'meta até a falha' : ex.repMin === ex.repMax ? `meta ${ex.repMin} reps` : `meta ${ex.repMin}–${ex.repMax} reps`;
  /** Adds delta to a typed value; never below 0; an empty field stays empty on "−". */
  const step = (s: string, delta: number) => {
    if (s.trim() === '' && delta < 0) return s;
    return toInput(Math.max(0, Math.round(((parseDecimal(s) ?? 0) + delta) * 100) / 100));
  };

  const confirm = () => {
    const value = parseDecimal(r);
    const weightKg = timed ? null : parseDecimal(w);
    onConfirm(timed ? { weightKg, reps: null, seconds: value ?? undefined } : { weightKg, reps: value === null ? null : Math.round(value) });
  };

  return (
    <div class={pair ? 'focus-card pair' : 'focus-card'} id={`focus-${ex.id}-${setIndex}`} tabIndex={-1}>
      <div class="focus-title">
        <span>{logged ? `Corrigindo a série ${n} de ${ex.sets}` : `Série ${n} de ${ex.sets}`}</span>
        <span class="focus-target">{target}</span>
      </div>
      {!timed && (
        <div class="fstepper">
          <span class="flabel">{ex.kind === 'bodyweight' ? 'Carga extra (kg)' : 'Peso (kg)'}</span>
          <div class="frow">
            <button type="button" class="fbtn" aria-label={`Diminuir peso ${ex.name} série ${n}`} onClick={() => setW(step(w, -wStep))}>−</button>
            <span class="fvalbox">
            <input
              class="fval"
              style={{ width: `${Math.max(4, w.length + 1)}ch` }}
              id={`w-${ex.id}-${setIndex}`}
              aria-label={`Peso ${ex.name} série ${n}`}
              inputMode="decimal"
              placeholder={ex.kind === 'bodyweight' ? '+0' : '–' /* the "kg" unit is already beside it */}
              value={w}
              onInput={(e) => setW((e.target as HTMLInputElement).value)}
            />
            <span class="funit" aria-hidden="true">kg</span>
            </span>
            <button type="button" class="fbtn" aria-label={`Aumentar peso ${ex.name} série ${n}`} onClick={() => setW(step(w, wStep))}>+</button>
          </div>
        </div>
      )}
      <div class="fstepper">
        <span class="flabel">{timed ? 'Segundos' : 'Repetições'}</span>
        <div class="frow">
          <button type="button" class="fbtn" aria-label={`Diminuir ${unit} ${ex.name} série ${n}`} onClick={() => setR(step(r, -rStep))}>−</button>
          <input
            class="fval"
            id={`r-${ex.id}-${setIndex}`}
            aria-label={`${timed ? 'Segundos' : 'Reps'} ${ex.name} série ${n}`}
            inputMode="numeric"
            placeholder={ex.repMin === null && !timed ? 'falha' : ''}
            value={r}
            onInput={(e) => setR((e.target as HTMLInputElement).value)}
          />
          <button type="button" class="fbtn" aria-label={`Aumentar ${unit} ${ex.name} série ${n}`} onClick={() => setR(step(r, rStep))}>+</button>
        </div>
      </div>
      <button type="button" class="confirm-big" aria-label={`Confirmar ${ex.name} série ${n}`} onClick={confirm}>
        {confirmText}
      </button>
    </div>
  );
}
