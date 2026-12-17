import { tonnage, sessionTonnage, weeklyTonnage, plannedSetsPerGroup, doneSetsPerGroup } from '../../src/domain/volume';
import { SEED_WORKOUTS } from '../../src/domain/seed';
import { mkSession, mkSets } from '../helpers';

test('tonnage = Σ weight × reps', () => {
  expect(tonnage(mkSets('a1', [[40, 8], [40, 8], [40, 7]]))).toBe(920);
});
test('extras count and null weight/reps count as 0', () => {
  const sets = mkSets('a1', [[40, 8], [null, 12], [40, null]]);
  sets[0].extras = [{ weightKg: 32, reps: 5 }];
  expect(tonnage(sets)).toBe(480);
});
test('sessionTonnage sums all exercises', () => {
  expect(sessionTonnage(mkSession('A', '2026-12-17', { sets: [...mkSets('a1', [[40, 8]]), ...mkSets('a2', [[50, 10]])] }))).toBe(820);
});
test('weeklyTonnage uses the Monday-based week and finished sessions', () => {
  const s = [
    mkSession('A', '2026-12-13', { sets: mkSets('a1', [[40, 10]]) }), // Sunday, previous week
    mkSession('B', '2026-12-14', { sets: mkSets('b2', [[50, 10]]) }),
    mkSession('C', '2026-12-20', { sets: mkSets('c1', [[100, 5]]) }),
    mkSession('A', '2026-12-17', { endedAt: undefined, sets: mkSets('a1', [[40, 10]]) }),
  ];
  expect(weeklyTonnage(s, '2026-12-14')).toBe(1000);
});
test('planned sets per primary group for the spreadsheet', () => {
  expect(plannedSetsPerGroup(SEED_WORKOUTS)).toMatchObject({
    peito: 10, costas: 7, ombro_lateral: 9, ombro_posterior: 7, ombro_frontal: 3,
    quadriceps: 10, posteriores: 11, panturrilha: 5, biceps: 6, triceps: 6, abdomen: 17, gluteos: 0, lombar: 0,
  });
});
test('done sets per primary group in a date range', () => {
  const s = [mkSession('A', '2026-12-14', { sets: [...mkSets('a1', [[40, 8], [40, 8]]), ...mkSets('a2', [[50, 10]])] })];
  const r = doneSetsPerGroup(s, SEED_WORKOUTS, '2026-12-14', '2026-12-20');
  expect(r.ombro_frontal).toBe(2);
  expect(r.peito).toBe(1);
  expect(r.costas).toBe(0);
});
