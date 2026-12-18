import { addDays } from '../../src/domain/dates';
import { nextWorkout, planTrainingDays, trainingDaysPerWeek } from '../../src/domain/rotation';
import { mkSession } from '../helpers';
import { SEED_WORKOUTS as W } from '../../src/domain/seed';
import type { WorkoutTemplate } from '../../src/domain/types';

test('no history → A, no rest', () => {
  expect(nextWorkout([], '2026-12-17', W)).toEqual({ workoutId: 'A', restSuggested: false });
});
test('after A → B', () => {
  expect(nextWorkout([mkSession('A', '2026-12-16')], '2026-12-17', W).workoutId).toBe('B');
});
test('after C → A', () => {
  expect(nextWorkout([mkSession('C', '2026-12-16')], '2026-12-17', W).workoutId).toBe('A');
});
test('three consecutive days → rest suggested, next is A', () => {
  const s = [mkSession('A', '2026-12-14'), mkSession('B', '2026-12-15'), mkSession('C', '2026-12-16')];
  expect(nextWorkout(s, '2026-12-17', W)).toEqual({ workoutId: 'A', restSuggested: true });
});
test('a gap day resets the streak and does not skip a workout', () => {
  const s = [mkSession('A', '2026-12-14'), mkSession('B', '2026-12-16')];
  expect(nextWorkout(s, '2026-12-17', W)).toEqual({ workoutId: 'C', restSuggested: false });
});
test('a session started at 23:50 belongs to its start date', () => {
  const late = mkSession('A', '2026-12-20', { startedAt: '2026-12-20T23:50:00', endedAt: '2026-12-21T01:00:00' });
  const s = [mkSession('B', '2026-12-18'), mkSession('C', '2026-12-19'), late];
  expect(nextWorkout(s, '2026-12-21', W).restSuggested).toBe(true);
});
test('unfinished session (no endedAt) is ignored', () => {
  const s = [mkSession('A', '2026-12-16'), mkSession('B', '2026-12-17', { endedAt: undefined })];
  expect(nextWorkout(s, '2026-12-17', W).workoutId).toBe('B');
});
test('most recent session wins regardless of array order', () => {
  const s = [mkSession('B', '2026-12-16'), mkSession('A', '2026-12-10')];
  expect(nextWorkout(s, '2026-12-17', W).workoutId).toBe('C');
});
test('planTrainingDays continues the streak and inserts the rest day', () => {
  const s = [mkSession('A', '2026-12-14'), mkSession('B', '2026-12-15')];
  expect(planTrainingDays(s, '2026-12-16', '2026-12-20')).toEqual(['2026-12-16', '2026-12-18', '2026-12-19', '2026-12-20']);
});
test('planTrainingDays counts a day already trained', () => {
  const s = [mkSession('A', '2026-12-16')];
  expect(planTrainingDays(s, '2026-12-16', '2026-12-20')).toEqual(['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-20']);
});

const wk = (id: string): WorkoutTemplate => ({ ...W[0], id, name: id });
const days = (n: number, last = '2026-12-16') => Array.from({ length: n }, (_, i) => mkSession('A', addDays(last, -(n - 1 - i))));

test('order follows the list', () => {
  expect(nextWorkout([mkSession('B', '2026-12-16')], '2026-12-17', [wk('B'), wk('A'), wk('C')]).workoutId).toBe('A');
});
test('last done workout was deleted → first of the list', () => {
  expect(nextWorkout([mkSession('Z', '2026-12-16')], '2026-12-17', [wk('B'), wk('A')]).workoutId).toBe('B');
});
test('daysInRow 5 suggests rest after 5 trained days', () => {
  expect(nextWorkout(days(4), '2026-12-17', W, 5).restSuggested).toBe(false);
  expect(nextWorkout(days(5), '2026-12-17', W, 5).restSuggested).toBe(true);
});
test('daysInRow 1 suggests rest after 1 trained day', () => {
  expect(nextWorkout(days(1), '2026-12-17', W, 1).restSuggested).toBe(true);
  expect(nextWorkout([], '2026-12-17', W, 1).restSuggested).toBe(false);
});
test('daysInRow 7 never suggests rest', () => {
  expect(nextWorkout(days(20), '2026-12-17', W, 7).restSuggested).toBe(false);
  expect(planTrainingDays([], '2026-12-14', '2026-12-20', 7)).toHaveLength(7);
});
test('daysInRow is clamped to 1–7', () => {
  expect(nextWorkout(days(1), '2026-12-17', W, 0).restSuggested).toBe(true);
  expect(nextWorkout(days(20), '2026-12-17', W, 99).restSuggested).toBe(false);
});
test('planTrainingDays with 1 on / 1 off alternates', () => {
  expect(planTrainingDays([], '2026-12-14', '2026-12-17', 1)).toEqual(['2026-12-14', '2026-12-16']);
});
test('trainingDaysPerWeek', () => {
  expect(trainingDaysPerWeek(1)).toBe(3.5);
  expect(trainingDaysPerWeek(3)).toBe(5.25);
  expect(trainingDaysPerWeek(6)).toBe(6);
  expect(trainingDaysPerWeek(7)).toBe(7);
  expect(trainingDaysPerWeek(0)).toBe(3.5);
  expect(trainingDaysPerWeek(NaN)).toBe(5.25);
});
