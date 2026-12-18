import { render, screen, within, cleanup } from '@testing-library/preact';
import { afterEach, vi } from 'vitest';

vi.mock('../../src/ui/device', () => ({ restEndAlert: vi.fn(), primeAudio: vi.fn(), acquireWakeLock: vi.fn(async () => () => {}) }));
import { App } from '../../src/ui/App';
import { openRepo } from '../../src/storage/db';
import { avgLiftingKcalPerDay } from '../../src/domain/cut';
import { bmrMifflin } from '../../src/domain/energy';
import { formatNumber } from '../../src/domain/numbers';
import { trainingTips } from '../../src/domain/seed';
import { mkSession } from '../helpers';

afterEach(() => cleanup());

let k = 0;
async function seeded(profile: Record<string, unknown> = {}) {
  const name = `panels-${k++}`;
  const repo = await openRepo(name);
  const d = await repo.load();
  await repo.setMeta({ onboarded: true, lastBackupAt: '2026-12-16T10:00:00.000Z' });
  await repo.saveProfile({ ...d.profile, age: 30, heightCm: 175, ...profile });
  return { name, repo };
}
const sequence = () => within(screen.getByTestId('sequence'));

test('cut active shows the frozen intake', async () => {
  const { name } = await seeded({ cutActive: true, foodDeficitKcal: 462, cardioWeeklyKcalTarget: 1848, intakeTargetKcal: 2100 });
  render(<App dbName={name} today="2026-12-17" />);
  const panel = within(await screen.findByTestId('eat-today'));
  expect(panel.getByText('2.100')).toBeTruthy();
  expect(panel.getByText('kcal · secagem')).toBeTruthy();
  expect(panel.getByText('Quanto comer por dia para perder peso. Já conta o treino de musculação; o cardio é gasto extra, além disso. Só muda na próxima pesagem semanal.')).toBeTruthy();
});

test('no cut shows the maintenance estimate', async () => {
  const { name } = await seeded();
  render(<App dbName={name} today="2026-12-17" />);
  const kcal = Math.round(bmrMifflin({ sex: 'M', age: 30, heightCm: 175, weightKg: 80 }) * 1.2 + avgLiftingKcalPerDay([], '2026-12-17', 80, 3));
  const panel = within(await screen.findByTestId('eat-today'));
  expect(panel.getByText(`~${formatNumber(kcal)}`)).toBeTruthy();
  expect(panel.getByText('kcal para manter o peso')).toBeTruthy();
  expect(panel.getByText('Já conta o treino de musculação; o cardio é extra, e se você fizer, perde um pouco de peso. Para secar, use a aba Secagem.')).toBeTruthy();
});

test('sequence with A done today and 3 days in a row', async () => {
  const { name, repo } = await seeded();
  await repo.upsertSession(mkSession('A', '2026-12-17', { workoutLetter: 'A', workoutName: 'Push' }));
  render(<App dbName={name} today="2026-12-17" />);
  await screen.findByTestId('sequence');
  expect(sequence().getByText('Sequência · 3 dias seguidos, 1 de folga')).toBeTruthy();
  const cells = screen.getAllByTestId('seq-day').map((c) => c.querySelector('strong')!.textContent);
  expect(cells).toEqual(['A ✓', 'B', 'C', 'folga']);
  expect(screen.getAllByTestId('seq-day')[0].classList.contains('today')).toBe(true);
});

test('sequence on a rest day continues the rotation after it', async () => {
  const { name, repo } = await seeded({ trainDaysInRow: 2 });
  await repo.upsertSession(mkSession('B', '2026-12-15', { workoutLetter: 'B', workoutName: 'Pull' }));
  await repo.upsertSession(mkSession('C', '2026-12-16', { workoutLetter: 'C', workoutName: 'Legs' }));
  render(<App dbName={name} today="2026-12-17" />);
  await screen.findByTestId('sequence');
  expect(sequence().getByText('Sequência · 2 dias seguidos, 1 de folga')).toBeTruthy();
  expect(screen.getAllByTestId('seq-day').map((c) => c.querySelector('strong')!.textContent)).toEqual(['folga', 'A', 'B', 'folga']);
});

test('sequence with 7 days in a row has no rest days', async () => {
  const { name } = await seeded({ trainDaysInRow: 7 });
  render(<App dbName={name} today="2026-12-17" />);
  await screen.findByTestId('sequence');
  expect(sequence().getByText('Sequência · todos os dias, sem folga')).toBeTruthy();
  expect(screen.getAllByTestId('seq-day').map((c) => c.querySelector('strong')!.textContent)).toEqual(['A', 'B', 'C', 'A']);
});

test('cardio panel shows done and target km', async () => {
  const { name, repo } = await seeded();
  await repo.upsertCheckin({ weekStart: '2026-12-14', weightKg: 88, avgIntakeKcal: null });
  await repo.upsertSession(mkSession('A', '2026-12-15', { cardio: { type: 'corrida', km: 5 } }));
  render(<App dbName={name} today="2026-12-17" />);
  const panel = within(await screen.findByTestId('cardio-week'));
  expect(panel.getByText('5 de 21 km')).toBeTruthy();
  expect(panel.getByText(/Outros cardios entram convertidos em km de corrida\. Faltam 16 km\./)).toBeTruthy();
});

test('last workout panel shows label, duration, volume and kcal range', async () => {
  const { name, repo } = await seeded();
  await repo.upsertSession(mkSession('B', '2026-12-16', { workoutLetter: 'B', workoutName: 'Pull' }));
  render(<App dbName={name} today="2026-12-17" />);
  const panel = within(await screen.findByTestId('last-workout'));
  expect(panel.getByText(/^B · Pull · /)).toBeTruthy();
  expect(panel.getByText(/ · gasto estimado no treino: [\d.]+–[\d.]+ kcal$/)).toBeTruthy();
});

test('no last workout panel before the first session', async () => {
  const { name } = await seeded();
  render(<App dbName={name} today="2026-12-17" />);
  await screen.findByTestId('sequence');
  expect(screen.queryByTestId('last-workout')).toBeNull();
});

test('tips do not suggest a rest day when training every day, nor name a fixed workout letter', () => {
  const seven = trainingTips(7).join(' ');
  expect(seven).not.toMatch(/descanse 1/);
  expect(seven).toMatch(/todos os dias/);
  expect(trainingTips(3).join(' ')).not.toMatch(/21 km/);
  expect(trainingTips(3).join(' ')).not.toMatch(/Treino C/);
  expect(trainingTips(3)[2]).toBe('Treine 3 dias seguidos, descanse 1 e retorne de onde parou.');
});
