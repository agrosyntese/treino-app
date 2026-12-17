import { focusSet, setOrder } from '../../src/domain/setOrder';
import type { ExerciseTemplate, SetLog, WorkoutTemplate } from '../../src/domain/types';

function ex(id: string, sets: number, pairWithNext = false): ExerciseTemplate {
  return { id, name: id, kind: 'weighted', sets, repMin: 8, repMax: 12, groups: ['peito'], incrementKg: 2, restSec: 60, pairWithNext };
}
function mkW(exercises: ExerciseTemplate[]): WorkoutTemplate {
  return { id: 'A', name: 'A', focus: '', kcalLabel: '', exercises, cardioNote: '' };
}
function log(exerciseId: string, setIndex: number): SetLog {
  return { exerciseId, setIndex, weightKg: 10, reps: 10, doneAt: '2026-12-01T18:00:00' };
}
const refs = (w: WorkoutTemplate) => setOrder(w).map((r) => [r.exIndex, r.setIndex]);

test('plain exercises keep their order', () => {
  expect(refs(mkW([ex('a', 2), ex('b', 2)]))).toEqual([[0, 0], [0, 1], [1, 0], [1, 1]]);
});

test('a bi-set with 4 + 3 sets alternates and the extra set comes last', () => {
  const w = mkW([ex('a', 4, true), ex('b', 3)]);
  expect(refs(w)).toEqual([[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2], [0, 3]]);
});

test('a bi-set is followed by the next plain exercise', () => {
  const w = mkW([ex('a', 1, true), ex('b', 1), ex('c', 1)]);
  expect(refs(w)).toEqual([[0, 0], [1, 0], [2, 0]]);
});

test('focus is the first unlogged set', () => {
  const w = mkW([ex('a', 2), ex('b', 2)]);
  expect(focusSet(w, [log('a', 0), log('b', 0)])).toEqual({ exIndex: 0, setIndex: 1 });
});

test('a corrected earlier set is skipped, focus returns to the first unfinished one', () => {
  const w = mkW([ex('a', 2), ex('b', 2)]);
  expect(focusSet(w, [log('a', 0), log('a', 1)])).toEqual({ exIndex: 1, setIndex: 0 });
});

test('a pinned set wins until it is logged', () => {
  const w = mkW([ex('a', 2), ex('b', 3)]);
  const pinned = { exIndex: 1, setIndex: 2 };
  expect(focusSet(w, [], pinned)).toEqual(pinned);
  expect(focusSet(w, [log('b', 2)], pinned)).toEqual({ exIndex: 0, setIndex: 0 });
});

test('null when everything is logged', () => {
  const w = mkW([ex('a', 1), ex('b', 1)]);
  expect(focusSet(w, [log('a', 0), log('b', 0)])).toBeNull();
});
