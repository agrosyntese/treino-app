import { openRepo } from '../../src/storage/db';
import { proposeSuggestion } from '../../src/domain/suggestions';
import { SEED_WORKOUTS } from '../../src/domain/seed';
import { discardStale, refreshSuggestion } from '../../src/ui/suggest';
import type { Suggestion } from '../../src/domain/types';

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

const V1: Suggestion = {
  id: 'sug-v1', createdAt: '2026-11-01T09:00:00.000Z', status: 'pending',
  reason: 'Shape em V: costas 8 de 10 séries/ciclo. → +2 em costas, −1 em peito, −1 em posteriores.',
  changes: [{ workoutId: 'B', exerciseId: 'b2', deltaSets: 2 }, { workoutId: 'A', exerciseId: 'a3', deltaSets: -1 }, { workoutId: 'C', exerciseId: 'c3', deltaSets: -1 }],
};

test('a pending v1 suggestion ("séries/ciclo") is superseded on refresh and a v2 proposal takes its place', async () => {
  const repo = await openRepo(`snooze-${k++}`);
  await repo.load();
  await repo.upsertSuggestion(V1);
  const s = await refreshSuggestion(repo, NOW);
  expect(s).not.toBeNull();
  expect(s!.reason).toContain('séries/semana');
  const d = await repo.load();
  expect(d.suggestions.find((x) => x.id === 'sug-v1')!.status).toBe('superseded');
  expect(d.suggestions.filter((x) => x.status === 'pending')).toHaveLength(1);
});

test('a v1 pending suggestion does not block or snooze the v2 proposal with the same changes', async () => {
  const repo = await openRepo(`snooze-${k++}`);
  await repo.load();
  const v2 = proposeSuggestion(SEED_WORKOUTS, 'V', [], '2026-12-17T09:00:00.000Z')!;
  await repo.upsertSuggestion({ ...V1, changes: v2.changes });
  expect((await refreshSuggestion(repo, NOW))?.reason).toBe(v2.reason);
});

test('a pending proposal for a deleted workout is superseded, not rejected (no snooze, not listed as Recusado)', async () => {
  const repo = await openRepo(`snooze-${k++}`);
  const d = await repo.load();
  await repo.upsertSuggestion({ ...V1, id: 'sug-gone', reason: 'Shape em V: costas 14,9 de 18 séries/semana. → +1 em costas.', changes: [{ workoutId: 'Z', exerciseId: 'z1', deltaSets: 1 }] });
  await discardStale(repo, await repo.load());
  expect((await repo.load()).suggestions.find((x) => x.id === 'sug-gone')!.status).toBe('superseded');
  expect(d.workouts.some((w) => w.id === 'Z')).toBe(false);
});
