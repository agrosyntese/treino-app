import { render, screen, fireEvent, waitFor } from '@testing-library/preact';
import { vi } from 'vitest';

vi.mock('../../src/ui/device', () => ({ restEndAlert: vi.fn(), primeAudio: vi.fn(), acquireWakeLock: vi.fn(async () => () => {}) }));
import { App } from '../../src/ui/App';
import { SessionSummary } from '../../src/ui/components/SessionSummary';
import { openRepo } from '../../src/storage/db';
import { mkSession, mkSets } from '../helpers';

let k = 0;
async function seeded(profilePatch: Record<string, unknown> = {}) {
  const name = `fix-ui-${k++}`;
  const repo = await openRepo(name);
  const d = await repo.load();
  await repo.setMeta({ onboarded: true, lastBackupAt: '2026-12-16T10:00:00.000Z' });
  await repo.saveProfile({ ...d.profile, age: 30, heightCm: 175, goalWeightKg: 80, ...profilePatch });
  await repo.upsertCheckin({ weekStart: '2026-12-14', weightKg: 88, avgIntakeKcal: null });
  return { name, repo };
}

test('I1: the dashboard shows the stored (frozen) daily intake', async () => {
  const { name } = await seeded({ cutActive: true, foodDeficitKcal: 462, cardioWeeklyKcalTarget: 1848, intakeTargetKcal: 2100 });
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Secagem' }));
  expect(await screen.findByText('2.100 kcal')).toBeTruthy();
});

test('I1: starting the cut stores the intake target', async () => {
  const { name, repo } = await seeded();
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Secagem' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Começar secagem' }));
  await waitFor(async () => expect((await repo.load()).profile.intakeTargetKcal).toBe(2063));
});

test('I2: saving the same week\'s check-in twice recalibrates only once', async () => {
  const { name, repo } = await seeded({ cutActive: true, foodDeficitKcal: 462, cardioWeeklyKcalTarget: 1848, intakeTargetKcal: 2063 });
  await repo.upsertCheckin({ weekStart: '2026-11-30', weightKg: 88.4, avgIntakeKcal: null });
  await repo.upsertCheckin({ weekStart: '2026-12-07', weightKg: 88.2, avgIntakeKcal: null });
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Secagem' }));
  fireEvent.input(await screen.findByLabelText('Peso desta semana (kg)'), { target: { value: '88' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar check-in' }));
  await waitFor(async () => expect((await repo.load()).profile.cardioWeeklyKcalTarget).toBe(2033));
  fireEvent.input(await screen.findByLabelText('Média de kcal por dia (FatSecret)'), { target: { value: '2050' } });
  fireEvent.click(await screen.findByRole('button', { name: 'Salvar check-in' }, { timeout: 3000 })); // after the "✓ Salvo" flash
  await waitFor(async () => expect((await repo.load()).checkins.at(-1)?.avgIntakeKcal).toBe(2050));
  expect((await repo.load()).profile.cardioWeeklyKcalTarget).toBe(2033);
});

test('I6: a session with no sets is cancelled without asking', async () => {
  const { name, repo } = await seeded();
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Começar treino' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Cancelar treino' }));
  await screen.findByRole('button', { name: 'Começar treino' });
  expect((await repo.load()).sessions).toEqual([]);
});

test('I6: finishing with sets missing asks for confirmation', async () => {
  const { name, repo } = await seeded();
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Começar treino' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Finalizar treino' }));
  expect(confirm).toHaveBeenCalled();
  expect(await repo.activeSession()).not.toBeNull();
  confirm.mockRestore();
});

test('switching tabs mid-workout keeps the session and its rest timer', async () => {
  const { name } = await seeded();
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Começar treino' }));
  fireEvent.input(await screen.findByLabelText('Peso Desenvolvimento Militar (Barra) série 1'), { target: { value: '40' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar Desenvolvimento Militar (Barra) série 1' }));
  await screen.findByRole('timer');
  fireEvent.click(screen.getByRole('button', { name: 'Secagem' }));
  fireEvent.click(screen.getByRole('button', { name: 'Treino' }));
  expect(screen.getByRole('timer')).toBeTruthy();
});

test('I7: the session summary shows volume and sets per muscle group', () => {
  const s = mkSession('A', '2026-12-17', { sets: [...mkSets('a1', [[40, 8], [40, 8]]), ...mkSets('a2', [[50, 10]])] });
  render(<SessionSummary session={s} weightKg={88} />);
  expect(screen.getByText('1.140 kg')).toBeTruthy();
  expect(screen.getByText('ombro frontal 2 · peito 1')).toBeTruthy();
});

test('I7: history shows this week\'s sets per muscle group', async () => {
  const { name, repo } = await seeded();
  await repo.upsertSession(mkSession('A', '2026-12-15', { sets: mkSets('a1', [[40, 8], [40, 8]]) }));
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Análise' }));
  expect(await screen.findByText('Séries por grupo nesta semana')).toBeTruthy();
  expect(screen.getByText('ombro frontal 2')).toBeTruthy();
});
