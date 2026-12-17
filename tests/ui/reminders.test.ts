import { dueReminders } from '../../src/ui/reminders';
import { DEFAULT_PROFILE, SEED_WORKOUTS } from '../../src/domain/seed';
import type { AppData } from '../../src/storage/db';

const base: AppData = {
  version: 1, profile: DEFAULT_PROFILE, workouts: SEED_WORKOUTS, sessions: [], checkins: [], measurements: [], suggestions: [],
  meta: { lastBackupAt: null, onboarded: true },
};
const m = (date: string) => ({ date, ombro: 120, peito: 105, cintura: 85, braco: 38, coxa: 60, panturrilha: 39 });

test('fresh install → all three reminders', () => {
  expect(dueReminders(base, '2026-12-17')).toEqual(['checkin', 'measurements', 'backup']);
});
test('everything recent → none', () => {
  const d = { ...base, checkins: [{ weekStart: '2026-12-14', weightKg: 88, avgIntakeKcal: null }], measurements: [m('2026-12-07')],
    meta: { lastBackupAt: '2026-12-14T10:00:00.000Z', onboarded: true } };
  expect(dueReminders(d, '2026-12-17')).toEqual([]);
});
test('measurement 28 days old → measurements reminder', () => {
  const d = { ...base, checkins: [{ weekStart: '2026-12-14', weightKg: 88, avgIntakeKcal: null }], measurements: [m('2026-11-19')],
    meta: { lastBackupAt: '2026-12-14T10:00:00.000Z', onboarded: true } };
  expect(dueReminders(d, '2026-12-17')).toEqual(['measurements']);
});
test('no check-in this week → checkin reminder', () => {
  const d = { ...base, checkins: [{ weekStart: '2026-12-07', weightKg: 88, avgIntakeKcal: null }], measurements: [m('2026-12-07')],
    meta: { lastBackupAt: '2026-12-14T10:00:00.000Z', onboarded: true } };
  expect(dueReminders(d, '2026-12-17')).toEqual(['checkin']);
});
test('backup 7 days old → backup reminder', () => {
  const d = { ...base, checkins: [{ weekStart: '2026-12-14', weightKg: 88, avgIntakeKcal: null }], measurements: [m('2026-12-07')],
    meta: { lastBackupAt: '2026-12-10T10:00:00.000Z', onboarded: true } };
  expect(dueReminders(d, '2026-12-17')).toEqual(['backup']);
});
