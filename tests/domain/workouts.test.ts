import { SEED_WORKOUTS } from '../../src/domain/seed';
import { MAX_WORKOUTS, sessionLabel, sessionLetter, trainDaysInRow, workoutLetter } from '../../src/domain/workouts';
import { DEFAULT_PROFILE } from '../../src/domain/seed';
import { mkSession } from '../helpers';

const byId = (id: string) => SEED_WORKOUTS.find((w) => w.id === id)!;

test('MAX_WORKOUTS is 6', () => {
  expect(MAX_WORKOUTS).toBe(6);
});

test('workoutLetter follows position', () => {
  const reordered = [byId('C'), byId('A'), byId('B')];
  expect(workoutLetter(reordered, 'C')).toBe('A');
  expect(workoutLetter(reordered, 'B')).toBe('C');
  expect(workoutLetter(reordered, 'zz')).toBeNull();
});

test('sessionLabel prefers the snapshot', () => {
  const s = mkSession('x9', '2026-12-10', { workoutLetter: 'D', workoutName: 'Core' });
  expect(sessionLabel(s, SEED_WORKOUTS)).toBe('D · Core');
});

test('sessionLabel falls back to the current workout, then to the raw id', () => {
  expect(sessionLabel(mkSession('B', '2026-12-10'), SEED_WORKOUTS)).toMatch(/^B · /);
  expect(sessionLabel(mkSession('x9', '2026-12-10'), SEED_WORKOUTS)).toBe('Treino x9');
});

test('trainDaysInRow defaults to 3', () => {
  expect(trainDaysInRow(DEFAULT_PROFILE)).toBe(3);
  expect(trainDaysInRow({ ...DEFAULT_PROFILE, trainDaysInRow: 5 })).toBe(5);
});

test('sessionLetter: snapshot first, then the current position, then the raw id', () => {
  expect(sessionLetter(mkSession('B', '2026-12-01', { workoutLetter: 'D' }), SEED_WORKOUTS)).toBe('D');
  expect(sessionLetter(mkSession('B', '2026-12-01'), SEED_WORKOUTS)).toBe('B');
  expect(sessionLetter(mkSession('w-gone', '2026-12-01'), SEED_WORKOUTS)).toBe('w-gone');
});
