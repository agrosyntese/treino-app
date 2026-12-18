import { useEffect, useState } from 'preact/hooks';
import { cardioForToday } from '../../domain/cardioPlan';
import { formatNumber } from '../../domain/numbers';
import { nextWorkout } from '../../domain/rotation';
import { TRAINING_TIPS } from '../../domain/seed';
import type { Session as SessionT, WorkoutId, WorkoutTemplate } from '../../domain/types';
import { trainDaysInRow, workoutLetter } from '../../domain/workouts';
import { workoutMinutes } from '../../domain/workoutTime';
import { SessionSummary } from '../components/SessionSummary';
import { SuggestionCard } from '../components/SuggestionCard';
import { latestWeight, newId, type Ctx } from '../ctx';
import { FALLBACK_WEIGHT, weeklyCardioTargetKcal } from '../cutView';
import { Session } from './Session';
import { ProfileForm } from './Settings';
import { prettyName } from './sessionLogic';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** "9 exercícios · 29 séries · ~72 min" */
const workoutFacts = (w: WorkoutTemplate) =>
  `${plural(w.exercises.length, 'exercício', 'exercícios')} · ${plural(w.exercises.reduce((n, e) => n + e.sets, 0), 'série', 'séries')} · ~${workoutMinutes(w)} min`;
const longDate = (iso: string) => {
  const s = new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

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
    const cardio = cardioForToday(others, cardioTarget, open.date, weight, trainDaysInRow(data.profile));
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

  const next = nextWorkout(data.sessions, today, data.workouts, trainDaysInRow(data.profile));
  const chosen = data.workouts.find((w) => w.id === (pick ?? next.workoutId))!;
  const doneToday = history.filter((s) => s.date === today);

  const start = async () => {
    const s: SessionT = {
      id: newId(), workoutId: chosen.id,
      workoutLetter: workoutLetter(data.workouts, chosen.id) ?? chosen.id, workoutName: prettyName(chosen.name), date: ctx.today(), startedAt: new Date().toISOString(),
      bodyWeightKg: latestWeight(data), sets: [],
    };
    await repo.upsertSession(s);
    setOpen(s);
  };

  return (
    <div>
      <div class="hello">
        <div class="eyebrow">{longDate(today)}</div>
        <h1>Bom treino</h1>
      </div>
      {!active && data.suggestions.filter((x) => x.status === 'pending').map((x) => <SuggestionCard key={x.id} ctx={ctx} s={x} />)}
      {active && (
        <section class="hero">
          <div class="eyebrow">Treino em andamento</div>
          <h2 class="hero-title">{(() => { const w = data.workouts.find((x) => x.id === active.workoutId); return w ? `${w.id} · ${prettyName(w.name)}` : `Treino ${active.workoutId}`; })()}</h2>
          <button type="button" class="hero-btn" onClick={() => setOpen(active)}>{`Continuar treino ${active.workoutId}`}</button>
        </section>
      )}
      {summary && (
        <SessionSummary
          session={summary}
          weightKg={weight}
          workouts={data.workouts}
          extra={(() => {
            const w = cardioForToday(data.sessions, cardioTarget, today, weight, trainDaysInRow(data.profile));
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
          <>
            <section class="hero">
              <div class="eyebrow">Treino de hoje</div>
              <h2 class="hero-title">{`${chosen.id} · ${prettyName(chosen.name)}`}</h2>
              <p class="hero-facts">{workoutFacts(chosen)}</p>
              <p class="hero-focus">{chosen.focus}</p>
              <button type="button" class="hero-btn" onClick={start}>Começar treino</button>
            </section>
            <div class="picker picker-scroll" aria-label="Escolher outro treino">
              {data.workouts.map((w) => (
                <button key={w.id} type="button" class={w.id === chosen.id ? 'chip active' : 'chip'} onClick={() => setPick(w.id)}>
                  {`Treino ${w.id}`}
                </button>
              ))}
            </div>
          </>
        )
      )}
      <section class="card">
        <h3>Notas</h3>
        {TRAINING_TIPS.map((t) => <p key={t} class="muted">{t}</p>)}
      </section>
    </div>
  );
}
