import { suggestLoad } from '../../src/domain/progression';
import { SEED_WORKOUTS } from '../../src/domain/seed';
import { mkSession, mkSets } from '../helpers';

const militar = SEED_WORKOUTS[0].exercises[0]; // 3 x 6-8, inc 2.5
const paralelas = SEED_WORKOUTS[0].exercises[6];
const agach = { ...SEED_WORKOUTS[2].exercises[0], sets: 3 }; // inc 5

test('first time → reason first, weight null', () => {
  const s = suggestLoad(militar, []);
  expect(s.reason).toBe('first');
  expect(s.weightKg).toBeNull();
  expect(s.message).toBe('Primeira vez: escolha a carga');
});
test('all sets hit top of range → up by increment', () => {
  const h = [mkSession('A', '2026-12-10', { sets: mkSets('a1', [[40, 8], [40, 8], [40, 8]]) })];
  const s = suggestLoad(militar, h);
  expect(s).toMatchObject({ reason: 'up', weightKg: 42.5 });
  expect(s.message).toBe('↑ +2,5 kg: fechou 8 reps em todas as séries');
  expect(s.last).toEqual({ weightKg: 40, reps: [8, 8, 8] });
});
test('one set short → hold, target = lowest reps + 1', () => {
  const h = [mkSession('A', '2026-12-10', { sets: mkSets('a1', [[40, 8], [40, 8], [40, 7]]) })];
  expect(suggestLoad(militar, h)).toMatchObject({ reason: 'hold', weightKg: 40, targetReps: 8 });
});
test('two sessions with a set below min → down ~10% rounded to increment', () => {
  const h = [
    mkSession('A', '2026-12-07', { sets: mkSets('a1', [[40, 6], [40, 5], [40, 5]]) }),
    mkSession('A', '2026-12-10', { sets: mkSets('a1', [[40, 6], [40, 5], [40, 4]]) }),
  ];
  expect(suggestLoad(militar, h)).toMatchObject({ reason: 'down', weightKg: 35 });
});
test('down always drops at least one increment', () => {
  const h = [
    mkSession('C', '2026-12-07', { sets: mkSets('c1', [[50, 5], [50, 5], [50, 5]]) }),
    mkSession('C', '2026-12-10', { sets: mkSets('c1', [[50, 5], [50, 4], [50, 4]]) }),
  ];
  expect(suggestLoad(agach, h)).toMatchObject({ reason: 'down', weightKg: 45 });
});
test('only one bad session → hold, not down', () => {
  const h = [
    mkSession('A', '2026-12-07', { sets: mkSets('a1', [[40, 7], [40, 7], [40, 6]]) }),
    mkSession('A', '2026-12-10', { sets: mkSets('a1', [[40, 6], [40, 5], [40, 5]]) }),
  ];
  expect(suggestLoad(militar, h).reason).toBe('hold');
});
test('extras (rest-pause) are ignored for the decision', () => {
  const sets = mkSets('a1', [[40, 8], [40, 8], [40, 7]]);
  sets[2].extras = [{ weightKg: 40, reps: 3 }];
  expect(suggestLoad(militar, [mkSession('A', '2026-12-10', { sets })]).reason).toBe('hold');
});
test('bodyweight exercise → reason bodyweight, target = best last reps', () => {
  const h = [mkSession('A', '2026-12-10', { sets: mkSets('a7', [[null, 14], [null, 12], [null, 10]]) })];
  expect(suggestLoad(paralelas, h)).toMatchObject({ reason: 'bodyweight', weightKg: null, targetReps: 14 });
});
test('uses the most recent session even if the array is unordered', () => {
  const h = [
    mkSession('A', '2026-12-10', { sets: mkSets('a1', [[40, 8], [40, 8], [40, 8]]) }),
    mkSession('A', '2026-12-03', { sets: mkSets('a1', [[37.5, 8], [37.5, 7], [37.5, 7]]) }),
  ];
  expect(suggestLoad(militar, h)).toMatchObject({ reason: 'up', weightKg: 42.5 });
});
test('mixed weights in last session → hold at the last working weight', () => {
  const h = [mkSession('A', '2026-12-10', { sets: mkSets('a1', [[42.5, 8], [40, 8], [40, 8]]) })];
  expect(suggestLoad(militar, h)).toMatchObject({ reason: 'hold', weightKg: 40 });
});
