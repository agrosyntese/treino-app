import type { SetLog, WorkoutTemplate } from './types';

export interface SetRef { exIndex: number; setIndex: number }

/** Order the sets are done in: workout order; a bi-set alternates a1 b1 a2 b2…, the longer one's extra sets follow. */
export function setOrder(w: WorkoutTemplate): SetRef[] {
  const out: SetRef[] = [];
  const exs = w.exercises;
  let i = 0;
  while (i < exs.length) {
    if (exs[i].pairWithNext && i + 1 < exs.length) {
      const most = Math.max(exs[i].sets, exs[i + 1].sets);
      for (let s = 0; s < most; s++) {
        if (s < exs[i].sets) out.push({ exIndex: i, setIndex: s });
        if (s < exs[i + 1].sets) out.push({ exIndex: i + 1, setIndex: s });
      }
      i += 2;
    } else {
      for (let s = 0; s < exs[i].sets; s++) out.push({ exIndex: i, setIndex: s });
      i += 1;
    }
  }
  return out;
}

/** The set in focus: the pinned one if still unlogged, else the first unlogged in order, else null. */
export function focusSet(w: WorkoutTemplate, logged: SetLog[], pinned?: SetRef | null): SetRef | null {
  const isLogged = (r: SetRef) => logged.some((l) => l.exerciseId === w.exercises[r.exIndex]?.id && l.setIndex === r.setIndex);
  if (pinned && !isLogged(pinned)) return pinned;
  return setOrder(w).find((r) => !isLogged(r)) ?? null;
}
