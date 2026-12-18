import { render, screen, fireEvent, waitFor } from '@testing-library/preact';
import { afterEach, vi } from 'vitest';

const hooks = vi.hoisted(() => ({ failSession: false, failWorkouts: false, failDelete: false }));
vi.mock('../../src/ui/device', () => ({ restEndAlert: vi.fn(), primeAudio: vi.fn(), acquireWakeLock: vi.fn(async () => () => {}) }));
vi.mock('../../src/storage/db', async (orig) => {
  const m = await orig<typeof import('../../src/storage/db')>();
  return {
    ...m,
    openRepo: async (name?: string) => {
      const repo = await m.openRepo(name);
      const upsertSession = repo.upsertSession.bind(repo);
      const saveWorkouts = repo.saveWorkouts.bind(repo);
      const deleteSession = repo.deleteSession.bind(repo);
      // each flag makes the next call reject once
      repo.upsertSession = async (s) => {
        if (hooks.failSession) { hooks.failSession = false; throw new Error('disk full'); }
        return upsertSession(s);
      };
      repo.saveWorkouts = async (w) => {
        if (hooks.failWorkouts) { hooks.failWorkouts = false; throw new Error('disk full'); }
        return saveWorkouts(w);
      };
      repo.deleteSession = async (id) => {
        if (hooks.failDelete) { hooks.failDelete = false; throw new Error('disk full'); }
        return deleteSession(id);
      };
      return repo;
    },
  };
});
import { App } from '../../src/ui/App';
import { openRepo } from '../../src/storage/db';
import { SAVE_ERROR } from '../../src/ui/ctx';
import { mkSession, mkSets } from '../helpers';

afterEach(() => {
  hooks.failSession = hooks.failWorkouts = hooks.failDelete = false;
  vi.restoreAllMocks();
});

let k = 0;
async function seeded() {
  const name = `save-err-${k++}`;
  const repo = await openRepo(name);
  await repo.load();
  await repo.setMeta({ onboarded: true, lastBackupAt: '2026-12-16T10:00:00.000Z' });
  return { name, repo };
}

test('Começar treino: a failed save shows the error toast and stays on Treino', async () => {
  const { name, repo } = await seeded();
  render(<App dbName={name} today="2026-12-17" />);
  hooks.failSession = true;
  fireEvent.click(await screen.findByRole('button', { name: 'Começar treino' }));
  expect((await screen.findByRole('alert')).textContent).toContain(SAVE_ERROR);
  expect(screen.queryByRole('button', { name: 'Finalizar treino' })).toBeNull();
  expect(await repo.activeSession()).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Começar treino' }));
  expect(await screen.findByRole('button', { name: 'Finalizar treino' })).toBeTruthy();
});

test('Trocar exercício: a failed save shows the error toast and keeps the swap panel usable', async () => {
  const { name, repo } = await seeded();
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Começar treino' }));
  await screen.findByRole('button', { name: 'Finalizar treino' });
  fireEvent.click(screen.getByRole('button', { name: 'Trocar Supino Inclinado (Barra)' }));
  fireEvent.input(screen.getByLabelText('Novo exercício no lugar de Supino Inclinado (Barra)'), { target: { value: 'Supino Inclinado (Smith)' } });
  hooks.failWorkouts = true;
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar troca' }));
  expect((await screen.findByRole('alert')).textContent).toContain(SAVE_ERROR);
  const field = screen.getByLabelText('Novo exercício no lugar de Supino Inclinado (Barra)') as HTMLInputElement;
  expect(field.value).toBe('Supino Inclinado (Smith)');
  expect((await repo.load()).workouts[0].exercises[1].name).toBe('Supino Inclinado (Barra)');
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar troca' }));
  expect(await screen.findByRole('heading', { name: /Supino Inclinado \(Smith\)/ })).toBeTruthy();
});

test('Histórico Apagar: a failed delete shows the error toast and keeps the row', async () => {
  const { name, repo } = await seeded();
  await repo.upsertSession(mkSession('A', '2026-12-15', { sets: mkSets('a1', [[40, 8]]) }));
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Análise' }));
  await screen.findAllByTestId('session-row');
  hooks.failDelete = true;
  fireEvent.click(screen.getByRole('button', { name: 'Apagar treino A de 15/12' }));
  expect((await screen.findByRole('alert')).textContent).toContain(SAVE_ERROR);
  expect(screen.getAllByTestId('session-row')).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Apagar treino A de 15/12' }));
  await waitFor(() => expect(screen.queryAllByTestId('session-row')).toHaveLength(0));
});
