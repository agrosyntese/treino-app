import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/preact';
import { afterEach, vi } from 'vitest';

vi.mock('../../src/ui/device', () => ({ restEndAlert: vi.fn(), primeAudio: vi.fn(), acquireWakeLock: vi.fn(async () => () => {}) }));
import { App } from '../../src/ui/App';
import { openRepo } from '../../src/storage/db';
import { mkSession, mkSets } from '../helpers';
import type { Suggestion } from '../../src/domain/types';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

let k = 0;
async function seeded() {
  const name = `mywk-ui-${k++}`;
  const repo = await openRepo(name);
  await repo.load();
  await repo.setMeta({ onboarded: true, lastBackupAt: '2026-12-16T10:00:00.000Z' });
  return { name, repo };
}
const cards = () => screen.getAllByTestId('workout-card').map((c) => `${c.querySelector('.wk-badge')!.textContent} · ${c.querySelector('.wk-name')!.textContent}`);
async function openSettings(name: string) {
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ajustes' }));
  await screen.findAllByTestId('workout-card');
}

test('adds a workout D and caps at six', async () => {
  const { name, repo } = await seeded();
  await openSettings(name);
  fireEvent.click(screen.getByRole('button', { name: '+ Novo treino (D)' }));
  await waitFor(() => expect(cards()).toContain('D · Novo treino'));
  expect((await screen.findByRole('status')).textContent).toBe('✓ Treino criado');
  for (const l of ['E', 'F']) fireEvent.click(await screen.findByRole('button', { name: `+ Novo treino (${l})` }));
  await waitFor(() => expect(cards()).toHaveLength(6));
  expect(screen.queryByRole('button', { name: /Novo treino/ })).toBeNull();
  const d = await repo.load();
  expect(d.workouts).toHaveLength(6);
  expect(d.workouts[3].id).toMatch(/^w-/);
  expect(d.workouts[3].exercises).toEqual([]);
});

test('rename and save', async () => {
  const { name } = await seeded();
  await openSettings(name);
  fireEvent.click(screen.getByRole('button', { name: '+ Novo treino (D)' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Abrir treino D' }));
  fireEvent.input(await screen.findByLabelText('Nome do treino'), { target: { value: 'Core' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar treino' }));
  await waitFor(() => expect(cards()).toContain('D · Core'));
  expect(await screen.findByText('✓ Treino salvo')).toBeTruthy();
});

test('reorder changes letters, not history', async () => {
  const { name, repo } = await seeded();
  await repo.upsertSession(mkSession('B', '2026-12-15', { workoutLetter: 'B', workoutName: 'Pull', sets: mkSets('b1', [[100, 5]]) }));
  await openSettings(name);
  fireEvent.click(screen.getByRole('button', { name: 'Descer treino A' }));
  await waitFor(() => expect(cards()).toEqual(['A · Pull', 'B · Push', 'C · Legs']));
  expect((await screen.findByRole('status')).textContent).toBe('✓ Ordem salva');
  fireEvent.click(screen.getByRole('button', { name: 'Análise' }));
  const rows = await screen.findAllByTestId('session-row');
  expect(rows[0].textContent).toContain('B · Pull');
});

test('the first workout cannot go up and the last cannot go down', async () => {
  const { name } = await seeded();
  await openSettings(name);
  expect((screen.getByRole('button', { name: 'Subir treino A' }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole('button', { name: 'Descer treino C' }) as HTMLButtonElement).disabled).toBe(true);
});

test('delete asks, keeps one, drops a pending suggestion for it', async () => {
  const { name, repo } = await seeded();
  const sug: Suggestion = { id: 'sg1', createdAt: '2026-12-16T09:00:00.000Z', reason: 'teste', status: 'pending', changes: [{ workoutId: 'C', exerciseId: 'c1', deltaSets: 1 }] };
  await repo.upsertSuggestion(sug);
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  await openSettings(name);
  fireEvent.click(screen.getByRole('button', { name: 'Apagar treino C' }));
  await waitFor(() => expect(cards()).toEqual(['A · Push', 'B · Pull']));
  expect(confirm).toHaveBeenCalledTimes(1);
  expect((await repo.load()).suggestions.find((s) => s.id === 'sg1')!.status).toBe('superseded'); // dropped, not turned down: no snooze, not in "Ajustes sugeridos"
  fireEvent.click(screen.getByRole('button', { name: 'Apagar treino B' }));
  await waitFor(() => expect(cards()).toEqual(['A · Push']));
  expect(screen.queryByRole('button', { name: /^Apagar treino/ })).toBeNull();
});

test('declining the delete confirmation keeps the workout', async () => {
  const { name } = await seeded();
  vi.spyOn(window, 'confirm').mockReturnValue(false);
  await openSettings(name);
  fireEvent.click(screen.getByRole('button', { name: 'Apagar treino C' }));
  expect(cards()).toHaveLength(3);
});

test('deleting the workout of an open session is refused', async () => {
  const { name, repo } = await seeded();
  await repo.upsertSession(mkSession('B', '2026-12-17', { endedAt: undefined, workoutLetter: 'B', workoutName: 'Pull', sets: mkSets('b1', [[100, 5]]) }));
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  await openSettings(name);
  fireEvent.click(screen.getByRole('button', { name: 'Apagar treino B' }));
  expect((await screen.findByRole('alert')).textContent).toBe('Termine ou cancele o treino B em andamento antes de apagá-lo.');
  expect(confirm).not.toHaveBeenCalled();
  expect(cards()).toHaveLength(3);
  expect((await repo.load()).workouts).toHaveLength(3);
  expect((await repo.activeSession())!.endedAt).toBeUndefined();
});

test('reordering during an open session is allowed and history keeps the snapshot label', async () => {
  const { name, repo } = await seeded();
  await repo.upsertSession(mkSession('B', '2026-12-17', { endedAt: undefined, workoutLetter: 'B', workoutName: 'Pull', sets: mkSets('b1', [[100, 5]]) }));
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  await openSettings(name);
  fireEvent.click(screen.getByRole('button', { name: 'Descer treino A' }));
  await waitFor(() => expect(cards()).toEqual(['A · Pull', 'B · Push', 'C · Legs']));
  fireEvent.click(screen.getByRole('button', { name: 'Treino' }));
  fireEvent.click(await screen.findByRole('button', { name: /^Continuar treino/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Finalizar treino' }));
  await waitFor(async () => expect((await repo.load()).sessions[0].endedAt).toBeTruthy());
  fireEvent.click(screen.getByRole('button', { name: 'Análise' }));
  expect((await screen.findAllByTestId('session-row'))[0].textContent).toContain('B · Pull');
});

test('deleting the workout picked on Treino does not break Treino', async () => {
  const { name } = await seeded();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Treino C' }));
  fireEvent.click(screen.getByRole('button', { name: 'Ajustes' }));
  await screen.findAllByTestId('workout-card');
  fireEvent.click(screen.getByRole('button', { name: 'Apagar treino C' }));
  await waitFor(() => expect(cards()).toHaveLength(2));
  fireEvent.click(screen.getByRole('button', { name: 'Treino' }));
  expect(await screen.findByRole('button', { name: 'Começar treino' })).toBeTruthy();
});

test('an empty workout cannot be started', async () => {
  const { name, repo } = await seeded();
  await repo.upsertSession(mkSession('A', '2026-12-13', { workoutLetter: 'A', workoutName: 'Push' }));
  await repo.upsertSession(mkSession('B', '2026-12-14', { workoutLetter: 'B', workoutName: 'Pull' }));
  await repo.upsertSession(mkSession('C', '2026-12-15', { workoutLetter: 'C', workoutName: 'Legs' }));
  await openSettings(name);
  fireEvent.click(screen.getByRole('button', { name: '+ Novo treino (D)' }));
  await screen.findByRole('status');
  fireEvent.click(screen.getByRole('button', { name: 'Treino' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Treino D' }));
  expect(await screen.findByText('Adicione exercícios ao treino D em Ajustes')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Começar treino' })).toBeNull();
});

test('days in a row', async () => {
  const { name, repo } = await seeded();
  await openSettings(name);
  fireEvent.click(screen.getByRole('button', { name: 'Aumentar dias seguidos' }));
  fireEvent.click(screen.getByRole('button', { name: 'Aumentar dias seguidos' }));
  await waitFor(async () => expect((await repo.load()).profile.trainDaysInRow).toBe(5));
  expect(await screen.findByText('✓ Dias seguidos: 5')).toBeTruthy();
  expect(screen.getByTestId('days-in-row').textContent).toBe('5');
});

test('days in a row stays between 1 and 7', async () => {
  const { name, repo } = await seeded();
  await repo.saveProfile({ ...(await repo.load()).profile, trainDaysInRow: 7 });
  await openSettings(name);
  expect((screen.getByRole('button', { name: 'Aumentar dias seguidos' }) as HTMLButtonElement).disabled).toBe(true);
});

test('the rest card and the tip follow the configured days in a row', async () => {
  const { name, repo } = await seeded();
  await repo.saveProfile({ ...(await repo.load()).profile, trainDaysInRow: 2 });
  await repo.upsertSession(mkSession('A', '2026-12-15', { workoutLetter: 'A', workoutName: 'Push' }));
  await repo.upsertSession(mkSession('B', '2026-12-16', { workoutLetter: 'B', workoutName: 'Pull' }));
  render(<App dbName={name} today="2026-12-17" />);
  expect(await screen.findByText('Você treinou 2 dias seguidos. Amanhã: Treino C.')).toBeTruthy();
  expect(screen.getByText('Treine 2 dias seguidos, descanse 1 e retorne de onde parou.')).toBeTruthy();
});

test('bi-set checkbox', async () => {
  const { name, repo } = await seeded();
  await openSettings(name);
  fireEvent.click(screen.getByRole('button', { name: '+ Novo treino (D)' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Abrir treino D' }));
  for (const n of ['Rosca', 'Tríceps']) {
    fireEvent.click(await screen.findByRole('button', { name: '+ Adicionar exercício' }));
    const inputs = screen.getAllByPlaceholderText('Nome do exercício');
    fireEvent.input(inputs[inputs.length - 1], { target: { value: n } });
  }
  fireEvent.click(screen.getByLabelText('Bi-set com o próximo Rosca'));
  fireEvent.click(screen.getByRole('button', { name: 'Salvar treino' }));
  await waitFor(async () => expect((await repo.load()).workouts[3].exercises[0].pairWithNext).toBe(true));
  expect((await repo.load()).workouts[3].exercises[1].pairWithNext).toBeFalsy();
});

test('the card list reads the counts and keeps a 40-character name in one line', async () => {
  const { name, repo } = await seeded();
  const d = await repo.load();
  await repo.saveWorkouts(d.workouts.map((w, i) => (i === 0 ? { ...w, name: 'N'.repeat(39) + 'x' } : w)));
  await openSettings(name);
  const first = screen.getAllByTestId('workout-card')[0];
  expect(within(first).getByText(/\d+ exercícios · \d+ séries/)).toBeTruthy();
  expect(first.querySelector('.wk-name')!.textContent).toHaveLength(40);
});

test('with 1 day in a row the rest card and the tip use the singular', async () => {
  const { name, repo } = await seeded();
  await repo.saveProfile({ ...(await repo.load()).profile, trainDaysInRow: 1 });
  await repo.upsertSession(mkSession('A', '2026-12-16', { workoutLetter: 'A', workoutName: 'Push' }));
  render(<App dbName={name} today="2026-12-17" />);
  expect(await screen.findByText('Você treinou 1 dia seguido. Amanhã: Treino B.')).toBeTruthy();
  expect(screen.getByText('Treine 1 dia seguido, descanse 1 e retorne de onde parou.')).toBeTruthy();
});
