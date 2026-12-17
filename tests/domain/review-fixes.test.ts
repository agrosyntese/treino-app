import { avgLiftingKcalPerDay, currentCutPlan } from '../../src/domain/cut';
import { cardioForToday } from '../../src/domain/cardioPlan';
import { sessionKcal } from '../../src/domain/energy';
import { parseBackup } from '../../src/storage/backup';
import { DEFAULT_PROFILE, SEED_WORKOUTS } from '../../src/domain/seed';
import { mkSession, mkSets } from '../helpers';

test('I1: lifting average keeps the default until there are 14 days of history', () => {
  const s = [mkSession('A', '2026-12-10', { startedAt: '2026-12-10T18:00:00', endedAt: '2026-12-10T19:00:00', bodyWeightKg: 88 })];
  expect(avgLiftingKcalPerDay(s, '2026-12-17', 88)).toBe(330);
});

test('I3: first week is prorated by the days left', () => {
  const r = cardioForToday([], 1848, '2026-12-17', 88); // Thursday, no history
  expect(r.targetKcal).toBe(1056); // 4/7
  expect(r.kmByType.corrida).toBe(4);
});
test('I3: one session never gets more than 1.5× the normal share', () => {
  const s = [mkSession('A', '2026-12-07', { cardio: { type: 'corrida', km: 3 } })]; // history before this week
  const r = cardioForToday(s, 1848, '2026-12-20', 88); // Sunday, nothing this week
  expect(r.kmByType.corrida).toBe(6); // cap = 1.5 × 1848/5.25 = 528 kcal
  expect(r.capped).toBe(true);
});

test('I4: stored cardio target is clamped to 30 km at the current weight', () => {
  const profile = { ...DEFAULT_PROFILE, goalWeightKg: 80, cutActive: true, foodDeficitKcal: 400, cardioWeeklyKcalTarget: 2700 };
  const p = currentCutPlan({ profile, weightKg: 86, sessions: [], checkins: [], today: '2026-12-17' });
  expect(p.cardioWeeklyKcal).toBe(2580);
});

test('I6: a session left open overnight counts only until the last set + 15 min', () => {
  const sets = mkSets('a1', [[40, 8]]);
  sets[0].doneAt = '2026-12-17T19:00:00';
  const s = mkSession('A', '2026-12-17', { startedAt: '2026-12-17T18:00:00', endedAt: '2026-12-18T08:00:00', bodyWeightKg: 88, sets });
  expect(sessionKcal(s, 88).lifting).toBe(550); // 75 min
});
test('I6: a session with no sets is capped at 3 hours', () => {
  const s = mkSession('A', '2026-12-17', { startedAt: '2026-12-17T08:00:00', endedAt: '2026-12-17T20:00:00', bodyWeightKg: 88 });
  expect(sessionKcal(s, 88).lifting).toBe(1320);
});

test('I5: a backup with a session without id is refused', () => {
  const data = { version: 1, profile: DEFAULT_PROFILE, workouts: SEED_WORKOUTS, sessions: [{ date: '2026-12-01' }], checkins: [], measurements: [], suggestions: [], meta: { lastBackupAt: null, onboarded: true } };
  expect(parseBackup(JSON.stringify(data)).ok).toBe(false);
});
test('I5: a backup without workouts A/B/C is refused', () => {
  const data = { version: 1, profile: DEFAULT_PROFILE, workouts: [], sessions: [], checkins: [], measurements: [], suggestions: [], meta: { lastBackupAt: null, onboarded: true } };
  expect(parseBackup(JSON.stringify(data)).ok).toBe(false);
});
