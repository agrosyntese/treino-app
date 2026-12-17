import { proposeSuggestion, applySuggestion } from '../../src/domain/suggestions';
import { plannedSetsPerGroup } from '../../src/domain/volume';
import { SEED_WORKOUTS } from '../../src/domain/seed';
import type { BodyReading } from '../../src/domain/body';
import type { WorkoutTemplate } from '../../src/domain/types';

const NOW = '2026-12-17T10:00:00.000Z';
const total = (ws: WorkoutTemplate[]) => ws.flatMap((w) => w.exercises).reduce((n, e) => n + e.sets, 0);
const byId = (ws: WorkoutTemplate[], id: string) => ws.flatMap((w) => w.exercises).find((e) => e.id === id)!;
const sortChanges = (c: { exerciseId: string; deltaSets: number }[]) => [...c].map((x) => `${x.exerciseId}${x.deltaSets > 0 ? '+' : ''}${x.deltaSets}`).sort();

test('goal V on the spreadsheet moves 3 sets into back', () => {
  const s = proposeSuggestion(SEED_WORKOUTS, 'V', [], NOW)!;
  expect(sortChanges(s.changes)).toEqual(['a3-1', 'b2+2', 'b3+1', 'c1-1', 'c3-1']);
  expect(s.changes.reduce((n, c) => n + c.deltaSets, 0)).toBe(0);
  expect(s.status).toBe('pending');
  expect(s.reason).toContain('costas 7 de 10');
});

test('goal perna: legs receive, upper body donates, 3 sets moved', () => {
  const s = proposeSuggestion(SEED_WORKOUTS, 'perna', [], NOW)!;
  const legs = new Set(['quadriceps', 'posteriores', 'panturrilha']);
  const group = (id: string) => byId(SEED_WORKOUTS, id).groups[0];
  for (const c of s.changes) expect(legs.has(group(c.exerciseId))).toBe(c.deltaSets > 0);
  expect(s.changes.filter((c) => c.deltaSets > 0).reduce((n, c) => n + c.deltaSets, 0)).toBe(3);
});

const allAt2 = () => {
  const ws: WorkoutTemplate[] = structuredClone(SEED_WORKOUTS);
  for (const w of ws) for (const e of w.exercises) if (e.groups[0] !== 'abdomen') e.sets = 2;
  return ws;
};

test('never takes an exercise below 2 sets (lateral raises have surplus but all sit at 2)', () => {
  expect(proposeSuggestion(allAt2(), 'perna', [], NOW)).toBeNull();
});

test('abdomen never donates, even with the biggest surplus', () => {
  const ws = allAt2();
  expect(plannedSetsPerGroup(ws).abdomen).toBe(17);
  expect(proposeSuggestion(ws, 'V', [], NOW)).toBeNull();
});

test('never raises an exercise above 5 sets', () => {
  const ws: WorkoutTemplate[] = structuredClone(SEED_WORKOUTS);
  for (const id of ['b2', 'b3', 'a4', 'a5', 'b6']) byId(ws, id).sets = 5;
  expect(proposeSuggestion(ws, 'V', [{ kind: 'v_stalled', text: 'parada' }], NOW)).toBeNull();
});

test('already meeting the targets and no readings → null', () => {
  const s = proposeSuggestion(SEED_WORKOUTS, 'V', [], NOW)!;
  const applied = applySuggestion(SEED_WORKOUTS, s);
  expect(proposeSuggestion(applied, 'V', [], NOW)).toBeNull();
});

test('a v_stalled reading adds need even when the targets are met', () => {
  const applied = applySuggestion(SEED_WORKOUTS, proposeSuggestion(SEED_WORKOUTS, 'V', [], NOW)!);
  const r: BodyReading[] = [{ kind: 'v_stalled', text: 'parada' }];
  const s = proposeSuggestion(applied, 'V', r, NOW)!;
  expect(s).not.toBeNull();
  expect(s.reason).toContain('parada');
  const up = s.changes.filter((c) => c.deltaSets > 0).map((c) => byId(applied, c.exerciseId).groups[0]);
  expect(up.every((g) => g === 'costas' || g === 'ombro_lateral')).toBe(true);
});

test('lagging arm adds biceps and triceps need', () => {
  const s = proposeSuggestion(SEED_WORKOUTS, 'equilibrado', [{ kind: 'lagging', group: 'braco', text: 'braço' }], NOW)!;
  const up = s.changes.filter((c) => c.deltaSets > 0).map((c) => byId(SEED_WORKOUTS, c.exerciseId).groups[0]);
  expect(up).toEqual(expect.arrayContaining(['biceps']));
});

test('applySuggestion changes only the listed sets and keeps the total', () => {
  const s = proposeSuggestion(SEED_WORKOUTS, 'V', [], NOW)!;
  const out = applySuggestion(SEED_WORKOUTS, s);
  expect(total(out)).toBe(total(SEED_WORKOUTS));
  expect(byId(out, 'b2').sets).toBe(5);
  expect(byId(out, 'a1').sets).toBe(3);
  expect(byId(SEED_WORKOUTS, 'b2').sets).toBe(3); // input not mutated
});
