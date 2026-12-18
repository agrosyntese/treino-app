import { useEffect, useState } from 'preact/hooks';
import { cardioForToday } from '../../domain/cardioPlan';
import { currentCutPlan, maintenanceKcal } from '../../domain/cut';
import { addDays } from '../../domain/dates';
import { kmForKcal, sessionKcal, sessionMinutes } from '../../domain/energy';
import { formatNumber, kcalRange } from '../../domain/numbers';
import { nextWorkout, planTrainingDays } from '../../domain/rotation';
import { trainingTips } from '../../domain/seed';
import type { Session as SessionT, WorkoutId, WorkoutTemplate } from '../../domain/types';
import { sessionLabel, sessionLetter, trainDaysInRow, workoutLetter } from '../../domain/workouts';
import { sessionTonnage } from '../../domain/volume';
import { workoutMinutes } from '../../domain/workoutTime';
import { SessionSummary } from '../components/SessionSummary';
import { SuggestionCard } from '../components/SuggestionCard';
import { guarded, latestWeight, newId, type Ctx } from '../ctx';
import { cutInputs, FALLBACK_WEIGHT, weeklyCardioTargetKcal } from '../cutView';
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

const shortDow = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
const shortDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '');
const kmText = (km: number) => formatNumber(km, Number.isInteger(km) ? 0 : 1);

interface SeqDay { date: string; text: string; today: boolean; }
/** The next 4 days (today included): the workout letter, "✓" when it is done, or "folga". */
function sequenceDays(sessions: SessionT[], today: string, workouts: WorkoutTemplate[], daysInRow: number): SeqDay[] {
  const train = new Set(planTrainingDays(sessions, today, addDays(today, 3), daysInRow));
  const doneToday = sessions.find((s) => s.endedAt && s.date === today);
  const nextId = nextWorkout(sessions, today, workouts, daysInRow).workoutId;
  let at = Math.max(0, workouts.findIndex((w) => w.id === nextId));
  return [0, 1, 2, 3].map((n) => {
    const date = addDays(today, n);
    if (n === 0 && doneToday) return { date, text: `${sessionLetter(doneToday, workouts)} ✓`, today: true };
    if (!train.has(date)) return { date, text: 'folga', today: n === 0 };
    const text = workoutLetter(workouts, workouts[at % workouts.length].id) ?? '';
    at++;
    return { date, text, today: n === 0 };
  });
}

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
  const daysInRow = trainDaysInRow(data.profile);

  const today = ctx.today();
  const weight = latestWeight(data) ?? FALLBACK_WEIGHT;
  const cardioTarget = weeklyCardioTargetKcal(data, today);

  if (open) {
    // a workout deleted after the session began: the session still finishes, from its snapshot
    const workout: WorkoutTemplate = data.workouts.find((w) => w.id === open.workoutId)
      ?? { id: open.workoutId, name: open.workoutName ?? open.workoutId, focus: '', kcalLabel: '', exercises: [], cardioNote: '' };
    const others = data.sessions.filter((s) => s.id !== open.id);
    const cardio = cardioForToday(others, cardioTarget, open.date, weight, trainDaysInRow(data.profile));
    return (
      <Session
        repo={repo}
        session={open}
        workout={workout}
        label={sessionLabel(open, data.workouts)}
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
  const chosen = data.workouts.find((w) => w.id === pick) ?? data.workouts.find((w) => w.id === next.workoutId) ?? data.workouts[0];
  const chosenLetter = workoutLetter(data.workouts, chosen.id) ?? chosen.id;
  const doneToday = history.filter((s) => s.date === today);
  const plannerInputs = cutInputs(data, today);
  const weekCardio = cardioForToday(data.sessions, cardioTarget, today, plannerInputs.weightKg, daysInRow);
  const lastDone = [...history].sort((a, b) => (a.date + a.startedAt).localeCompare(b.date + b.startedAt)).pop();

  const start = async () => {
    const s: SessionT = {
      id: newId(), workoutId: chosen.id,
      workoutLetter: chosenLetter, workoutName: prettyName(chosen.name), date: ctx.today(), startedAt: new Date().toISOString(),
      bodyWeightKg: latestWeight(data), sets: [],
    };
    if (await guarded(ctx, () => repo.upsertSession(s))) setOpen(s);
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
          <h2 class="hero-title">{sessionLabel(active, data.workouts)}</h2>
          <button type="button" class="hero-btn" onClick={() => setOpen(active)}>{`Continuar treino ${sessionLetter(active, data.workouts)}`}</button>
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
      {doneToday.map((s) => <p key={s.id} class="hint up">Treino {sessionLetter(s, data.workouts)} concluído hoje ✓</p>)}
      {!active && next.restSuggested && !override && !pick ? (
        <section class="card">
          <h2>Hoje é dia de descanso</h2>
          <p class="muted">{`Você treinou ${daysInRow} ${daysInRow === 1 ? 'dia seguido' : 'dias seguidos'}. Amanhã: Treino ${workoutLetter(data.workouts, next.workoutId) ?? next.workoutId}.`}</p>
          <button type="button" class="secondary wide" onClick={() => setOverride(true)}>Treinar mesmo assim</button>
        </section>
      ) : (
        !active && (
          <>
            <section class="hero">
              <div class="eyebrow">Treino de hoje</div>
              <h2 class="hero-title">{`${chosenLetter} · ${prettyName(chosen.name)}`}</h2>
              <p class="hero-facts">{workoutFacts(chosen)}</p>
              <p class="hero-focus">{chosen.focus}</p>
              {chosen.exercises.length === 0
                ? <p class="hint">{`Adicione exercícios ao treino ${chosenLetter} em Ajustes`}</p>
                : <button type="button" class="hero-btn" onClick={start}>Começar treino</button>}
            </section>
            <div class="picker picker-scroll" aria-label="Escolher outro treino">
              {data.workouts.map((w) => (
                <button key={w.id} type="button" class={w.id === chosen.id ? 'chip active' : 'chip'} onClick={() => setPick(w.id)}>
                  {`Treino ${workoutLetter(data.workouts, w.id)}`}
                </button>
              ))}
            </div>
          </>
        )
      )}
      <section class="card" data-testid="sequence">
        <h3>{daysInRow >= 7 ? 'Sequência · todos os dias, sem folga' : `Sequência · ${daysInRow} ${daysInRow === 1 ? 'dia seguido' : 'dias seguidos'}, 1 de folga`}</h3>
        <div class="seq">
          {sequenceDays(data.sessions, today, data.workouts, daysInRow).map((d) => (
            <div key={d.date} data-testid="seq-day" class={d.today ? 'seq-day today' : 'seq-day'}>
              <span class="muted">{d.today ? 'hoje' : shortDow(d.date)}</span>
              <strong>{d.text}</strong>
            </div>
          ))}
        </div>
      </section>
      <section class="card" data-testid="eat-today">
        <h3>Comer hoje</h3>
        {data.profile.cutActive ? (
          <>
            <p class="eat"><strong class="big-sm">{formatNumber(data.profile.intakeTargetKcal ?? currentCutPlan(plannerInputs).intakeTargetKcal)}</strong> <span>kcal · secagem</span></p>
            <p class="muted">Quanto comer por dia para perder peso. Já conta o treino de musculação; o cardio é gasto extra, além disso. Só muda na próxima pesagem semanal.</p>
          </>
        ) : (
          <>
            <p class="eat"><strong class="big-sm">{`~${formatNumber(maintenanceKcal(plannerInputs))}`}</strong> <span>kcal para manter o peso</span></p>
            <p class="muted">Já conta o treino de musculação; o cardio é extra, e se você fizer, perde um pouco de peso. Para secar, use a aba Secagem.</p>
          </>
        )}
      </section>
      <section class="card" data-testid="cardio-week">
        <h3>Cardio semana</h3>
        <p class="big-sm">{`${kmText(kmForKcal('corrida', weekCardio.doneKcal, plannerInputs.weightKg))} de ${kmText(kmForKcal('corrida', cardioTarget, plannerInputs.weightKg))} km`}</p>
        <div class="bar"><div style={{ width: `${Math.min(100, cardioTarget > 0 ? Math.round((weekCardio.doneKcal / cardioTarget) * 100) : 0)}%` }} /></div>
        <p class="muted">{weekCardio.doneKcal >= cardioTarget ? 'Meta da semana batida ✓' : `Outros cardios entram convertidos em km de corrida. Faltam ${kmText(kmForKcal('corrida', cardioTarget - weekCardio.doneKcal, plannerInputs.weightKg))} km.`}</p>
      </section>
      {lastDone && (
        <section class="card" data-testid="last-workout">
          <h3>Último treino</h3>
          <p>{`${sessionLabel(lastDone, data.workouts)} · ${shortDate(lastDone.date)}`}</p>
          <p class="muted">{`${Math.round(sessionMinutes(lastDone))} min · ${formatNumber(sessionTonnage(lastDone))} kg · gasto estimado no treino: ${kcalRange(sessionKcal(lastDone, weight).total).map((n) => formatNumber(n)).join('–')} kcal`}</p>
        </section>
      )}
      <section class="card">
        <h3>Notas</h3>
        {trainingTips(daysInRow).map((t) => <p key={t} class="muted">{t}</p>)}
      </section>
    </div>
  );
}
