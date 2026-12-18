import { workoutMinutes } from '../../src/domain/workoutTime';
import { restAfter } from '../../src/ui/screens/sessionLogic';
import { restAfter as restAfterDomain } from '../../src/domain/workoutTime';
import { SEED_WORKOUTS } from '../../src/domain/seed';
import type { ExerciseTemplate, WorkoutTemplate } from '../../src/domain/types';

const ex = (e: Partial<ExerciseTemplate> & Pick<ExerciseTemplate, 'id'>): ExerciseTemplate => ({
  name: e.id, kind: 'weighted', sets: 3, repMin: 8, repMax: 10, groups: ['peito'], incrementKg: 2.5, restSec: 90, ...e,
});
const wk = (exercises: ExerciseTemplate[]): WorkoutTemplate => ({ id: 'A', name: 'T', focus: '', kcalLabel: '', cardioNote: '', exercises });

test('workoutMinutes counts work, rest and bi-sets', () => {
  const w = wk([
    ex({ id: 'a', sets: 3, restSec: 90, pairWithNext: true }),
    ex({ id: 'b', sets: 3, restSec: 60 }),
    ex({ id: 'c', kind: 'timed', sets: 2, seconds: 45, repMin: null, repMax: null, restSec: 60 }),
  ]);
  expect(workoutMinutes(w)).toBe(10);
});

test('seed workout A takes between 50 and 90 minutes', () => {
  const m = workoutMinutes(SEED_WORKOUTS.find((w) => w.id === 'A')!);
  expect(m).toBeGreaterThanOrEqual(50);
  expect(m).toBeLessThanOrEqual(90);
});

test('restAfter lives in the domain and is still exported by sessionLogic', () => {
  expect(restAfter).toBe(restAfterDomain);
});
