import { render, screen, fireEvent, within } from '@testing-library/preact';
import { vi } from 'vitest';

vi.mock('../../src/ui/device', () => ({ restEndAlert: vi.fn(), primeAudio: vi.fn(), acquireWakeLock: vi.fn(async () => () => {}) }));
import { App } from '../../src/ui/App';
import { openRepo } from '../../src/storage/db';
import { initialCutPlan } from '../../src/domain/cut';
import { cutInputs } from '../../src/ui/cutView';
import { formatNumber } from '../../src/domain/numbers';

let k = 0;
async function seeded(cut: boolean) {
  const name = `cut-explained-${k++}`;
  const repo = await openRepo(name);
  const d = await repo.load();
  await repo.setMeta({ onboarded: true, lastBackupAt: '2026-12-16T10:00:00.000Z' });
  await repo.saveProfile({ ...d.profile, age: 30, heightCm: 175, goalWeightKg: null, ...(cut ? { cutActive: true, foodDeficitKcal: 462, cardioWeeklyKcalTarget: 1848, goalWeightKg: 80 } : {}) });
  await repo.upsertCheckin({ weekStart: '2026-12-14', weightKg: 88, avgIntakeKcal: null });
  return { name, repo };
}

test('the preview updates as you type', async () => {
  const { name, repo } = await seeded(false);
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Secagem' }));
  expect(await screen.findByText('Você come um número fixo por dia')).toBeTruthy();
  expect(screen.getByText('O cardio tem meta semanal')).toBeTruthy();
  expect(screen.getByText('Toda semana, um check-in')).toBeTruthy();
  fireEvent.input(await screen.findByLabelText('Peso meta (kg)'), { target: { value: '80' } });
  const d = await repo.load();
  const plan = initialCutPlan({ ...cutInputs(d, '2026-12-17'), profile: { ...d.profile, goalWeightKg: 80 } });
  const list = screen.getByRole('list', { name: 'Prévia da secagem' });
  const row = (label: string) => within(list).getByText(label).closest('li')!.textContent!;
  expect(row('Comer por dia')).toContain(`${formatNumber(plan.intakeTargetKcal)} kcal`);
  expect(row('Cardio por semana')).toContain(formatNumber(plan.cardioWeeklyKcal));
  expect(row('Ritmo')).toContain('kg por semana');
  expect(row('Chegada prevista')).toMatch(/(janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro) de 20\d\d/);
  fireEvent.input(screen.getByLabelText('Peso meta (kg)'), { target: { value: '75' } });
  expect(row('Chegada prevista')).not.toBe('');
});

test('empty goal shows no preview and the button is disabled', async () => {
  const { name } = await seeded(false);
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Secagem' }));
  await screen.findByLabelText('Peso meta (kg)');
  expect(screen.queryByRole('list', { name: 'Prévia da secagem' })).toBeNull();
  expect((screen.getByRole('button', { name: 'Começar secagem' }) as HTMLButtonElement).disabled).toBe(true);
});

test('Como funciona is available after starting', async () => {
  const { name } = await seeded(true);
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Secagem' }));
  const summary = await screen.findByText('Como funciona');
  const details = summary.closest('details')!;
  expect(details).toBeTruthy();
  expect(within(details).getByText('Toda semana, um check-in')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Começar secagem' })).toBeNull();
  expect(screen.getByText(/no FatSecret, abra o Diário → Relatórios e copie a média da semana/)).toBeTruthy();
});
