import { openRepo } from '../../src/storage/db';
import { mkSession, mkSets } from '../helpers';

let k = 0;
const name = () => `test-db-${Date.now()}-${k++}`;

test('first load seeds A/B/C and the default profile', async () => {
  const repo = await openRepo(name());
  const d = await repo.load();
  expect(d.version).toBe(2);
  expect(d.workouts.map((w) => w.id)).toEqual(['A', 'B', 'C']);
  expect(d.profile.vRatioTarget).toBe(1.6);
  expect(d.meta).toEqual({ lastBackupAt: null, onboarded: false });
  expect(d.sessions).toEqual([]);
});

test('a session saved after each set survives reopening the repo', async () => {
  const db = name();
  const repo = await openRepo(db);
  const s = mkSession('A', '2026-12-17', { endedAt: undefined, sets: mkSets('a1', [[40, 8]]) });
  await repo.upsertSession(s);
  await repo.upsertSession({ ...s, sets: mkSets('a1', [[40, 8], [40, 7]]) });
  const reopened = await openRepo(db);
  const active = await reopened.activeSession();
  expect(active?.id).toBe(s.id);
  expect(active?.sets).toHaveLength(2);
});

test('a finished session is not active', async () => {
  const repo = await openRepo(name());
  await repo.upsertSession(mkSession('A', '2026-12-17'));
  expect(await repo.activeSession()).toBeNull();
});

test('checkin upsert replaces the same week', async () => {
  const repo = await openRepo(name());
  await repo.upsertCheckin({ weekStart: '2026-12-14', weightKg: 88, avgIntakeKcal: null });
  await repo.upsertCheckin({ weekStart: '2026-12-14', weightKg: 87.6, avgIntakeKcal: 2100 });
  const d = await repo.load();
  expect(d.checkins).toEqual([{ weekStart: '2026-12-14', weightKg: 87.6, avgIntakeKcal: 2100 }]);
});

test('profile, workouts, measurements, suggestions and meta persist', async () => {
  const db = name();
  const repo = await openRepo(db);
  const d = await repo.load();
  await repo.saveProfile({ ...d.profile, age: 41 });
  await repo.saveWorkouts(d.workouts.slice(0, 1));
  await repo.addMeasurement({ date: '2026-12-01', ombro: 120, peito: 105, cintura: 85, braco: 38, coxa: 60, panturrilha: 39 });
  await repo.upsertSuggestion({ id: 'x', createdAt: '2026-12-01', reason: 'r', changes: [], status: 'pending' });
  await repo.setMeta({ onboarded: true });
  const r = await (await openRepo(db)).load();
  expect(r.profile.age).toBe(41);
  expect(r.workouts).toHaveLength(1);
  expect(r.measurements).toHaveLength(1);
  expect(r.suggestions[0].status).toBe('pending');
  expect(r.meta).toEqual({ lastBackupAt: null, onboarded: true });
});

test('replaceAll swaps everything', async () => {
  const repo = await openRepo(name());
  await repo.upsertSession(mkSession('A', '2026-12-10'));
  const d = await repo.load();
  await repo.replaceAll({ ...d, sessions: [mkSession('C', '2026-12-11')], checkins: [] });
  const r = await repo.load();
  expect(r.sessions.map((s) => s.workoutId)).toEqual(['C']);
});

test('I5: replaceAll with a bad item throws and keeps the old data', async () => {
  const repo = await openRepo(name());
  await repo.upsertSession(mkSession('A', '2026-12-10'));
  const d = await repo.load();
  const bad = { ...d, sessions: [{ date: 'x' } as never] };
  await expect(repo.replaceAll(bad)).rejects.toBeTruthy();
  expect((await repo.load()).sessions.map((s) => s.workoutId)).toEqual(['A']);
});

test('I6: deleteSession removes a session', async () => {
  const repo = await openRepo(name());
  const s = mkSession('A', '2026-12-17', { endedAt: undefined });
  await repo.upsertSession(s);
  await repo.deleteSession(s.id);
  expect(await repo.activeSession()).toBeNull();
});
