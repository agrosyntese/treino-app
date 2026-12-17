import { useState } from 'preact/hooks';
import { parseDecimal } from '../../domain/numbers';
import type { CardioLog, CardioType } from '../../domain/types';
import { toInput } from '../screens/sessionLogic';

export const CARDIO_LABELS: Record<CardioType, string> = {
  corrida: 'Corrida',
  caminhada: 'Caminhada rápida',
  caminhada_inclinada: 'Caminhada inclinada',
};

interface Props {
  note: string;
  logged?: CardioLog;
  /** suggested km for each cardio type */
  suggestKm: (t: CardioType) => number;
  hint?: string;
  onSave: (c: CardioLog) => void;
}

export function CardioRow({ note, logged, suggestKm, hint, onSave }: Props) {
  const [type, setType] = useState<CardioType>(logged?.type ?? 'corrida');
  const [km, setKm] = useState(toInput(logged?.km ?? suggestKm(logged?.type ?? 'corrida')));
  const [min, setMin] = useState(toInput(logged?.minutes));

  const changeType = (t: CardioType) => {
    setType(t);
    if (!logged) setKm(toInput(suggestKm(t)));
  };

  return (
    <section class="card">
      <h3>Cardio</h3>
      <p class="muted">{note}</p>
      {hint && <p class="hint">{hint}</p>}
      <div class="cardio-row">
        <select aria-label="Tipo de cardio" value={type} onChange={(e) => changeType((e.target as HTMLSelectElement).value as CardioType)}>
          {(Object.keys(CARDIO_LABELS) as CardioType[]).map((t) => (
            <option key={t} value={t}>{CARDIO_LABELS[t]}</option>
          ))}
        </select>
        <label class="field">
          <input aria-label="Distância km" inputMode="decimal" value={km} onInput={(e) => setKm((e.target as HTMLInputElement).value)} />
          <span>km</span>
        </label>
        <label class="field">
          <input aria-label="Minutos de cardio" inputMode="numeric" placeholder="min" value={min} onInput={(e) => setMin((e.target as HTMLInputElement).value)} />
          <span>min</span>
        </label>
        <button
          type="button"
          class="confirm"
          aria-label="Confirmar cardio"
          onClick={() => {
            const k = parseDecimal(km);
            if (k === null) return;
            const m = parseDecimal(min);
            onSave({ type, km: k, ...(m !== null ? { minutes: m } : {}) });
          }}
        >
          {logged ? '✓' : '○'}
        </button>
      </div>
    </section>
  );
}
