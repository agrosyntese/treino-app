import { render, screen, fireEvent, waitFor, within } from '@testing-library/preact';
import { vi } from 'vitest';

vi.mock('../../src/ui/device', () => ({ restEndAlert: vi.fn(), primeAudio: vi.fn(), acquireWakeLock: vi.fn(async () => () => {}) }));
import { App } from '../../src/ui/App';
import { Session } from '../../src/ui/screens/Session';
import { openRepo } from '../../src/storage/db';
import { proposeAdjustment } from '../../src/domain/suggestions';
import { SEED_WORKOUTS } from '../../src/domain/seed';
import type { Measurement, Suggestion } from '../../src/domain/types';
import { mkSession, mkSets } from '../helpers';

let k = 0;
async function seeded(opts: { cut?: boolean; sets?: Record<string, number> } = {}) {
  const name = `final-fixes-${k++}`;
  const repo = await openRepo(name);
  const d = await repo.load();
  await repo.setMeta({ onboarded: true, lastBackupAt: '2026-12-16T10:00:00.000Z' });
  if (opts.cut) await repo.saveProfile({ ...d.profile, cutActive: true });
  if (opts.sets) {
    const ws = structuredClone(SEED_WORKOUTS);
    for (const [id, n] of Object.entries(opts.sets)) ws.flatMap((w) => w.exercises).find((e) => e.id === id)!.sets = n;
    await repo.saveWorkouts(ws);
  }
  return { name, repo };
}
const openTab = async (tab: string) => fireEvent.click(await screen.findByRole('button', { name: tab }));
const STALL_HINT = 'Carga parada há 3 treinos: tente mudar a técnica, a faixa de repetições ou trocar o exercício.';
async function withStalledA1(repo: Awaited<ReturnType<typeof openRepo>>) {
  for (const date of ['2026-12-10', '2026-12-12', '2026-12-14']) await repo.upsertSession(mkSession('A', date, { sets: mkSets('a1', [[40, 8]]) }));
}

test('Análise: a stalled exercise outside a cut gets the hint to change technique, rep range or exercise', async () => {
  const { name, repo } = await seeded();
  await withStalledA1(repo);
  render(<App dbName={name} today="2026-12-17" />);
  await openTab('Análise');
  const section = (await screen.findByText('Evolução das cargas')).closest('section')!;
  expect(within(section).getByText('parado')).toBeTruthy();
  expect(within(section).getByText(STALL_HINT)).toBeTruthy();
});

test('Análise: during a cut a stalled exercise is neutral and has no hint', async () => {
  const { name, repo } = await seeded({ cut: true });
  await withStalledA1(repo);
  render(<App dbName={name} today="2026-12-17" />);
  await openTab('Análise');
  const section = (await screen.findByText('Evolução das cargas')).closest('section')!;
  expect(within(section).getByText('parado (normal na secagem)')).toBeTruthy();
  expect(within(section).queryByText(STALL_HINT)).toBeNull();
});

test('Análise: an imbalance is in the summary, so "Nada de errado" is not shown', async () => {
  const { name } = await seeded({ sets: { b3: 2 } }); // costas 57% of peito
  render(<App dbName={name} today="2026-12-17" />);
  await openTab('Análise');
  const top = (await screen.findByText('O que merece atenção')).closest('section')!;
  expect(within(top).queryByText(/Nada de errado/)).toBeNull();
  expect(within(top).getByText(/Costas com 57% do trabalho de peito \(mínimo 70%\)/)).toBeTruthy();
});

test('a pending v1 suggestion ("séries/ciclo") is dropped when the app loads', async () => {
  const { name, repo } = await seeded();
  const v1: Suggestion = {
    id: 'sug-v1', createdAt: '2026-11-01T09:00:00.000Z', status: 'pending',
    reason: 'Shape em V: costas 8 de 10 séries/ciclo. → +2 em costas, −1 em peito, −1 em posteriores.',
    changes: [{ workoutId: 'B', exerciseId: 'b2', deltaSets: 2 }, { workoutId: 'A', exerciseId: 'a3', deltaSets: -1 }, { workoutId: 'C', exerciseId: 'c3', deltaSets: -1 }],
  };
  await repo.upsertSuggestion(v1);
  render(<App dbName={name} today="2026-12-17" />);
  expect(await screen.findByRole('button', { name: 'Começar treino' })).toBeTruthy();
  expect(screen.queryByText(/séries\/ciclo/)).toBeNull();
  await waitFor(async () => expect((await repo.load()).suggestions[0].status).toBe('superseded'));
});

const m = (date: string, ombro: number): Measurement => ({ date, ombro, peito: 105, cintura: 80, braco: 38, coxa: 60, panturrilha: 39 });

test('Corpo: a pending suggestion from Análise is not credited to the goal', async () => {
  const { name, repo } = await seeded();
  for (const x of [m('2026-11-17', 120), m('2026-12-17', 121)]) await repo.addMeasurement(x);
  const d = await repo.load();
  const adj = proposeAdjustment(d.workouts, { kind: 'pesado', group: 'posteriores' }, 3, '2026-12-17T09:00:00.000Z').suggestion!;
  await repo.upsertSuggestion(adj);
  render(<App dbName={name} today="2026-12-17" />);
  await openTab('Corpo');
  const card = (await screen.findByText('O que suas medidas dizem')).closest('section')!;
  expect(within(card).getByText('Suas medidas não pedem ajuste. A sugestão abaixo vem da Análise do treino.')).toBeTruthy();
  expect(within(card).queryByText(/vem do seu objetivo/)).toBeNull();
});

test('Corpo: a pending suggestion from an old reading names no source', async () => {
  const { name, repo } = await seeded();
  for (const x of [m('2026-11-17', 120), m('2026-12-17', 121)]) await repo.addMeasurement(x);
  await repo.upsertSuggestion({
    id: 'sug-old', createdAt: '2026-12-01T09:00:00.000Z', status: 'pending',
    reason: 'Braço sem crescer. → +1 em bíceps, −1 em peito.',
    changes: [{ workoutId: 'B', exerciseId: 'b7', deltaSets: 1 }, { workoutId: 'A', exerciseId: 'a6', deltaSets: -1 }],
  });
  render(<App dbName={name} today="2026-12-17" />);
  await openTab('Corpo');
  const card = (await screen.findByText('O que suas medidas dizem')).closest('section')!;
  expect(within(card).getByText('Suas medidas não pedem ajuste.')).toBeTruthy();
  expect(within(card).queryByText(/A sugestão abaixo vem/)).toBeNull();
});

test('the weight box of the focused set shows "kg" once', async () => {
  const repo = await openRepo(`final-fixes-${k++}`);
  const session = mkSession('A', '2026-12-17', { endedAt: undefined, sets: [] });
  await repo.upsertSession(session);
  render(<Session repo={repo} session={session} workout={SEED_WORKOUTS[0]} history={[]} onFinish={vi.fn()} />);
  const input = screen.getByLabelText('Peso Desenvolvimento Militar (Barra) série 1') as HTMLInputElement;
  expect(input.value).toBe(''); // first time: empty, so the placeholder shows
  const box = input.closest('.fvalbox') as HTMLElement;
  const shown = `${input.placeholder} ${box.textContent}`;
  expect(shown.match(/kg/g)).toHaveLength(1);
});
