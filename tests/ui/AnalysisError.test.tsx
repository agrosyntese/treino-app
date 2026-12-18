import { render, screen, fireEvent } from '@testing-library/preact';
import { vi } from 'vitest';

const hooks = vi.hoisted(() => ({ failSuggestion: false }));
vi.mock('../../src/ui/device', () => ({ restEndAlert: vi.fn(), primeAudio: vi.fn(), acquireWakeLock: vi.fn(async () => () => {}) }));
vi.mock('../../src/storage/db', async (orig) => {
  const m = await orig<typeof import('../../src/storage/db')>();
  return {
    ...m,
    openRepo: async (name?: string) => {
      const repo = await m.openRepo(name);
      const upsert = repo.upsertSuggestion.bind(repo);
      repo.upsertSuggestion = async (s) => {
        if (hooks.failSuggestion) {
          hooks.failSuggestion = false; // reject once
          throw new Error('disk full');
        }
        return upsert(s);
      };
      return repo;
    },
  };
});
import { App } from '../../src/ui/App';
import { openRepo } from '../../src/storage/db';
import { SEED_WORKOUTS } from '../../src/domain/seed';

test('Sugerir ajuste shows the error toast when saving the suggestion fails, and works on retry', async () => {
  const repo = await openRepo('analysis-err');
  await repo.load();
  await repo.setMeta({ onboarded: true, lastBackupAt: '2026-12-16T10:00:00.000Z' });
  const ws = structuredClone(SEED_WORKOUTS);
  ws.flatMap((w) => w.exercises).find((e) => e.id === 'c6')!.sets = 3;
  await repo.saveWorkouts(ws);
  render(<App dbName="analysis-err" today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Análise' }));
  hooks.failSuggestion = true;
  fireEvent.click(await screen.findByRole('button', { name: 'Sugerir ajuste panturrilha' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível salvar: tente de novo.');
  fireEvent.click(screen.getByRole('button', { name: 'Sugerir ajuste panturrilha' }));
  expect(await screen.findByRole('button', { name: 'Aplicar' })).toBeTruthy();
});
