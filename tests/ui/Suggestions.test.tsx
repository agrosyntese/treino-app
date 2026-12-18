import { render, screen, fireEvent, waitFor, within } from '@testing-library/preact';
import { vi } from 'vitest';

vi.mock('../../src/ui/device', () => ({ restEndAlert: vi.fn(), primeAudio: vi.fn(), acquireWakeLock: vi.fn(async () => () => {}) }));
import { App } from '../../src/ui/App';
import { openRepo } from '../../src/storage/db';
import { proposeSuggestion } from '../../src/domain/suggestions';
import { SEED_WORKOUTS } from '../../src/domain/seed';
import { mkSession, mkSets } from '../helpers';

let k = 0;
async function seeded(withPending: boolean) {
  const name = `sug-ui-${k++}`;
  const repo = await openRepo(name);
  await repo.load();
  await repo.setMeta({ onboarded: true, lastBackupAt: '2026-12-16T10:00:00.000Z' });
  if (withPending) await repo.upsertSuggestion(proposeSuggestion(SEED_WORKOUTS, 'V', [], '2026-12-17T09:00:00.000Z')!);
  return { name, repo };
}

test('a pending suggestion shows on Hoje with Aplicar / Agora não', async () => {
  const { name } = await seeded(true);
  render(<App dbName={name} today="2026-12-17" />);
  expect(await screen.findByText('Puxada Alta: 3 → 5 séries')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Aplicar' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Agora não' })).toBeTruthy();
});

test('Aplicar updates the workouts and marks it applied', async () => {
  const { name, repo } = await seeded(true);
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Aplicar' }));
  await waitFor(async () => expect((await repo.load()).suggestions[0].status).toBe('applied'));
  const d = await repo.load();
  expect(d.workouts[1].exercises.find((e) => e.id === 'b2')!.sets).toBe(5);
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Aplicar' })).toBeNull());
});

test('Agora não marks it rejected and hides the card', async () => {
  const { name, repo } = await seeded(true);
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Agora não' }));
  await waitFor(async () => expect((await repo.load()).suggestions[0].status).toBe('rejected'));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Aplicar' })).toBeNull());
  expect((await repo.load()).workouts[1].exercises.find((e) => e.id === 'b2')!.sets).toBe(3);
});

test('changing the goal to perna creates a suggestion', async () => {
  const { name, repo } = await seeded(false);
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ajustes' }));
  fireEvent.click(await screen.findByRole('radio', { name: 'Foco em perna' }));
  await waitFor(async () => expect((await repo.load()).suggestions.filter((s) => s.status === 'pending')).toHaveLength(1));
  expect((await repo.load()).suggestions[0].reason).toContain('Foco em perna');
});

test('editor: changing the sets of a2 to 4 persists', async () => {
  const { name, repo } = await seeded(false);
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ajustes' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Abrir treino A' }));
  fireEvent.input(await screen.findByLabelText('Séries Supino Inclinado (Barra)'), { target: { value: '4' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar treino' }));
  await waitFor(async () => expect((await repo.load()).workouts[0].exercises.find((e) => e.id === 'a2')!.sets).toBe(4));
});

test('editor: a swapped exercise gets a new id so its history stays separate', async () => {
  const { name, repo } = await seeded(false);
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ajustes' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Abrir treino A' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Trocar Supino Inclinado (Barra)' }));
  fireEvent.input(await screen.findByLabelText('Nome do exercício 2'), { target: { value: 'Supino Inclinado (Smith)' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar treino' }));
  await waitFor(async () => {
    const ex = (await repo.load()).workouts[0].exercises[1];
    expect(ex.name).toBe('Supino Inclinado (Smith)');
    expect(ex.id).not.toBe('a2');
    expect(ex.groups[0]).toBe('peito');
  });
});

test('Histórico lists sessions newest first with tonnage', async () => {
  const { name, repo } = await seeded(false);
  await repo.upsertSession(mkSession('A', '2026-12-14', { sets: mkSets('a1', [[40, 8], [40, 8]]) }));
  await repo.upsertSession(mkSession('B', '2026-12-15', { sets: mkSets('b1', [[100, 5]]) }));
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Análise' }));
  const rows = await screen.findAllByTestId('session-row');
  expect(rows[0].textContent).toContain('15/12');
  expect(rows[0].textContent).toContain('500 kg');
  expect(rows[1].textContent).toContain('640 kg');
});

test('choosing Glúteo e posterior shows the proposal and the missing-focus notice under the selector', async () => {
  const { name, repo } = await seeded(false);
  // on the seed at 3 days in a row posteriores already pass 20/week (secondaries count), so train fewer days to leave a gap
  await repo.saveProfile({ ...(await repo.load()).profile, trainDaysInRow: 1 });
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ajustes' }));
  const group = await screen.findByRole('radiogroup', { name: 'Objetivo de shape' });
  fireEvent.click(within(group).getByRole('radio', { name: 'Glúteo e posterior' }));
  expect(await screen.findByRole('button', { name: 'Aplicar' })).toBeTruthy();
  expect(screen.getByText(/Nenhum exercício com glúteos como foco nos seus treinos\. Para crescer isso, adicione um em Meus treinos \(ex\.: Elevação pélvica\)\./)).toBeTruthy();
});

test('changing the goal drops the pending suggestion of the old goal and shows the new one', async () => {
  const { name, repo } = await seeded(false);
  await repo.upsertSuggestion(proposeSuggestion(SEED_WORKOUTS, 'perna', [], '2026-12-17T09:00:00.000Z')!);
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ajustes' }));
  await screen.findAllByText(/Foco em perna: /);
  fireEvent.click(screen.getByRole('radio', { name: 'Braços' }));
  await waitFor(() => expect(screen.queryByText(/Foco em perna: /)).toBeNull());
  expect((await screen.findAllByText(/Braços: /)).length).toBeGreaterThan(0);
  const d = await repo.load();
  expect(d.suggestions.find((s) => s.reason.includes('Foco em perna'))!.status).toBe('superseded');
});
