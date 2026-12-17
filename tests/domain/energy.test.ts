import { bmrMifflin, liftingKcal, cardioKcal, kmForKcal, sessionKcal } from '../../src/domain/energy';
import { mkSession } from '../helpers';

test('Mifflin-St Jeor for a man', () => {
  expect(bmrMifflin({ sex: 'M', weightKg: 88, heightCm: 175, age: 30 })).toBe(1828.75);
});
test('Mifflin-St Jeor for a woman uses −161', () => {
  expect(bmrMifflin({ sex: 'F', weightKg: 60, heightCm: 165, age: 30 })).toBe(1320.25);
});
test('lifting = MET 5 × kg × hours', () => {
  expect(liftingKcal(88, 60)).toBe(440);
});
test('cardio kcal per kg per km by type', () => {
  expect(cardioKcal('corrida', 21, 88)).toBe(1848);
  expect(cardioKcal('caminhada', 10, 80)).toBe(440);
  expect(cardioKcal('caminhada_inclinada', 10, 80)).toBe(600);
});
test('kmForKcal inverts with one decimal', () => {
  expect(kmForKcal('caminhada', 440, 80)).toBe(10);
  expect(kmForKcal('corrida', 308, 88)).toBe(3.5);
});
test('sessionKcal: lifting time excludes cardio time (given minutes)', () => {
  const s = mkSession('A', '2026-12-17', {
    startedAt: '2026-12-17T18:00:00', endedAt: '2026-12-17T19:15:00', bodyWeightKg: 88, cardio: { type: 'corrida', km: 4, minutes: 25 },
  });
  expect(sessionKcal(s, 80)).toEqual({ lifting: 367, cardio: 352, total: 719 });
});
test('sessionKcal: without cardio minutes, estimates 6 min/km running', () => {
  const s = mkSession('A', '2026-12-17', {
    startedAt: '2026-12-17T18:00:00', endedAt: '2026-12-17T19:15:00', bodyWeightKg: 88, cardio: { type: 'corrida', km: 4 },
  });
  expect(sessionKcal(s, 80)).toEqual({ lifting: 374, cardio: 352, total: 726 });
});
test('sessionKcal: no cardio → all time is lifting', () => {
  const s = mkSession('A', '2026-12-17', { startedAt: '2026-12-17T18:00:00', endedAt: '2026-12-17T19:15:00', bodyWeightKg: 88 });
  expect(sessionKcal(s, 80)).toEqual({ lifting: 550, cardio: 0, total: 550 });
});
test('sessionKcal falls back to the given weight and ignores unfinished sessions', () => {
  const s = mkSession('A', '2026-12-17', { bodyWeightKg: null, endedAt: undefined });
  expect(sessionKcal(s, 80)).toEqual({ lifting: 0, cardio: 0, total: 0 });
});
