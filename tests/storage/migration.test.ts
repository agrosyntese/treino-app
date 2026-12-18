import { DEFAULT_PROFILE, SEED_WORKOUTS } from '../../src/domain/seed';
import { sessionLabel, trainDaysInRow } from '../../src/domain/workouts';
import { openRepo } from '../../src/storage/db';
import { mkSession } from '../helpers';

test('a v1 database loads with defaults', async () => {
  const name = 'migration-v1';
  const repo = await openRepo(name);
  // a v1-shaped profile (no trainDaysInRow) and a session without a snapshot
  const v1Profile = { ...DEFAULT_PROFILE };
  delete (v1Profile as { trainDaysInRow?: number }).trainDaysInRow;
  await repo.saveProfile(v1Profile);
  await repo.saveWorkouts(SEED_WORKOUTS);
  const v1Session = mkSession('A', '2026-12-10');
  await repo.upsertSession(v1Session);

  const reopened = await openRepo(name);
  const data = await reopened.load();
  expect(trainDaysInRow(data.profile)).toBe(3);
  expect(data.workouts.map((w) => w.id)).toEqual(['A', 'B', 'C']);
  expect(data.sessions).toHaveLength(1);
  expect(sessionLabel(data.sessions[0]!, SEED_WORKOUTS)).toBe('A · Push');
});
