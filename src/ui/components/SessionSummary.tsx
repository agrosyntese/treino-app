import { sessionKcal, sessionMinutes } from '../../domain/energy';
import { formatNumber, kcalRange } from '../../domain/numbers';
import { SEED_WORKOUTS } from '../../domain/seed';
import type { Session, WorkoutTemplate } from '../../domain/types';
import { sessionLetter } from '../../domain/workouts';
import { doneSetsPerGroup, groupLabel, groupSummary, sessionTonnage } from '../../domain/volume';
import { clock } from '../screens/sessionLogic';

interface Props { session: Session; weightKg: number; workouts?: WorkoutTemplate[]; extra?: preact.ComponentChildren }

export function SessionSummary({ session, weightKg, workouts = SEED_WORKOUTS, extra }: Props) {
  const k = sessionKcal(session, weightKg);
  const [lo, hi] = kcalRange(k.total);
  const secs = Math.round(sessionMinutes(session) * 60);
  const groups = groupSummary(doneSetsPerGroup([session], workouts, session.date, session.date));
  return (
    <section class="card">
      <p class="eyebrow">Resumo do treino {sessionLetter(session, workouts)}</p>
      <div class="stats">
        <div><span class="muted">Duração</span><strong>{clock(secs)}</strong></div>
        <div><span class="muted">Gasto estimado</span><strong>{`${formatNumber(lo)}–${formatNumber(hi)} kcal`}</strong></div>
        <div><span class="muted">Volume</span><strong>{`${formatNumber(sessionTonnage(session))} kg`}</strong></div>
        {session.cardio && <div><span class="muted">Cardio</span><strong>{formatNumber(session.cardio.km, 1)} km</strong></div>}
      </div>
      {groups.length > 0 && <p class="muted">{groups.map((g) => `${groupLabel(g.group)} ${g.sets}`).join(' · ')}</p>}
      {extra}
    </section>
  );
}
