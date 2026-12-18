import { cardioForToday } from '../../src/domain/cardioPlan';
import { kmForKcal } from '../../src/domain/energy';
import { mkSession } from '../helpers';

const withCardio = (w: 'A' | 'B' | 'C', date: string, km: number) => mkSession(w, date, { bodyWeightKg: 88, cardio: { type: 'corrida', km } });

test('fresh week on Monday spreads the target over 6 training days', () => {
  const r = cardioForToday([], 1848, '2026-12-14', 88);
  expect(r.sessionsLeft).toBe(6);
  expect(r.kmByType.corrida).toBe(3.5);
  expect(r.met).toBe(false);
});

test('Thursday after three sessions: rest today, 3 sessions left', () => {
  const s = [withCardio('A', '2026-12-14', 4), withCardio('B', '2026-12-15', 4), withCardio('C', '2026-12-16', 4)];
  const r = cardioForToday(s, 1848, '2026-12-17', 88);
  expect(r).toMatchObject({ doneKcal: 1056, remainingKcal: 792, sessionsLeft: 3 });
  expect(r.kmByType.corrida).toBe(3);
});

test('walking needs about 1.8× the running distance', () => {
  const r = cardioForToday([], 1848, '2026-12-14', 88);
  expect(r.kmByType.caminhada).toBe(6.4);
  expect(r.kmByType.caminhada_inclinada).toBe(4.7);
});

test('target already met → 0 km', () => {
  const s = [withCardio('A', '2026-12-14', 10), withCardio('B', '2026-12-15', 11)];
  const r = cardioForToday(s, 1848, '2026-12-16', 88);
  expect(r.met).toBe(true);
  expect(r.kmByType.corrida).toBe(0);
});

test('a session that started Sunday 23:50 belongs to the previous week', () => {
  const late = mkSession('A', '2026-12-20', { startedAt: '2026-12-20T23:50:00', endedAt: '2026-12-21T00:40:00', cardio: { type: 'corrida', km: 4 } });
  expect(cardioForToday([late], 1848, '2026-12-21', 88).doneKcal).toBe(0);
  expect(cardioForToday([late], 1848, '2026-12-20', 88).doneKcal).toBe(352);
});

test('if today is already trained, planning starts tomorrow; no days left → remaining capped in one', () => {
  const s = [withCardio('C', '2026-12-07', 4), withCardio('A', '2026-12-20', 2)];
  const r = cardioForToday(s, 1848, '2026-12-20', 88);
  expect(r.sessionsLeft).toBe(0);
  expect(r.remainingKcal).toBe(1672);
  expect(r.kmByType.corrida).toBe(6);
  expect(r.capped).toBe(true);
});

test('cardio cap with daysInRow 7 is 1.5 × target / 7', () => {
  const s = [withCardio('A', '2026-12-14', 10), withCardio('B', '2026-12-15', 0.1)];
  const r = cardioForToday(s, 1848, '2026-12-20', 88, 7);
  expect(r.capped).toBe(true);
  expect(r.kmByType.corrida).toBe(kmForKcal('corrida', 396, 88));
});
test('daysInRow 1 and 7 give finite results', () => {
  for (const d of [1, 7]) {
    const r = cardioForToday([], 1848, '2026-12-14', 88, d);
    expect(Number.isFinite(r.kmByType.corrida)).toBe(true);
    expect(r.sessionsLeft).toBeGreaterThan(0);
  }
  expect(cardioForToday([], 1848, '2026-12-14', 88, 7).sessionsLeft).toBe(7);
});
