import { nextWorkout, planTrainingDays } from '../../src/domain/rotation';
import { mkSession } from '../helpers';

test('no history → A, no rest', () => {
  expect(nextWorkout([], '2026-12-17')).toEqual({ workoutId: 'A', restSuggested: false });
});
test('after A → B', () => {
  expect(nextWorkout([mkSession('A', '2026-12-16')], '2026-12-17').workoutId).toBe('B');
});
test('after C → A', () => {
  expect(nextWorkout([mkSession('C', '2026-12-16')], '2026-12-17').workoutId).toBe('A');
});
test('three consecutive days → rest suggested, next is A', () => {
  const s = [mkSession('A', '2026-12-14'), mkSession('B', '2026-12-15'), mkSession('C', '2026-12-16')];
  expect(nextWorkout(s, '2026-12-17')).toEqual({ workoutId: 'A', restSuggested: true });
});
test('a gap day resets the streak and does not skip a workout', () => {
  const s = [mkSession('A', '2026-12-14'), mkSession('B', '2026-12-16')];
  expect(nextWorkout(s, '2026-12-17')).toEqual({ workoutId: 'C', restSuggested: false });
});
test('a session started at 23:50 belongs to its start date', () => {
  const late = mkSession('A', '2026-12-20', { startedAt: '2026-12-20T23:50:00', endedAt: '2026-12-21T01:00:00' });
  const s = [mkSession('B', '2026-12-18'), mkSession('C', '2026-12-19'), late];
  expect(nextWorkout(s, '2026-12-21').restSuggested).toBe(true);
});
test('unfinished session (no endedAt) is ignored', () => {
  const s = [mkSession('A', '2026-12-16'), mkSession('B', '2026-12-17', { endedAt: undefined })];
  expect(nextWorkout(s, '2026-12-17').workoutId).toBe('B');
});
test('most recent session wins regardless of array order', () => {
  const s = [mkSession('B', '2026-12-16'), mkSession('A', '2026-12-10')];
  expect(nextWorkout(s, '2026-12-17').workoutId).toBe('C');
});
test('planTrainingDays continues the streak and inserts the rest day', () => {
  const s = [mkSession('A', '2026-12-14'), mkSession('B', '2026-12-15')];
  expect(planTrainingDays(s, '2026-12-16', '2026-12-20')).toEqual(['2026-12-16', '2026-12-18', '2026-12-19', '2026-12-20']);
});
test('planTrainingDays counts a day already trained', () => {
  const s = [mkSession('A', '2026-12-16')];
  expect(planTrainingDays(s, '2026-12-16', '2026-12-20')).toEqual(['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-20']);
});
