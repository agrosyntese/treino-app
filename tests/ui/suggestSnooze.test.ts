import { openRepo } from '../../src/storage/db';
import { proposeSuggestion } from '../../src/domain/suggestions';
import { SEED_WORKOUTS } from '../../src/domain/seed';
import { refreshSuggestion } from '../../src/ui/suggest';

let k = 0;
async function withOld(status: 'superseded' | 'rejected') {
  const repo = await openRepo(`snooze-${k++}`);
  const d = await repo.load();
  await repo.saveProfile({ ...d.profile, shapeGoal: 'perna' });
  const old = proposeSuggestion(SEED_WORKOUTS, 'perna', [], '2026-12-16T09:00:00.000Z')!;
  await repo.upsertSuggestion({ ...old, status });
  return repo;
}
const NOW = new Date('2026-12-17T12:00:00');

test('a superseded suggestion does not snooze an identical proposal', async () => {
  const repo = await withOld('superseded');
  expect(await refreshSuggestion(repo, NOW)).not.toBeNull();
});
test('an explicitly rejected suggestion still snoozes it', async () => {
  const repo = await withOld('rejected');
  expect(await refreshSuggestion(repo, NOW)).toBeNull();
});
