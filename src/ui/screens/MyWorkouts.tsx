import { useRef, useState } from 'preact/hooks';
import type { WorkoutId, WorkoutTemplate } from '../../domain/types';
import { MAX_WORKOUTS, prettyName, trainDaysInRow, workoutLetter } from '../../domain/workouts';
import { guarded, newId, type Ctx } from '../ctx';
import { refreshSuggestion } from '../suggest';
import { WorkoutEditor } from './WorkoutEditor';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const facts = (w: WorkoutTemplate) =>
  `${plural(w.exercises.length, 'exercício', 'exercícios')} · ${plural(w.exercises.reduce((n, e) => n + e.sets, 0), 'série', 'séries')}`;

export function MyWorkouts({ ctx }: { ctx: Ctx }) {
  const [editing, setEditing] = useState<WorkoutId | null>(null);
  const ws = ctx.data.workouts;

  if (editing && ws.some((w) => w.id === editing)) return <WorkoutEditor ctx={ctx} wid={editing} onClose={() => setEditing(null)} />;

  const commit = async (next: WorkoutTemplate[], okMsg: string) => {
    const saved = await guarded(ctx, async () => {
      await ctx.repo.saveWorkouts(next);
      await refreshSuggestion(ctx.repo); // also drops a pending proposal for a workout that is gone
    }, okMsg);
    if (saved) await ctx.reload();
  };

  const add = () =>
    commit(
      [...ws, { id: `w-${newId().slice(0, 8)}`, name: 'Novo treino', focus: '', kcalLabel: '', exercises: [], cardioNote: '' }],
      '✓ Treino criado',
    );

  const move = (i: number, d: number) => {
    const next = [...ws];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    return commit(next, '✓ Ordem salva');
  };

  const remove = async (i: number) => {
    const w = ws[i];
    const letter = workoutLetter(ws, w.id);
    const open = await ctx.repo.activeSession();
    if (open && open.workoutId === w.id) {
      ctx.notify(`Termine ou cancele o treino ${letter} em andamento antes de apagá-lo.`, 'error');
      return;
    }
    if (!window.confirm(`Apagar o treino ${letter} · ${prettyName(w.name)}? O histórico dele continua nas análises.`)) return;
    return commit(ws.filter((x) => x.id !== w.id), '✓ Treino apagado');
  };

  return (
    <section class="card">
      <p class="eyebrow">Meus treinos</p>
      {ws.map((w, i) => {
        const letter = workoutLetter(ws, w.id)!;
        return (
          <div key={w.id} class="wk" data-testid="workout-card">
            <span class="wk-badge" aria-hidden="true">{letter}</span>
            <button type="button" class="wk-open" aria-label={`Abrir treino ${letter}`} onClick={() => setEditing(w.id)}>
              <span class="wk-name">{prettyName(w.name)}</span>
              <span class="muted wk-facts">{facts(w)}</span>
            </button>
            <div class="wk-actions">
              <button type="button" class="mini" aria-label={`Subir treino ${letter}`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
              <button type="button" class="mini" aria-label={`Descer treino ${letter}`} disabled={i === ws.length - 1} onClick={() => move(i, 1)}>↓</button>
              {ws.length > 1 && <button type="button" class="mini danger" aria-label={`Apagar treino ${letter}`} onClick={() => remove(i)}>✕</button>}
            </div>
          </div>
        );
      })}
      {ws.length < MAX_WORKOUTS && (
        <button type="button" class="link add" onClick={add}>{`+ Novo treino (${'ABCDEF'[ws.length]})`}</button>
      )}
    </section>
  );
}

const MIN_DAYS = 1;
const MAX_DAYS = 7;

export function DaysInRow({ ctx }: { ctx: Ctx }) {
  const saved = trainDaysInRow(ctx.data.profile);
  const [n, setN] = useState(saved);
  const cur = useRef(saved); // clicks in a row build on the last click, not on the last reload

  const change = async (d: number) => {
    const next = Math.min(MAX_DAYS, Math.max(MIN_DAYS, cur.current + d));
    if (next === cur.current) return;
    cur.current = next;
    setN(next);
    const ok = await guarded(ctx, () => ctx.repo.saveProfile({ ...ctx.data.profile, trainDaysInRow: next }), `✓ Dias seguidos: ${next}`);
    if (ok) await ctx.reload();
    else {
      cur.current = saved;
      setN(saved);
    }
  };

  return (
    <section class="card setting">
      <div>
        <b>Dias seguidos</b>
        <div class="muted">antes de 1 dia de folga</div>
      </div>
      <div class="days">
        <button type="button" class="mini sbtn" aria-label="Diminuir dias seguidos" disabled={n <= MIN_DAYS} onClick={() => change(-1)}>−</button>
        <span class="days-val" data-testid="days-in-row">{n}</span>
        <button type="button" class="mini sbtn" aria-label="Aumentar dias seguidos" disabled={n >= MAX_DAYS} onClick={() => change(1)}>+</button>
      </div>
    </section>
  );
}
