import { useEffect, useMemo, useState } from 'preact/hooks';
import { parseDecimal } from '../../domain/numbers';
import { suggestLoad, type LoadSuggestion } from '../../domain/progression';
import type { CardioLog, CardioType, ExerciseTemplate, Session as SessionT, SetLog, WorkoutTemplate } from '../../domain/types';
import type { Repo } from '../../storage/db';
import { CardioRow } from '../components/CardioRow';
import { RestTimer } from '../components/RestTimer';
import { SetRow, type SetValues } from '../components/SetRow';
import { acquireWakeLock, primeAudio } from '../device';
import { newId } from '../ctx';
import { clock, restAfter, toInput } from './sessionLogic';

interface Props {
  repo: Repo;
  session: SessionT;
  workout: WorkoutTemplate;
  /** finished sessions (for load suggestions) */
  history: SessionT[];
  onFinish: (s: SessionT) => void;
  /** called after an empty session is discarded */
  onDiscard?: () => void;
  /** replaces the exercise at this position in the workout (kept for next time too) */
  onReplaceExercise?: (exIndex: number, ex: ExerciseTemplate) => Promise<void>;
  cardioSuggestKm?: (t: CardioType) => number;
  cardioHint?: string;
}

const hasExtras = (ex: ExerciseTemplate) => /rest-pause|dropset/i.test(`${ex.technique ?? ''} ${ex.protocol ?? ''}`);
const videoUrl = (name: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} execução`)}`;
const fmtReps = (ex: ExerciseTemplate) =>
  ex.kind === 'timed' ? `${ex.sets} × ${ex.seconds}s` : ex.repMin === null ? `${ex.sets} × falha` : ex.repMin === ex.repMax ? `${ex.sets} × ${ex.repMin}` : `${ex.sets} × ${ex.repMin}-${ex.repMax}`;

function lastLine(s: LoadSuggestion): string | null {
  if (!s.last) return null;
  const reps = s.last.reps.map((r) => r ?? '–').join('/');
  return s.last.weightKg === null ? `Última vez: ${reps}` : `Última vez: ${toInput(s.last.weightKg)} kg · ${reps}`;
}

export function Session({ repo, session: initial, workout, history, onFinish, onDiscard, onReplaceExercise, cardioSuggestKm, cardioHint }: Props) {
  const [session, setSession] = useState(initial);
  const [rest, setRest] = useState<{ key: number; seconds: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [extraOpen, setExtraOpen] = useState<string | null>(null);
  const [swapOpen, setSwapOpen] = useState<string | null>(null);
  const [swapName, setSwapName] = useState('');
  const suggestions = useMemo(
    () => Object.fromEntries(workout.exercises.map((ex) => [ex.id, suggestLoad(ex, history)])),
    [workout, history],
  );

  useEffect(() => {
    let release: (() => void) | undefined;
    void acquireWakeLock().then((r) => (release = r));
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(id);
      release?.();
    };
  }, []);

  const save = async (s: SessionT) => {
    setSession(s);
    await repo.upsertSession(s);
  };

  const logged = (exId: string, i: number) => session.sets.find((x) => x.exerciseId === exId && x.setIndex === i);
  /** Weight of the closest earlier confirmed set of this exercise in this session (undefined if none). */
  const carriedWeight = (exId: string, i: number): number | null | undefined => {
    for (let j = i - 1; j >= 0; j--) {
      const s = logged(exId, j);
      if (s) return s.weightKg;
    }
    return undefined;
  };

  const confirmSet = async (exIndex: number, setIndex: number, v: SetValues) => {
    primeAudio();
    const ex = workout.exercises[exIndex];
    const prev = logged(ex.id, setIndex);
    const entry: SetLog = { exerciseId: ex.id, setIndex, ...v, ...(prev?.extras ? { extras: prev.extras } : {}), doneAt: new Date().toISOString() };
    const sets = [...session.sets.filter((x) => !(x.exerciseId === ex.id && x.setIndex === setIndex)), entry];
    await save({ ...session, sets });
    const secs = restAfter(workout, exIndex, setIndex);
    if (secs > 0) {
      setRest({ key: Date.now(), seconds: secs });
    } else {
      setRest(null);
      const partner = workout.exercises[exIndex + 1];
      const target = document.getElementById(`${partner.kind === 'timed' ? 'r' : 'w'}-${partner.id}-${setIndex}`) as HTMLInputElement | null;
      target?.focus();
    }
  };

  const addExtra = async (ex: ExerciseTemplate, weightKg: number | null, reps: number) => {
    const lastIdx = ex.sets - 1;
    const base = logged(ex.id, lastIdx);
    if (!base) return;
    const updated: SetLog = { ...base, extras: [...(base.extras ?? []), { weightKg, reps }] };
    await save({ ...session, sets: session.sets.map((x) => (x === base ? updated : x)) });
    setExtraOpen(null);
  };

  const saveCardio = (c: CardioLog) => save({ ...session, cardio: c });

  /** Throws the workout away (nothing is kept). Asks first when something was already logged. */
  const cancel = async () => {
    const n = session.sets.length;
    const lost = n === 1 ? 'A série anotada será apagada.' : n > 1 ? `As ${n} séries anotadas serão apagadas.` : session.cardio ? 'O cardio anotado será apagado.' : '';
    if (lost && !window.confirm(`Cancelar este treino? ${lost}`)) return;
    await repo.deleteSession(session.id);
    onDiscard?.();
  };

  const finish = async () => {
    const missing = totalSets - doneSets;
    if (missing > 0 && !window.confirm(`Ainda faltam ${missing} séries. Finalizar o treino mesmo assim?`)) return;
    const done = { ...session, endedAt: new Date().toISOString() };
    await save(done);
    onFinish(done);
  };

  /** Exercises in display order; a bi-set pair becomes one group of two. */
  const groups: { ex: ExerciseTemplate; i: number }[][] = [];
  workout.exercises.forEach((ex, i) => {
    const prev = groups[groups.length - 1];
    if (i > 0 && workout.exercises[i - 1].pairWithNext && prev?.length === 1) prev.push({ ex, i });
    else groups.push([{ ex, i }]);
  });

  const swap = async (exIndex: number, ex: ExerciseTemplate) => {
    const name = swapName.trim();
    if (!name || !onReplaceExercise) return;
    await onReplaceExercise(exIndex, { ...ex, id: `${ex.id.split('-')[0]}-${newId().slice(0, 8)}`, name });
    setSwapOpen(null);
  };

  const card = (ex: ExerciseTemplate, exIndex: number, pos?: 1 | 2) => {
    const canSwap = !!onReplaceExercise && !session.sets.some((x) => x.exerciseId === ex.id);
        const sug = suggestions[ex.id];
        const last = lastLine(sug);
        const lastSetLogged = logged(ex.id, ex.sets - 1);
        return (
          <section key={ex.id} class={pos ? 'card in-pair' : 'card'}>
            <div class="ex-head">
              <span class="ex-n">
                {String(exIndex + 1).padStart(2, '0')}
                {pos && <span class="pair-badge">{pos}º do bi-set</span>}
              </span>
              <span class="ex-actions">
                {canSwap && (
                  <button type="button" class="link small" aria-label={`Trocar ${ex.name}`} onClick={() => { setSwapOpen(ex.id); setSwapName(''); }}>Trocar</button>
                )}
                <a class="video" href={videoUrl(ex.name)} target="_blank" rel="noopener noreferrer">Vídeo</a>
              </span>
            </div>
            <h3>{ex.name} <span class="muted">{fmtReps(ex)}</span></h3>
            {swapOpen === ex.id && (
              <div class="swap">
                <input
                  aria-label={`Novo exercício no lugar de ${ex.name}`}
                  placeholder="Nome do novo exercício"
                  value={swapName}
                  onInput={(e) => setSwapName((e.target as HTMLInputElement).value)}
                />
                <p class="muted">Fica no lugar dele daqui pra frente, com as mesmas séries e repetições. A carga começa do zero.</p>
                <div class="row">
                  <button type="button" class="primary" onClick={() => swap(exIndex, ex)}>Confirmar troca</button>
                  <button type="button" class="secondary" onClick={() => setSwapOpen(null)}>Voltar</button>
                </div>
              </div>
            )}
            {ex.technique && <p class="muted">Técnica: {ex.technique}</p>}
            {ex.protocol && <p class="protocol">{ex.protocol}</p>}
            {last && <p class="muted">{last}</p>}
            {sug.reason !== 'bodyweight' && <p class={`hint ${sug.reason}`}>{sug.message}</p>}
            <div class={ex.kind === 'timed' ? 'set-head timed' : 'set-head'} aria-hidden="true">
              <span />
              {ex.kind !== 'timed' && <span>{ex.kind === 'bodyweight' ? '+kg' : 'kg'}</span>}
              <span>{ex.kind === 'timed' ? 'segundos' : 'reps'}</span>
              <span />
            </div>
            {Array.from({ length: ex.sets }, (_, i) => {
              const prevWeight = carriedWeight(ex.id, i);
              const defaultWeight = prevWeight !== undefined ? prevWeight : sug.weightKg;
              return (
              <SetRow
                key={`${ex.id}-${i}-${logged(ex.id, i) ? 'done' : toInput(defaultWeight)}`}
                ex={ex}
                setIndex={i}
                defaultWeight={defaultWeight}
                defaultReps={sug.targetReps ?? ex.repMin}
                logged={logged(ex.id, i)}
                onConfirm={(v) => confirmSet(exIndex, i, v)}
              />
              );
            })}
            {hasExtras(ex) && lastSetLogged && (
              <div class="extras">
                {(lastSetLogged.extras ?? []).map((x, i) => (
                  <span key={i} class="chip">+{x.reps} reps{x.weightKg !== null ? ` @ ${toInput(x.weightKg)} kg` : ''}</span>
                ))}
                {extraOpen === ex.id ? (
                  <ExtraForm defaultWeight={lastSetLogged.weightKg} onSave={(w, r) => addExtra(ex, w, r)} />
                ) : (
                  <button type="button" class="link" onClick={() => setExtraOpen(ex.id)}>+ extra (rest-pause / drop)</button>
                )}
              </div>
            )}
          </section>
        );
  };

  const totalSets = workout.exercises.reduce((n, e) => n + e.sets, 0);
  const doneSets = session.sets.filter((x) => workout.exercises.some((e) => e.id === x.exerciseId && x.setIndex < e.sets)).length;
  const elapsed = Math.max(0, Math.floor((now - new Date(session.startedAt).getTime()) / 1000));

  return (
    <div class="session">
      <header class="session-head">
        <div>
          <div class="eyebrow">Treino {workout.id} · {workout.name}</div>
          <div class="muted">{doneSets} de {totalSets} séries</div>
        </div>
        <div class="clock">{clock(elapsed)}</div>
      </header>

      {groups.map((g) =>
        g.length === 2 ? (
          <div key={g[0].ex.id} class="biset" role="group" aria-label={`Bi-set: ${g[0].ex.name} + ${g[1].ex.name}`}>
            <div class="biset-head">
              <span class="biset-tag">BI-SET</span>
              <span>Alterne: 1 série de cada, sem descanso entre elas. Descanse depois do par.</span>
            </div>
            {card(g[0].ex, g[0].i, 1)}
            <div class="biset-link" aria-hidden="true">⇅ sem descanso</div>
            {card(g[1].ex, g[1].i, 2)}
          </div>
        ) : (
          card(g[0].ex, g[0].i)
        ),
      )}
      <CardioRow
        note={workout.cardioNote}
        logged={session.cardio}
        suggestKm={cardioSuggestKm ?? (() => 4)}
        hint={cardioHint}
        onSave={saveCardio}
      />

      {rest && <RestTimer key={rest.key} seconds={rest.seconds} onDone={() => setRest(null)} />}

      <button type="button" class="primary wide" onClick={finish}>Finalizar treino</button>
      <button type="button" class="link danger" onClick={cancel}>Cancelar treino</button>
    </div>
  );
}

function ExtraForm({ defaultWeight, onSave }: { defaultWeight: number | null; onSave: (w: number | null, r: number) => void }) {
  const [w, setW] = useState(toInput(defaultWeight));
  const [r, setR] = useState('');
  return (
    <div class="set-row">
      <label class="field"><input aria-label="Peso extra" inputMode="decimal" value={w} onInput={(e) => setW((e.target as HTMLInputElement).value)} /><span>kg</span></label>
      <label class="field"><input aria-label="Reps extra" inputMode="numeric" value={r} onInput={(e) => setR((e.target as HTMLInputElement).value)} /><span>reps</span></label>
      <button
        type="button"
        class="confirm"
        aria-label="Confirmar extra"
        onClick={() => {
          const reps = parseDecimal(r);
          if (reps !== null) onSave(parseDecimal(w), Math.round(reps));
        }}
      >○</button>
    </div>
  );
}
