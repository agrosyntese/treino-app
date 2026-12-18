import { addDays, weekStart } from '../../domain/dates';
import { sessionKcal, sessionMinutes } from '../../domain/energy';
import { formatNumber, kcalRange } from '../../domain/numbers';
import { sessionLabel, sessionLetter } from '../../domain/workouts';
import { doneSetsPerGroup, groupLabel, groupSummary, sessionTonnage, weeklyTonnage } from '../../domain/volume';
import { LineChart } from '../components/LineChart';
import { latestWeight, type Ctx } from '../ctx';
import { FALLBACK_WEIGHT } from '../cutView';
import { clock } from './sessionLogic';

const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

export function History({ ctx }: { ctx: Ctx }) {
  const { data } = ctx;
  const w = latestWeight(data) ?? FALLBACK_WEIGHT;
  const sessions = data.sessions.filter((s) => s.endedAt).sort((a, b) => (b.date + b.startedAt).localeCompare(a.date + a.startedAt));
  const thisWeek = weekStart(ctx.today());
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(thisWeek, -7 * (7 - i)));
  const points = weeks.map((ws) => ({ x: ws, y: weeklyTonnage(data.sessions, ws) })).filter((p, i, arr) => p.y > 0 || arr.slice(0, i).some((q) => q.y > 0));
  const finished = data.sessions.filter((s) => s.endedAt);
  const weekGroups = groupSummary(doneSetsPerGroup(finished, data.workouts, thisWeek, addDays(thisWeek, 6)));
  const decided = data.suggestions.filter((s) => s.status === 'applied' || s.status === 'rejected').reverse();

  return (
    <div>
      <h1>Análise</h1>
      <section class="card">
        <p class="eyebrow">Tonelagem por semana</p>
        <LineChart points={points} unit="kg" />
      </section>
      <section class="card">
        <p class="eyebrow">Séries por grupo nesta semana</p>
        {weekGroups.length === 0 ? <p class="muted">Nenhuma série nesta semana ainda.</p> : (
          <div>{weekGroups.map((g) => <span key={g.group} class="chip">{`${groupLabel(g.group)} ${g.sets}`}</span>)}</div>
        )}
      </section>
      <section class="card">
        <p class="eyebrow">Treinos</p>
        {sessions.length === 0 && <p class="muted">Nenhum treino concluído ainda.</p>}
        {sessions.map((s) => {
          const [lo, hi] = kcalRange(sessionKcal(s, w).total);
          const secs = Math.round(sessionMinutes(s) * 60);
          const letter = sessionLetter(s, data.workouts);
          return (
            <div key={s.id} class="hist-row" data-testid="session-row">
              <strong>{ddmm(s.date)}</strong>
              <span class="hist-label">{sessionLabel(s, data.workouts)}</span>
              <span class="muted">{clock(secs)}</span>
              <span>{formatNumber(sessionTonnage(s))} kg</span>
              <span class="muted">{formatNumber(lo)}–{formatNumber(hi)} kcal</span>
              <button
                type="button"
                class="mini danger"
                aria-label={`Apagar treino ${letter} de ${ddmm(s.date)}`}
                onClick={async () => {
                  if (!window.confirm(`Apagar o treino ${letter} de ${ddmm(s.date)}? Isso não pode ser desfeito.`)) return;
                  await ctx.repo.deleteSession(s.id);
                  await ctx.reload();
                }}
              >
                Apagar
              </button>
            </div>
          );
        })}
      </section>
      {decided.length > 0 && (
        <section class="card">
          <p class="eyebrow">Ajustes sugeridos</p>
          {decided.map((s) => (
            <p key={s.id} class="muted">{ddmm(s.createdAt.slice(0, 10))} · {s.status === 'applied' ? 'Aplicado' : 'Recusado'}: {s.reason}</p>
          ))}
        </section>
      )}
    </div>
  );
}
