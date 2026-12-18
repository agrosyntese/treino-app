import { useState } from 'preact/hooks';
import { parseDecimal } from '../../domain/numbers';
import { workoutLetter } from '../../domain/workouts';
import { MUSCLE_GROUPS, type ExerciseTemplate, type MuscleGroup, type WorkoutId } from '../../domain/types';
import { SaveButton } from '../components/SaveButton';
import { guarded, newId, type Ctx } from '../ctx';
import { refreshSuggestion } from '../suggest';
import { toInput } from './sessionLogic';

type Row = ExerciseTemplate & { _reps: string; _sets: string; _inc: string; _rest: string };
const toRow = (e: ExerciseTemplate): Row => ({
  ...e,
  _sets: String(e.sets),
  _reps: e.kind === 'timed' ? `${e.seconds ?? 60}s` : e.repMin === null ? 'falha' : e.repMin === e.repMax ? String(e.repMin) : `${e.repMin}-${e.repMax}`,
  _inc: toInput(e.incrementKg),
  _rest: String(e.restSec),
});

/** "8-10" → [8,10]; "15" → [15,15]; "falha" → [null,null]; "60s" → seconds. */
function parseReps(s: string): { repMin: number | null; repMax: number | null; seconds?: number } {
  const t = s.trim().toLowerCase();
  const sec = /^(\d+)\s*s$/.exec(t);
  if (sec) return { repMin: null, repMax: null, seconds: Number(sec[1]) };
  const r = /^(\d+)\s*[-–a]\s*(\d+)$/.exec(t);
  if (r) return { repMin: Number(r[1]), repMax: Number(r[2]) };
  if (/^\d+$/.test(t)) return { repMin: Number(t), repMax: Number(t) };
  return { repMin: null, repMax: null };
}

function fromRow(r: Row): ExerciseTemplate {
  const { _reps, _sets, _inc, _rest, ...e } = r;
  const reps = parseReps(_reps);
  return {
    ...e,
    sets: Math.max(1, Math.round(parseDecimal(_sets) ?? e.sets)),
    ...reps,
    kind: reps.seconds ? 'timed' : e.kind === 'timed' ? 'bodyweight' : e.kind,
    incrementKg: parseDecimal(_inc) ?? e.incrementKg,
    restSec: Math.round(parseDecimal(_rest) ?? e.restSec),
  };
}

export function WorkoutEditor({ ctx, wid, onClose }: { ctx: Ctx; wid: WorkoutId; onClose: () => void }) {
  const workout = ctx.data.workouts.find((w) => w.id === wid)!;
  const letter = workoutLetter(ctx.data.workouts, wid) ?? wid;
  const [name, setName] = useState(workout.name);
  const [rows, setRows] = useState<Row[]>(workout.exercises.map(toRow));
  const upd = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    setRows(next);
  };

  const save = async () => {
    const kept = rows.filter((r) => r.name.trim());
    // a bi-set link needs a next exercise: the last one never pairs
    const exercises = kept.map(fromRow).map(({ pairWithNext, ...e }, i) => (pairWithNext && i < kept.length - 1 ? { ...e, pairWithNext } : e));
    const title = name.trim() || workout.name;
    const saved = await guarded(ctx, async () => {
      await ctx.repo.saveWorkouts(ctx.data.workouts.map((w) => (w.id === wid ? { ...w, name: title, exercises } : w)));
      await refreshSuggestion(ctx.repo);
    }, '✓ Treino salvo');
    if (saved) {
      await ctx.reload();
      onClose();
    }
    return saved;
  };

  return (
    <section class="card">
      <button type="button" class="link back" onClick={onClose}>‹ Meus treinos</button>
      <h2>{`Treino ${letter}`}</h2>
      <label class="block">Nome do treino
        <input aria-label="Nome do treino" maxLength={40} value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
      </label>
      {rows.map((r, i) => (
        <div key={r.id} class="edit-ex">
          <div class="row">
            <span class="ex-n">{String(i + 1).padStart(2, '0')}{r.pairWithNext ? ' · BI-SET' : ''}</span>
            <span class="spacer" />
            <button type="button" class="mini" aria-label={`Subir ${r.name}`} onClick={() => move(i, -1)}>↑</button>
            <button type="button" class="mini" aria-label={`Descer ${r.name}`} onClick={() => move(i, 1)}>↓</button>
            <button type="button" class="mini" aria-label={`Trocar ${r.name}`} onClick={() => upd(i, { id: `${r.id.split('-')[0]}-${newId().slice(0, 8)}`, name: '' })}>Trocar</button>
            <button type="button" class="mini" aria-label={`Remover ${r.name}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>✕</button>
          </div>
          <input class="name" aria-label={`Nome do exercício ${i + 1}`} placeholder="Nome do exercício" value={r.name} onInput={(e) => upd(i, { name: (e.target as HTMLInputElement).value })} />
          <div class="edit-grid">
            <label>Séries<input aria-label={`Séries ${r.name}`} inputMode="numeric" value={r._sets} onInput={(e) => upd(i, { _sets: (e.target as HTMLInputElement).value })} /></label>
            <label>Reps<input aria-label={`Reps ${r.name}`} value={r._reps} onInput={(e) => upd(i, { _reps: (e.target as HTMLInputElement).value })} /></label>
            <label>+kg<input aria-label={`Incremento ${r.name}`} inputMode="decimal" value={r._inc} onInput={(e) => upd(i, { _inc: (e.target as HTMLInputElement).value })} /></label>
            <label>Desc. s<input aria-label={`Descanso ${r.name}`} inputMode="numeric" value={r._rest} onInput={(e) => upd(i, { _rest: (e.target as HTMLInputElement).value })} /></label>
          </div>
          {i < rows.length - 1 && (
            <label class="check">
              <input type="checkbox" aria-label={`Bi-set com o próximo ${r.name}`} checked={!!r.pairWithNext} onChange={(e) => upd(i, { pairWithNext: (e.target as HTMLInputElement).checked || undefined })} />
              Bi-set com o próximo
            </label>
          )}
          <div class="edit-grid2">
            <select aria-label={`Grupo ${r.name}`} value={r.groups[0]} onChange={(e) => upd(i, { groups: [(e.target as HTMLSelectElement).value as MuscleGroup, ...r.groups.slice(1)] })}>
              {MUSCLE_GROUPS.map((g) => <option key={g} value={g}>{g.replace('_', ' ')}</option>)}
            </select>
            <input aria-label={`Técnica ${r.name}`} placeholder="Técnica" value={r.technique ?? ''} onInput={(e) => upd(i, { technique: (e.target as HTMLInputElement).value || undefined })} />
          </div>
        </div>
      ))}
      <button
        type="button"
        class="link"
        onClick={() => setRows([...rows, toRow({ id: `${wid.toLowerCase()}-${newId().slice(0, 8)}`, name: '', kind: 'weighted', sets: 3, repMin: 10, repMax: 12, groups: ['peito'], incrementKg: 2.5, restSec: 90 })])}
      >
        + Adicionar exercício
      </button>
      <p class="muted">Reps: "8-10", "15", "falha" ou "60s" (prancha). Trocar cria um exercício novo, com histórico próprio.</p>
      <SaveButton label="Salvar treino" onSave={save} />
    </section>
  );
}
