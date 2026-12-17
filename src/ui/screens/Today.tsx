import { useEffect, useState } from 'preact/hooks';
import { nextWorkout } from '../../domain/rotation';
import { TRAINING_TIPS } from '../../domain/seed';
import type { Session as SessionT, WorkoutId } from '../../domain/types';
import { latestWeight, newId, type Ctx } from '../ctx';
import { Session } from './Session';
import { ProfileForm } from './Settings';

export function Today({ ctx }: { ctx: Ctx }) {
  const { data, repo } = ctx;
  const [open, setOpen] = useState<SessionT | null>(null);
  const [active, setActive] = useState<SessionT | null>(null);
  const [override, setOverride] = useState(false);
  const [pick, setPick] = useState<WorkoutId | null>(null);

  useEffect(() => {
    void repo.activeSession().then(setActive);
  }, [data]);

  if (!data.meta.onboarded) return <ProfileForm ctx={ctx} onboarding />;

  const history = data.sessions.filter((s) => s.endedAt);

  if (open) {
    const workout = data.workouts.find((w) => w.id === open.workoutId)!;
    return (
      <Session
        repo={repo}
        session={open}
        workout={workout}
        history={history.filter((s) => s.id !== open.id)}
        onFinish={async () => {
          setOpen(null);
          await ctx.reload();
        }}
      />
    );
  }

  const today = ctx.today();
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
      {active && (
        <section class="card">
          <p class="eyebrow">Treino em andamento</p>
          <button type="button" class="primary wide" onClick={() => setOpen(active)}>Continuar treino {active.workoutId}</button>
        </section>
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
