import { render, screen, fireEvent, waitFor } from '@testing-library/preact';
import { vi } from 'vitest';

const hooks = vi.hoisted(() => ({ failWorkouts: false, failProfile: false }));
vi.mock('../../src/ui/device', () => ({ restEndAlert: vi.fn(), primeAudio: vi.fn(), acquireWakeLock: vi.fn(async () => () => {}) }));
vi.mock('../../src/storage/db', async (orig) => {
  const m = await orig<typeof import('../../src/storage/db')>();
  return {
    ...m,
    openRepo: async (name?: string) => {
      const repo = await m.openRepo(name);
      const saveWorkouts = repo.saveWorkouts.bind(repo);
      const saveProfile = repo.saveProfile.bind(repo);
      repo.saveWorkouts = async (w) => {
        if (hooks.failWorkouts) throw new Error('disk full');
        return saveWorkouts(w);
      };
      repo.saveProfile = async (p) => {
        if (hooks.failProfile) throw new Error('disk full');
        return saveProfile(p);
      };
      return repo;
    },
  };
});
import { App } from '../../src/ui/App';
import { openRepo } from '../../src/storage/db';

const ERROR = 'Não foi possível salvar: tente de novo.';
let k = 0;
async function open() {
  const name = `mywk-err-${k++}`;
  const repo = await openRepo(name);
  await repo.load();
  await repo.setMeta({ onboarded: true, lastBackupAt: '2026-12-16T10:00:00.000Z' });
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ajustes' }));
  await screen.findAllByTestId('workout-card');
  return repo;
}

test('add, reorder, delete and save each show the error toast when the save fails', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  const repo = await open();
  hooks.failWorkouts = true;
  for (const name of ['+ Novo treino (D)', 'Descer treino A', 'Apagar treino C']) {
    fireEvent.click(screen.getByRole('button', { name }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(ERROR));
    fireEvent.click(screen.getByRole('alert'));
  }
  fireEvent.click(screen.getByRole('button', { name: 'Abrir treino A' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Salvar treino' }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(ERROR));
  hooks.failWorkouts = false;
  expect((await repo.load()).workouts).toHaveLength(3);
});

test('days in a row shows the error toast when the save fails', async () => {
  const repo = await open();
  hooks.failProfile = true;
  fireEvent.click(screen.getByRole('button', { name: 'Aumentar dias seguidos' }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(ERROR));
  hooks.failProfile = false;
  expect((await repo.load()).profile.trainDaysInRow).toBeUndefined();
});
