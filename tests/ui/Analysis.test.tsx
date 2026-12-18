import { render, screen, fireEvent, waitFor, within } from '@testing-library/preact';
import { vi } from 'vitest';

vi.mock('../../src/ui/device', () => ({ restEndAlert: vi.fn(), primeAudio: vi.fn(), acquireWakeLock: vi.fn(async () => () => {}) }));
import { App } from '../../src/ui/App';
import { openRepo } from '../../src/storage/db';
import { proposeAdjustment, proposeSuggestion } from '../../src/domain/suggestions';
import { verdict } from '../../src/domain/analysis';
import { weeklySetsPerGroup } from '../../src/domain/volume';
import { formatNumber } from '../../src/domain/numbers';
import { SEED_WORKOUTS } from '../../src/domain/seed';
import { mkSession, mkSets } from '../helpers';

let k = 0;
/** seed workouts; `calf` sets the calf raise (c6) so the panturrilha row is light with room to receive */
async function seeded(opts: { calf?: number; daysInRow?: number; sets?: Record<string, number> } = {}) {
  const name = `analysis-ui-${k++}`;
  const repo = await openRepo(name);
  const d = await repo.load();
  await repo.setMeta({ onboarded: true, lastBackupAt: '2026-12-16T10:00:00.000Z' });
  const ws = structuredClone(SEED_WORKOUTS);
  if (opts.calf) ws.flatMap((w) => w.exercises).find((e) => e.id === 'c6')!.sets = opts.calf;
  for (const [id, n] of Object.entries(opts.sets ?? {})) ws.flatMap((w) => w.exercises).find((e) => e.id === id)!.sets = n;
  await repo.saveWorkouts(ws);
  if (opts.daysInRow) await repo.saveProfile({ ...d.profile, trainDaysInRow: opts.daysInRow });
  return { name, repo, ws };
}
const openAnalysis = async (name: string) => {
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Análise' }));
};

test('shows weekly sets with verdicts', async () => {
  const { name, ws } = await seeded({ calf: 3 });
  await openAnalysis(name);
  const v = weeklySetsPerGroup(ws, 3).panturrilha;
  const row = (await screen.findByText('Panturrilha')).closest('[data-testid="group-row"]') as HTMLElement;
  expect(row.textContent).toContain(`${formatNumber(v, 1)}/semana`);
  expect(row.textContent).toContain('feito 0');
  expect(within(row).getByText(verdict(v))).toBeTruthy();
  expect(screen.getAllByText('recebe trabalho indireto').length).toBe(3);
  for (const t of ['O que merece atenção', 'Séries por semana', 'Duração dos treinos', 'Equilíbrio', 'Evolução das cargas', 'Histórico']) {
    expect(screen.getByText(t)).toBeTruthy();
  }
  expect(screen.getByText(/Referências gerais para ganho de músculo/)).toBeTruthy();
});

test('Sugerir ajuste creates the pending suggestion inline and on Treino; Aplicar toasts', async () => {
  const { name, repo } = await seeded({ calf: 3 });
  await openAnalysis(name);
  fireEvent.click(await screen.findByRole('button', { name: 'Sugerir ajuste panturrilha' }));
  const row = screen.getByText('Panturrilha').closest('[data-testid="group-row"]') as HTMLElement;
  expect(await within(row).findByText(/Panturrilha .*: 3 → 5 séries/)).toBeTruthy();
  expect((await repo.load()).suggestions.filter((s) => s.status === 'pending')).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Treino' }));
  expect(await screen.findByText(/Panturrilha .*: 3 → 5 séries/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Análise' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Sugerir ajuste panturrilha' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Aplicar' }));
  expect(await screen.findByText('✓ Ajuste aplicado')).toBeTruthy();
  await waitFor(async () => expect((await repo.load()).suggestions[0].status).toBe('applied'));
});

test('an existing pending suggestion is shown instead of a new one', async () => {
  const { name, repo, ws } = await seeded({ calf: 3 });
  const other = proposeSuggestion(ws, 'V', [], '2026-12-17T09:00:00.000Z')!;
  await repo.upsertSuggestion(other);
  await openAnalysis(name);
  fireEvent.click(await screen.findByRole('button', { name: 'Sugerir ajuste panturrilha' }));
  expect(await screen.findByText('Puxada Alta: 3 → 5 séries')).toBeTruthy();
  expect((await repo.load()).suggestions).toHaveLength(1);
});

test('ignores the 4-week snooze when the user asks', async () => {
  const { name, repo, ws } = await seeded({ calf: 3 });
  const old = proposeAdjustment(ws, { kind: 'leve', group: 'panturrilha' }, 3, '2026-12-14T10:00:00.000Z').suggestion!;
  await repo.upsertSuggestion({ ...old, status: 'rejected' });
  await openAnalysis(name);
  fireEvent.click(await screen.findByRole('button', { name: 'Sugerir ajuste panturrilha' }));
  await waitFor(async () => expect((await repo.load()).suggestions.filter((s) => s.status === 'pending')).toHaveLength(1));
});

test('no-move reason is shown', async () => {
  const { name, repo } = await seeded({ daysInRow: 1 }); // glúteos is light and has no primary exercise
  await openAnalysis(name);
  fireEvent.click(await screen.findByRole('button', { name: 'Sugerir ajuste glúteos' }));
  expect(await screen.findByText(/Nenhum exercício com glúteos como foco nos seus treinos/)).toBeTruthy();
  expect((await repo.load()).suggestions).toHaveLength(0);
});

test('history still lists sessions with Apagar', async () => {
  const { name, repo } = await seeded();
  await repo.upsertSession(mkSession('A', '2026-12-15', { sets: mkSets('a1', [[40, 8], [40, 8]]) }));
  await openAnalysis(name);
  expect(await screen.findAllByTestId('session-row')).toHaveLength(1);
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  fireEvent.click(screen.getByRole('button', { name: 'Apagar treino A de 15/12' }));
  await waitFor(() => expect(screen.queryAllByTestId('session-row')).toHaveLength(0));
});

test('a balance warning has its own Sugerir ajuste button and the card appears under it', async () => {
  const { name, repo } = await seeded({ sets: { b3: 2 } }); // costas 57% of peito
  await openAnalysis(name);
  const warning = (await screen.findByText(/Costas recebe 57% do trabalho de peito/)).closest('.an-row') as HTMLElement;
  fireEvent.click(within(warning).getByRole('button', { name: 'Sugerir ajuste de equilíbrio costas' }));
  expect(await within(warning).findByRole('button', { name: 'Aplicar' })).toBeTruthy();
  expect((await repo.load()).suggestions.filter((s) => s.status === 'pending')).toHaveLength(1);
  expect(screen.queryByRole('button', { name: 'Sugerir ajuste costas' })).toBeNull(); // costas is adequado, so only the balance button exists
});
