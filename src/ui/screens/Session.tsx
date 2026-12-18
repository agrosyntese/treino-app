import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { parseDecimal } from '../../domain/numbers';
import { suggestLoad, type LoadSuggestion } from '../../domain/progression';
import { focusSet, setOrder, type SetRef } from '../../domain/setOrder';
import type { CardioLog, CardioType, ExerciseTemplate, Session as SessionT, SetLog, WorkoutTemplate } from '../../domain/types';
import type { Repo } from '../../storage/db';
import { CardioRow } from '../components/CardioRow';
import { RestTimer } from '../components/RestTimer';
import { SetFocus, type SetValues } from '../components/SetFocus';
import { SetLine } from '../components/SetLine';
import { acquireWakeLock, primeAudio } from '../device';
import { newId, SAVE_ERROR } from '../ctx';
import { clock, restAfter, toInput } from './sessionLogic';

interface Props {
  repo: Repo;
  session: SessionT;
  workout: WorkoutTemplate;
  /** header text such as "B · Pull"; defaults to the workout's own id and name */
  label?: string;
  /** finished sessions (for load suggestions) */
  history: SessionT[];
  onFinish: (s: SessionT) => void;
  /** called after an empty session is discarded */
  onDiscard?: () => void;
  /** replaces the exercise at this position in the workout (kept for next time too); rejects when the save fails */
  onReplaceExercise?: (exIndex: number, ex: ExerciseTemplate) => Promise<void>;
  cardioSuggestKm?: (t: CardioType) => number;
  cardioHint?: string;
  /** toast; a failed save reports through it */
  notify?: (message: string, kind?: 'ok' | 'error') => void;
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

export function Session({ repo, session: initial, workout, label, history, onFinish, onDiscard, onReplaceExercise, cardioSuggestKm, cardioHint, notify }: Props) {
  const [session, setSession] = useState(initial);
  const [rest, setRest] = useState<{ key: number; seconds: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [extraOpen, setExtraOpen] = useState<string | null>(null);
  const [swapOpen, setSwapOpen] = useState<string | null>(null);
  const [swapName, setSwapName] = useState('');
  /** set the user tapped (to correct a done set or jump ahead); cleared when a set is confirmed */
  const [pinned, setPinned] = useState<SetRef | null>(null);
  const focusNext = useRef(false);
  const firstFocus = useRef(true);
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

  /** Persists first, then shows the new state; a failed save leaves the screen as it was and shows an error toast. */
  const save = async (s: SessionT, after?: () => void): Promise<boolean> => {
    try {
      await repo.upsertSession(s);
    } catch {
      notify?.(SAVE_ERROR, 'error');
      return false;
    }
    setSession(s);
    after?.();
    return true;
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
    // Jumped here (pinned, not a correction): the focus continues in workout order from this set; otherwise it returns to the first unfinished set.
    const wasJump = !prev && validPinned !== null;
    const isDone = (r: SetRef) => sets.some((x) => x.exerciseId === workout.exercises[r.exIndex].id && x.setIndex === r.setIndex);
    const order = setOrder(workout);
    const at = order.findIndex((r) => r.exIndex === exIndex && r.setIndex === setIndex);
    const nextPin = wasJump ? (order.slice(at + 1).find((r) => !isDone(r)) ?? null) : null;
    const secs = prev ? -1 : restAfter(workout, exIndex, setIndex); // a correction starts no rest
    await save({ ...session, sets }, () => {
      setPinned(nextPin);
      if (secs === 0) focusNext.current = true; // bi-set: move the focus to the partner's card
      if (secs > 0) setRest({ key: Date.now(), seconds: secs });
      else if (secs === 0) setRest(null);
    });
  };

  const addExtra = async (ex: ExerciseTemplate, weightKg: number | null, reps: number) => {
    const lastIdx = ex.sets - 1;
    const base = logged(ex.id, lastIdx);
    if (!base) return;
    const updated: SetLog = { ...base, extras: [...(base.extras ?? []), { weightKg, reps }] };
    if (await save({ ...session, sets: session.sets.map((x) => (x === base ? updated : x)) })) setExtraOpen(null);
  };

  const saveCardio = (c: CardioLog) => save({ ...session, cardio: c });

  /** Throws the workout away (nothing is kept). Asks first when something was already logged. */
  const cancel = async () => {
    const n = session.sets.length;
    const lost = n === 1 ? 'A série anotada será apagada.' : n > 1 ? `As ${n} séries anotadas serão apagadas.` : session.cardio ? 'O cardio anotado será apagado.' : '';
    if (lost && !window.confirm(`Cancelar este treino? ${lost}`)) return;
    try {
      await repo.deleteSession(session.id);
    } catch {
      notify?.('Não foi possível cancelar: tente de novo.', 'error');
      return;
    }
    onDiscard?.();
  };

  const finish = async () => {
    const missing = totalSets - doneSets;
    if (missing > 0 && !window.confirm(`Ainda faltam ${missing} séries. Finalizar o treino mesmo assim?`)) return;
    const done = { ...session, endedAt: new Date().toISOString() };
    if (await save(done)) onFinish(done);
  };

  /** Exercises in display order; a bi-set pair becomes one group of two. */
  const groups: { ex: ExerciseTemplate; i: number }[][] = [];
  workout.exercises.forEach((ex, i) => {
    const prev = groups[groups.length - 1];
    if (i > 0 && workout.exercises[i - 1].pairWithNext && prev?.length === 1) prev.push({ ex, i });
    else groups.push([{ ex, i }]);
  });

  /** A pinned set that no longer exists (e.g. after an exercise swap) is ignored. */
  const validPinned = pinned && pinned.setIndex < (workout.exercises[pinned.exIndex]?.sets ?? 0) ? pinned : null;
  const focus = validPinned ?? focusSet(workout, session.sets);
  const focusKey = focus ? `${focus.exIndex}-${focus.setIndex}` : '';
  useEffect(() => {
    if (firstFocus.current) {
      firstFocus.current = false;
      return;
    }
    const exId = focus ? workout.exercises[focus.exIndex]?.id : undefined;
    const el = focus && exId ? document.getElementById(`focus-${exId}-${focus.setIndex}`) : null;
    if (!el) return;
    // bi-set handover: focus the partner's card, not its input, so no soft keyboard covers the steppers and Concluir
    if (focusNext.current) el.focus({ preventScroll: true });
    focusNext.current = false;
    if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [focusKey]);

  /** Text of the confirm button; the two exercises of a bi-set hand over to each other. */
  const confirmText = (exIndex: number, setIndex: number, pos?: 1 | 2) => {
    if (pos === 2) return 'Concluir e descansar';
    const partner = workout.exercises[exIndex + 1];
    if (pos === 1 && partner && partner.sets > setIndex) return `Concluir e ir para ${partner.name}`;
    return 'Concluir série';
  };

  const swap = async (exIndex: number, ex: ExerciseTemplate) => {
    const name = swapName.trim();
    if (!name || !onReplaceExercise) return;
    try {
      await onReplaceExercise(exIndex, { ...ex, id: `${ex.id.split('-')[0]}-${newId().slice(0, 8)}`, name });
    } catch {
      notify?.(SAVE_ERROR, 'error'); // the panel stays open with the typed name, ready to try again
      return;
    }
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
            {Array.from({ length: ex.sets }, (_, i) => {
              const lg = logged(ex.id, i);
              if (focus && focus.exIndex === exIndex && focus.setIndex === i) {
                const prevWeight = carriedWeight(ex.id, i);
                const defaultWeight = prevWeight !== undefined ? prevWeight : sug.weightKg;
                return (
                  <SetFocus
                    key={`${ex.id}-${i}-${lg ? 'fix' : toInput(defaultWeight)}`}
                    ex={ex}
                    setIndex={i}
                    defaultWeight={defaultWeight}
                    defaultReps={sug.targetReps ?? ex.repMin}
                    logged={lg}
                    confirmText={confirmText(exIndex, i, pos)}
                    pair={!!pos}
                    onConfirm={(v) => confirmSet(exIndex, i, v)}
                  />
                );
              }
              const carried = carriedWeight(ex.id, i);
              return <SetLine key={`${ex.id}-${i}`} ex={ex} setIndex={i} logged={lg} predictedWeight={carried !== undefined ? carried : sug.weightKg} predictedReps={sug.targetReps ?? ex.repMin} onSelect={() => setPinned({ exIndex, setIndex: i })} />;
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
          <div class="eyebrow">{label ?? `${workout.id} · ${workout.name}`}</div>
          <div class="progress-text">{`${doneSets} de ${totalSets} séries`}</div>
        </div>
        <div class="clock">{clock(elapsed)}</div>
        <div
          class="bar session-bar"
          role="progressbar"
          aria-label="Progresso do treino"
          aria-valuemin={0}
          aria-valuemax={totalSets}
          aria-valuenow={doneSets}
        >
          <div style={{ width: `${totalSets > 0 ? Math.min(100, (doneSets / totalSets) * 100) : 0}%` }} />
        </div>
      </header>

      {groups.map((g) =>
        g.length === 2 ? (
          <div key={g[0].ex.id} class="biset" role="group" aria-label={`Bi-set: ${g[0].ex.name} + ${g[1].ex.name}`}>
            <div class="biset-head">
              <span class="biset-tag">BI-SET</span>
              <span>Alterne 1 série de cada, sem descanso. Descanse depois do par.</span>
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
