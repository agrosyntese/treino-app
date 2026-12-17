import { sessionKcal } from '../../domain/energy';
import { formatNumber, kcalRange } from '../../domain/numbers';
import type { Session } from '../../domain/types';
import { clock } from '../screens/sessionLogic';

export function SessionSummary({ session, weightKg, extra }: { session: Session; weightKg: number; extra?: preact.ComponentChildren }) {
  const k = sessionKcal(session, weightKg);
  const [lo, hi] = kcalRange(k.total);
  const secs = session.endedAt ? Math.round((new Date(session.endedAt).getTime() - new Date(session.startedAt).getTime()) / 1000) : 0;
  return (
    <section class="card">
      <p class="eyebrow">Resumo do treino {session.workoutId}</p>
      <div class="stats">
        <div><span class="muted">Duração</span><strong>{clock(secs)}</strong></div>
        <div><span class="muted">Gasto estimado</span><strong>{`${formatNumber(lo)}–${formatNumber(hi)} kcal`}</strong></div>
        {session.cardio && <div><span class="muted">Cardio</span><strong>{formatNumber(session.cardio.km, 1)} km</strong></div>}
      </div>
      {extra}
    </section>
  );
}
