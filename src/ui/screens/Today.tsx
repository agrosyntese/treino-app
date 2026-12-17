import { useEffect, useState } from 'preact/hooks';
import { cardioForToday } from '../../domain/cardioPlan';
import { formatNumber } from '../../domain/numbers';
import { nextWorkout } from '../../domain/rotation';
import { TRAINING_TIPS } from '../../domain/seed';
import type { Session as SessionT, WorkoutId } from '../../domain/types';
import { SessionSummary } from '../components/SessionSummary';
import { SuggestionCard } from '../components/SuggestionCard';
import { latestWeight, newId, type Ctx } from '../ctx';
import { FALLBACK_WEIGHT, weeklyCardioTargetKcal } from '../cutView';
import { Session } from './Session';
import { ProfileForm } from './Settings';

export function Today({ ctx }: { ctx: Ctx }) {
  const { data, repo } = ctx;
  const [open, setOpen] = useState<SessionT | null>(null);
  const [active, setActive] = useState<SessionT | null>(null);
  const [override, setOverride] = useState(false);
  const [pick, setPick] = useState<WorkoutId | null>(null);
  const [summary, setSummary] = useState<SessionT | null>(null);

  useEffect(() => {
    void repo.activeSession().then(setActive);
  }, [data]);

  if (!data.meta.onboarded) return <ProfileForm ctx={ctx} onboarding />;

  const history = data.sessions.filter((s) => s.endedAt);

  const today = ctx.today();
  const weight = latestWeight(data) ?? FALLBACK_WEIGHT;
  const cardioTarget = weeklyCardioTargetKcal(data, today);

  if (open) {
    const workout = data.workouts.find((w) => w.id === open.workoutId)!;
    const others = data.sessions.filter((s) => s.id !== open.id);
    const cardio = cardioForToday(others, cardioTarget, open.date, weight);
    return (
      <Session
        repo={repo}
        session={open}
        workout={workout}
        history={history.filter((s) => s.id !== open.id)}
        notify={ctx.notify}
        cardioSuggestKm={(t) => cardio.kmByType[t]}
        cardioHint={
          cardio.met
            ? 'Meta de cardio da semana já batida ✓'
            : `Meta da semana: faltam ${formatNumber(cardio.remainingKcal)} kcal em ${Math.max(1, cardio.sessionsLeft)} treino(s).`
        }
        onReplaceExercise={async (i, ex) => {
          await repo.saveWorkouts(
            data.workouts.map((w) => (w.id === workout.id ? { ...w, exercises: w.exercises.map((e, j) => (j === i ? ex : e)) } : w)),
          );
          await ctx.reload();
        }}
        onDiscard={async () => {
          setOpen(null);
          setActive(null);
          await ctx.reload();
        }}
        onFinish={async (done) => {
          setOpen(null);
          setSummary(done);
          await ctx.reload();
        }}
      />
    );
  }

  const next = nextWorkout(data.sessions, today);
  const chosen = data.workouts.find((w) => w.id === (pick ?? next.workoutId))!;
  const doneToday = history.filter((s) => s.date === today);

  const start = async () => {
    const s: SessionT = {
      id: newId(), workoutId: chosen.id, date: ctx.today(), startedAt: new Date().toISOString(),
      bodyWeightKg: latestWeight(data), sets: [],
    };
    await repo.upsertSession(s);
    setOpen(s);
  };

  return (
    <div>
      <h1>Hoje</h1>
      {!active && data.suggestions.filter((x) => x.status === 'pending').map((x) => <SuggestionCard key={x.id} ctx={ctx} s={x} />)}
      {active && (
        <section class="card">
          <p class="eyebrow">Treino em andamento</p>
          <button type="button" class="primary wide" onClick={() => setOpen(active)}>Continuar treino {active.workoutId}</button>
        </section>
      )}
      {summary && (
        <SessionSummary
          session={summary}
          weightKg={weight}
          workouts={data.workouts}
          extra={(() => {
            const w = cardioForToday(data.sessions, cardioTarget, today, weight);
            return <p class="muted">Cardio da semana: {formatNumber(w.doneKcal)} de {formatNumber(cardioTarget)} kcal{w.met ? ' ✓' : ''}.</p>;
          })()}
        />
      )}
      {doneToday.map((s) => <p key={s.id} class="hint up">Treino {s.workoutId} concluído hoje ✓</p>)}
      {!active && next.restSuggested && !override && !pick ? (
        <section class="card">
          <h2>Hoje é dia de descanso</h2>
          <p class="muted">Você treinou 3 dias seguidos. Amanhã: Treino {next.workoutId}.</p>
          <button type="button" class="secondary wide" onClick={() => setOverride(true)}>Treinar mesmo assim</button>
        </section>
      ) : (
        !active && (
          <section class="card">
            <p class="eyebrow">{`Treino ${chosen.id} · ${chosen.name}`}</p>
            <h2>{chosen.focus}</h2>
            <p class="muted">{chosen.exercises.length} exercícios + cardio · {chosen.kcalLabel}</p>
            <ul class="ex-list">{chosen.exercises.map((e) => <li key={e.id}>{e.name}</li>)}</ul>
            <button type="button" class="primary wide" onClick={start}>Começar</button>
            <div class="picker">
              {data.workouts.map((w) => (
                <button key={w.id} type="button" class={w.id === chosen.id ? 'chip active' : 'chip'} onClick={() => setPick(w.id)}>
                  {w.id} · {w.name}
                </button>
              ))}
            </div>
          </section>
        )
      )}
      <section class="card">
        <h3>Notas</h3>
        {TRAINING_TIPS.map((t) => <p key={t} class="muted">{t}</p>)}
      </section>
    </div>
  );
}
