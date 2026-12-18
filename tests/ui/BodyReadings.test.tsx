import { render, screen, fireEvent, waitFor, within } from '@testing-library/preact';
import { vi } from 'vitest';

vi.mock('../../src/ui/device', () => ({ restEndAlert: vi.fn(), primeAudio: vi.fn(), acquireWakeLock: vi.fn(async () => () => {}) }));
import { App } from '../../src/ui/App';
import { openRepo } from '../../src/storage/db';
import { refreshSuggestion } from '../../src/ui/suggest';
import type { Measurement } from '../../src/domain/types';

let k = 0;
const m = (date: string, ombro: number, cintura: number): Measurement => ({ date, ombro, peito: 105, cintura, braco: 38, coxa: 60, panturrilha: 39 });

async function seeded(measurements: Measurement[], cut = false) {
  const name = `body-read-${k++}`;
  const repo = await openRepo(name);
  const d = await repo.load();
  await repo.setMeta({ onboarded: true, lastBackupAt: '2026-12-16T10:00:00.000Z' });
  if (cut) await repo.saveProfile({ ...d.profile, cutActive: true });
  for (const x of measurements) await repo.addMeasurement(x);
  return { name, repo };
}
const openBody = async () => fireEvent.click(await screen.findByRole('button', { name: 'Corpo' }));

test('first measurement message', async () => {
  const { name } = await seeded([m('2026-12-17', 120, 80)]);
  render(<App dbName={name} today="2026-12-17" />);
  await openBody();
  expect(await screen.findByText('O que suas medidas dizem')).toBeTruthy();
  expect(screen.getByText('Primeira medida salva. A comparação começa na próxima, daqui a ~1 mês.')).toBeTruthy();
});

test('no measurements: no read-out card', async () => {
  const { name } = await seeded([]);
  render(<App dbName={name} today="2026-12-17" />);
  await openBody();
  await screen.findByText('Medidas do mês');
  expect(screen.queryByText('O que suas medidas dizem')).toBeNull();
});

test('two measurements without changes: says nothing needs adjusting', async () => {
  const { name } = await seeded([m('2026-11-17', 120, 80), m('2026-12-17', 121, 80)]);
  render(<App dbName={name} today="2026-12-17" />);
  await openBody();
  expect(await screen.findByText('Sem mudanças que peçam ajuste.')).toBeTruthy();
});

test('cut active, shoulder held, waist falling → both sentences', async () => {
  const { name } = await seeded([m('2026-11-17', 120, 82), m('2026-12-17', 120, 80)], true);
  render(<App dbName={name} today="2026-12-17" />);
  await openBody();
  expect(await screen.findByText(/Ombro se mantendo/)).toBeTruthy();
  expect(screen.getByText('Cintura caindo (-2,0 cm).')).toBeTruthy();
  expect(screen.queryByText('Sem mudanças que peçam ajuste.')).toBeNull();
});

test('V stalled outside the cut → reading and a SuggestionCard inside the card; Aplicar → toast, Treino has no pending card', async () => {
  const { name, repo } = await seeded([m('2026-10-17', 120, 80), m('2026-11-17', 120, 80), m('2026-12-17', 120, 80)]);
  await refreshSuggestion(repo, new Date('2026-12-17T12:00:00'));
  expect((await repo.load()).suggestions.filter((s) => s.status === 'pending')).toHaveLength(1);
  render(<App dbName={name} today="2026-12-17" />);
  expect(await screen.findByRole('button', { name: 'Aplicar' })).toBeTruthy(); // on Treino
  await openBody();
  const card = (await screen.findByText('O que suas medidas dizem')).closest('section')!;
  expect(within(card).getByText(/Proporção do V parada: 1,50 → 1,50 \(meta 1,60\)/)).toBeTruthy(); // exactly once: the reading line is hidden when the suggestion reason repeats it
  fireEvent.click(within(card).getByRole('button', { name: 'Aplicar' }));
  expect((await screen.findByRole('status')).textContent).toBe('✓ Ajuste aplicado');
  await waitFor(() => expect(within(card).queryByRole('button', { name: 'Aplicar' })).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: 'Treino' }));
  expect(screen.queryByRole('button', { name: 'Aplicar' })).toBeNull();
});

test('goal-gap suggestion with no readings: no "Sem mudanças", goal sentence shown', async () => {
  const { name, repo } = await seeded([m('2026-11-17', 120, 80), m('2026-12-17', 121, 80)]);
  const d = await repo.load();
  await repo.saveProfile({ ...d.profile, shapeGoal: 'perna' });
  await refreshSuggestion(repo, new Date('2026-12-17T12:00:00'));
  expect((await repo.load()).suggestions.filter((s) => s.status === 'pending')).toHaveLength(1);
  render(<App dbName={name} today="2026-12-17" />);
  await openBody();
  const card = (await screen.findByText('O que suas medidas dizem')).closest('section')!;
  expect(within(card).queryByText('Sem mudanças que peçam ajuste.')).toBeNull();
  expect(within(card).getByText('Suas medidas não pedem ajuste. A sugestão abaixo vem do seu objetivo.')).toBeTruthy();
  expect(within(card).getByRole('button', { name: 'Aplicar' })).toBeTruthy();
});
