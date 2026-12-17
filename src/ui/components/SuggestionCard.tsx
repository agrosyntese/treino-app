import { applySuggestion } from '../../domain/suggestions';
import type { Suggestion } from '../../domain/types';
import { guarded, type Ctx } from '../ctx';

export function SuggestionCard({ ctx, s }: { ctx: Ctx; s: Suggestion }) {
  const exs = ctx.data.workouts.flatMap((w) => w.exercises);
  const apply = async () => {
    const saved = await guarded(ctx, async () => {
      await ctx.repo.saveWorkouts(applySuggestion(ctx.data.workouts, s));
      await ctx.repo.upsertSuggestion({ ...s, status: 'applied' });
    }, '✓ Ajuste aplicado');
    if (saved) await ctx.reload();
  };
  const reject = async () => {
    if (await guarded(ctx, () => ctx.repo.upsertSuggestion({ ...s, status: 'rejected' }))) await ctx.reload();
  };
  return (
    <section class="card suggestion">
      <p class="eyebrow">Sugestão de ajuste no treino</p>
      <p>{s.reason}</p>
      <ul class="ex-list">
        {s.changes.map((c) => {
          const ex = exs.find((e) => e.id === c.exerciseId);
          if (!ex) return null;
          return <li key={c.exerciseId}>{`${ex.name}: ${ex.sets} → ${ex.sets + c.deltaSets} séries`}</li>;
        })}
      </ul>
      <div class="row">
        <button type="button" class="primary" onClick={apply}>Aplicar</button>
        <button type="button" class="secondary" onClick={reject}>Agora não</button>
      </div>
    </section>
  );
}
