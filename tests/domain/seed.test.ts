import { SEED_WORKOUTS, DEFAULT_PROFILE, TRAINING_TIPS } from '../../src/domain/seed';

test('three workouts A/B/C with the spreadsheet exercise counts', () => {
  expect(SEED_WORKOUTS.map((w) => w.id)).toEqual(['A', 'B', 'C']);
  expect(SEED_WORKOUTS.map((w) => w.exercises.length)).toEqual([9, 10, 8]);
});
test('exercise ids are unique', () => {
  expect(new Set(SEED_WORKOUTS.flatMap((w) => w.exercises.map((e) => e.id))).size).toBe(27);
});
test('first exercise matches the spreadsheet', () => {
  expect(SEED_WORKOUTS[0].exercises[0]).toMatchObject({
    name: 'Desenvolvimento Militar (Barra)', sets: 3, repMin: 6, repMax: 8, incrementKg: 2.5, restSec: 90,
  });
});
test('calf raise rests 30s', () => {
  expect(SEED_WORKOUTS[2].exercises.find((e) => e.name === 'Panturrilha em Pé')!.restSec).toBe(30);
});
test('bi-sets are flagged on the first exercise of each pair', () => {
  const paired = SEED_WORKOUTS.flatMap((w) => w.exercises.filter((e) => e.pairWithNext).map((e) => e.id));
  expect(paired).toEqual(['a3', 'a7', 'b3', 'b7', 'c3']);
});
test('every exercise has a primary muscle group', () => {
  for (const w of SEED_WORKOUTS) for (const e of w.exercises) expect(e.groups.length).toBeGreaterThan(0);
});
test('default profile and tips', () => {
  expect(DEFAULT_PROFILE).toMatchObject({ vRatioTarget: 1.6, shapeGoal: 'V', foodDeficitKcal: 500, cutActive: false });
  expect(TRAINING_TIPS).toHaveLength(3);
});
