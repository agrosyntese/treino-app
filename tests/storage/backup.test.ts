import { serializeBackup, parseBackup, restoreBackup } from '../../src/storage/backup';
import { openRepo } from '../../src/storage/db';
import { mkSession } from '../helpers';

let k = 0;
async function sample() {
  const repo = await openRepo(`backup-${k++}`);
  await repo.upsertSession(mkSession('A', '2026-12-10'));
  return { repo, data: await repo.load() };
}

test('serialize → parse round-trip keeps the data', async () => {
  const { data } = await sample();
  const file = serializeBackup(data, new Date(2026, 11, 17, 9));
  expect(file.filename).toBe('treino-backup-2026-12-17.json');
  const r = parseBackup(file.json);
  expect(r).toEqual({ ok: true, data });
});

test('invalid JSON is rejected with a message', () => {
  expect(parseBackup('{oops')).toEqual({ ok: false, error: 'Arquivo inválido: não é um backup do app.' });
});

test('other versions or missing collections are rejected', async () => {
  const { data } = await sample();
  expect(parseBackup(JSON.stringify({ ...data, version: 2 })).ok).toBe(false);
  const { sessions: _s, ...noSessions } = data;
  expect(parseBackup(JSON.stringify(noSessions)).ok).toBe(false);
});

test('a failed import leaves the current data untouched', async () => {
  const { repo, data } = await sample();
  const r = await restoreBackup(repo, '{"version":1}');
  expect(r.ok).toBe(false);
  expect(await repo.load()).toEqual(data);
});

test('a valid import replaces the data', async () => {
  const { repo, data } = await sample();
  const other = { ...data, sessions: [mkSession('C', '2026-12-12')] };
  const r = await restoreBackup(repo, JSON.stringify(other));
  expect(r.ok).toBe(true);
  expect((await repo.load()).sessions.map((s) => s.workoutId)).toEqual(['C']);
});
