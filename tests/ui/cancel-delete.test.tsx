import { render, screen, fireEvent, waitFor } from '@testing-library/preact';
import { vi } from 'vitest';

vi.mock('../../src/ui/device', () => ({ restEndAlert: vi.fn(), primeAudio: vi.fn(), acquireWakeLock: vi.fn(async () => () => {}) }));
import { App } from '../../src/ui/App';
import { openRepo } from '../../src/storage/db';
import { mkSession, mkSets } from '../helpers';

let k = 0;
async function seeded() {
  const name = `cancel-del-${k++}`;
  const repo = await openRepo(name);
  const d = await repo.load();
  await repo.setMeta({ onboarded: true, lastBackupAt: '2026-12-16T10:00:00.000Z' });
  await repo.saveProfile({ ...d.profile, age: 30, heightCm: 175 });
  await repo.upsertCheckin({ weekStart: '2026-12-14', weightKg: 88, avgIntakeKcal: null });
  return { name, repo };
}

async function startAndLogOneSet(name: string) {
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Começar treino' }));
  fireEvent.input(await screen.findByLabelText('Peso Desenvolvimento Militar (Barra) série 1'), { target: { value: '40' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar Desenvolvimento Militar (Barra) série 1' }));
  await screen.findByRole('timer');
}

afterEach(() => vi.restoreAllMocks());

test('a workout with sets logged can be cancelled after confirming', async () => {
  const { name, repo } = await seeded();
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  await startAndLogOneSet(name);
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar treino' }));
  expect(confirm).toHaveBeenCalledWith('Cancelar este treino? A série anotada será apagada.');
  await screen.findByRole('button', { name: 'Começar treino' });
  expect((await repo.load()).sessions).toEqual([]);
});

test('saying no to the cancel question keeps the workout', async () => {
  const { name, repo } = await seeded();
  vi.spyOn(window, 'confirm').mockReturnValue(false);
  await startAndLogOneSet(name);
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar treino' }));
  expect(await repo.activeSession()).not.toBeNull();
  expect(screen.getByRole('button', { name: 'Finalizar treino' })).toBeTruthy();
});

test('a finished workout can be deleted from Histórico after confirming', async () => {
  const { name, repo } = await seeded();
  await repo.upsertSession(mkSession('A', '2026-12-15', { sets: mkSets('a1', [[40, 8]]) }));
  await repo.upsertSession(mkSession('B', '2026-12-16', { sets: mkSets('b1', [[50, 10]]) }));
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Análise' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Apagar treino A de 15/12' }));
  expect(confirm).toHaveBeenCalledWith('Apagar o treino A de 15/12? Isso não pode ser desfeito.');
  await waitFor(() => expect(screen.getAllByTestId('session-row')).toHaveLength(1));
  expect((await repo.load()).sessions.map((s) => s.workoutId)).toEqual(['B']);
});

test('saying no keeps the workout in Histórico', async () => {
  const { name, repo } = await seeded();
  await repo.upsertSession(mkSession('A', '2026-12-15', { sets: mkSets('a1', [[40, 8]]) }));
  vi.spyOn(window, 'confirm').mockReturnValue(false);
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Análise' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Apagar treino A de 15/12' }));
  expect(screen.getAllByTestId('session-row')).toHaveLength(1);
  expect((await repo.load()).sessions).toHaveLength(1);
});
