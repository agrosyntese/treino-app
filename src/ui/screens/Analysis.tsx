import { useRef, useState } from 'preact/hooks';
import {
  BALANCE_MIN_RATIO, LONG_WORKOUT_MIN, VERDICT_GROUPS, analysisSummary, balance, doneWeeklySets, loadTrends, verdict,
} from '../../domain/analysis';
import { formatNumber } from '../../domain/numbers';
import { LABEL, proposeAdjustment, type AdjustFocus } from '../../domain/suggestions';
import type { MuscleGroup } from '../../domain/types';
import { weeklySetsPerGroup } from '../../domain/volume';
import { workoutMinutes } from '../../domain/workoutTime';
import { trainDaysInRow, workoutLetter } from '../../domain/workouts';
import { SuggestionCard } from '../components/SuggestionCard';
import { SAVE_ERROR, type Ctx } from '../ctx';
import { discardStale } from '../suggest';
import { History } from './History';

const INDIRECT: MuscleGroup[] = ['ombro_frontal', 'lombar', 'abdomen'];
const BAR_FULL = 25; // weekly sets that fill the bar
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fmt = (n: number) => formatNumber(n, Number.isInteger(n) ? 0 : 1);

/** Where the answer to "Sugerir ajuste" is shown: under the row `key`, with the reason when nothing could move. */
interface Shown { key: string; reason?: string }

export function Analysis({ ctx }: { ctx: Ctx }) {
  const { data } = ctx;
  const [shown, setShown] = useState<Shown | null>(null);
  const days = trainDaysInRow(data.profile);
  const weekly = weeklySetsPerGroup(data.workouts, days);
  const done = doneWeeklySets(data.sessions, data.workouts, ctx.today());
  const minutes = data.workouts.map((w) => ({ letter: workoutLetter(data.workouts, w.id) ?? w.id, minutes: workoutMinutes(w) }));
  const trends = loadTrends(data.workouts, data.sessions);
  const stalled = trends.filter((t) => t.trend === 'parado').length;
  const cutActive = !!data.profile.cutActive;
  const summary = analysisSummary({ weekly, minutes, stalled, cutActive });
  const warnings = balance(weekly);

  const busy = useRef(false);
  const ask = async (key: string, focus: AdjustFocus) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await askOnce(key, focus);
    } catch {
      ctx.notify(SAVE_ERROR, 'error');
    } finally {
      busy.current = false;
    }
  };
  const askOnce = async (key: string, focus: AdjustFocus) => {
    setShown(null);
    const d = await ctx.repo.load();
    await discardStale(ctx.repo, d);
    // one pending suggestion at a time: show the existing one, whatever its source
    if (!d.suggestions.some((s) => s.status === 'pending')) {
      const r = proposeAdjustment(d.workouts, focus, trainDaysInRow(d.profile), new Date().toISOString());
      if (!r.suggestion) {
        setShown({ key, reason: r.reason });
        return;
      }
      await ctx.repo.upsertSuggestion(r.suggestion);
    }
    await ctx.reload();
    setShown({ key });
  };

  const inline = (key: string) => {
    if (shown?.key !== key) return null;
    const pending = data.suggestions.find((s) => s.status === 'pending');
    if (pending) return <SuggestionCard ctx={ctx} s={pending} />;
    return shown.reason ? <p class="muted">{shown.reason}</p> : null;
  };

  const groupRow = (g: MuscleGroup) => {
    const v = verdict(weekly[g]);
    const indirect = INDIRECT.includes(g);
    const key = `g:${g}`;
    return (
      <div key={g} class="an-row" data-testid="group-row">
        <div class="an-head">
          <strong class="an-name">{capitalize(LABEL[g])}</strong>
          {indirect ? <span class="muted">recebe trabalho indireto</span> : <span class={`pill ${v}`}>{v}</span>}
        </div>
        <p class="muted">{formatNumber(weekly[g], 1)}/semana · feito {fmt(done[g])}</p>
        {!indirect && (
          <div class={`bar ${v}`}><div style={{ width: `${Math.min(100, (weekly[g] / BAR_FULL) * 100)}%` }} /></div>
        )}
        {!indirect && v !== 'adequado' && (
          <button type="button" class="mini" onClick={() => ask(key, { kind: v, group: g })}>{`Sugerir ajuste ${LABEL[g]}`}</button>
        )}
        {inline(key)}
      </div>
    );
  };

  return (
    <div>
      <h1>Análise</h1>
      <section class="card">
        <p class="eyebrow">O que merece atenção</p>
        {summary.length === 0 ? <p class="muted">Nada de errado: o volume está dentro das faixas.</p> : summary.map((t) => <p key={t}>{t}</p>)}
      </section>
      <section class="card">
        <p class="eyebrow">Séries por semana</p>
        {[...VERDICT_GROUPS, ...INDIRECT].map(groupRow)}
        <p class="muted">Referências gerais para ganho de músculo; na secagem, ficar dentro da faixa já preserva o músculo.</p>
      </section>
      <section class="card">
        <p class="eyebrow">Duração dos treinos</p>
        {minutes.map((m) => (
          <div key={m.letter} class="an-row">
            <div class="an-head">
              <strong>{`Treino ${m.letter}`}</strong>
              <span>
                ~{formatNumber(Math.round(m.minutes))} min {m.minutes > LONG_WORKOUT_MIN && <span class="pill leve">longo</span>}
              </span>
            </div>
          </div>
        ))}
      </section>
      <section class="card">
        <p class="eyebrow">Equilíbrio</p>
        {warnings.length === 0 && <p class="muted">Sem desequilíbrio entre peito e costas, nem entre quadríceps e posteriores.</p>}
        {warnings.map((b) => {
          const key = `b:${b.weak}`;
          return (
            <div key={key} class="an-row">
              <p>{`${capitalize(LABEL[b.weak])} recebe ${b.pct}% do trabalho de ${LABEL[b.strong]} (mínimo ${Math.round(BALANCE_MIN_RATIO * 100)}%).`}</p>
              <button type="button" class="mini" aria-label={`Sugerir ajuste de equilíbrio ${LABEL[b.weak]}`} onClick={() => ask(key, { kind: 'balance', weak: b.weak, strong: b.strong })}>Sugerir ajuste</button>
              {inline(key)}
            </div>
          );
        })}
      </section>
      <section class="card">
        <p class="eyebrow">Evolução das cargas</p>
        {trends.length === 0 && <p class="muted">Aparece depois de 3 treinos com o mesmo exercício.</p>}
        {trends.map((t) => (
          <div key={t.exerciseId} class="an-row">
            <div class="an-head">
              <span class="an-name">{t.name}</span>
              {t.trend === 'subindo' ? <span class="pill subindo">subindo</span>
                : cutActive ? <span class="muted">parado (normal na secagem)</span> : <span class="pill leve">parado</span>}
            </div>
          </div>
        ))}
        {!cutActive && stalled > 0 && (
          <p class="muted">Carga parada há 3 treinos: tente mudar a técnica, a faixa de repetições ou trocar o exercício.</p>
        )}
      </section>
      <h2>Histórico</h2>
      <History ctx={ctx} />
    </div>
  );
}
