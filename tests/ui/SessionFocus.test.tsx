import { render, screen, fireEvent, waitFor } from '@testing-library/preact';
import { vi } from 'vitest';

vi.mock('../../src/ui/device', () => ({ restEndAlert: vi.fn(), primeAudio: vi.fn(), acquireWakeLock: vi.fn(async () => () => {}) }));
import { Session } from '../../src/ui/screens/Session';
import { openRepo } from '../../src/storage/db';
import { SEED_WORKOUTS } from '../../src/domain/seed';
import { mkSession } from '../helpers';
import { Toasts, useToasts } from '../../src/ui/toast';

const A = SEED_WORKOUTS[0];
const DEV = 'Desenvolvimento Militar (Barra)';
const SUP = 'Supino Inclinado (Halter)';
const ELE = 'Elevação Lateral (Halter)';
let k = 0;

function Harness({ repo, session }: { repo: Awaited<ReturnType<typeof openRepo>>; session: ReturnType<typeof mkSession> }) {
  const { toasts, notify, dismiss } = useToasts();
  return (
    <>
      <Session repo={repo} session={session} workout={A} history={[]} onFinish={vi.fn()} notify={notify} />
      <Toasts toasts={toasts} dismiss={dismiss} />
    </>
  );
}

async function setup() {
  const repo = await openRepo(`session-focus-${k++}`);
  const session = mkSession('A', '2026-12-17', { endedAt: undefined, sets: [] });
  await repo.upsertSession(session);
  render(<Harness repo={repo} session={session} />);
  return { repo };
}

const confirmBtn = (name: string, n: number) => screen.getByRole('button', { name: `Confirmar ${name} série ${n}` });
async function confirmFirstDev() {
  fireEvent.input(screen.getByLabelText(`Peso ${DEV} série 1`), { target: { value: '40' } });
  fireEvent.click(confirmBtn(DEV, 1));
  await screen.findByRole('button', { name: `Corrigir ${DEV} série 1` });
}

test('only the focused set has inputs', async () => {
  await setup();
  expect(screen.getByLabelText(`Peso ${DEV} série 1`)).toBeTruthy();
  expect(screen.queryByLabelText(`Peso ${DEV} série 2`)).toBeNull();
  expect(screen.getByRole('button', { name: `Ir para ${DEV} série 2` })).toBeTruthy();
});

test('confirming moves the focus and shows a done line', async () => {
  await setup();
  await confirmFirstDev();
  expect(screen.getByRole('button', { name: `Corrigir ${DEV} série 1` }).textContent).toBe('1 · 40 kg × 6 ✓');
  expect((screen.getByLabelText(`Peso ${DEV} série 2`) as HTMLInputElement).value).toBe('40');
  expect(screen.queryByLabelText(`Peso ${DEV} série 1`)).toBeNull();
});

test('tapping a done line lets you correct it', async () => {
  const { repo } = await setup();
  await confirmFirstDev();
  fireEvent.click(screen.getByRole('button', { name: `Corrigir ${DEV} série 1` }));
  expect((screen.getByLabelText(`Peso ${DEV} série 1`) as HTMLInputElement).value).toBe('40');
  fireEvent.input(screen.getByLabelText(`Peso ${DEV} série 1`), { target: { value: '42,5' } });
  fireEvent.click(confirmBtn(DEV, 1));
  await waitFor(async () => expect((await repo.activeSession())!.sets.find((s) => s.setIndex === 0)?.weightKg).toBe(42.5));
  expect(await screen.findByLabelText(`Peso ${DEV} série 2`)).toBeTruthy();
  expect(screen.queryByLabelText(`Peso ${DEV} série 1`)).toBeNull();
});

test('tapping an upcoming line jumps to it', async () => {
  await setup();
  fireEvent.click(screen.getByRole('button', { name: 'Ir para Supino Inclinado (Barra) série 1' }));
  expect(screen.getByLabelText('Peso Supino Inclinado (Barra) série 1')).toBeTruthy();
  expect(screen.queryByLabelText(`Peso ${DEV} série 1`)).toBeNull();
});

test('bi-set confirm labels: go to the partner, then rest', async () => {
  await setup();
  fireEvent.click(screen.getByRole('button', { name: `Ir para ${SUP} série 1` }));
  expect(confirmBtn(SUP, 1).textContent).toBe(`Concluir e ir para ${ELE}`);
  fireEvent.click(confirmBtn(SUP, 1));
  const partner = await screen.findByRole('button', { name: `Confirmar ${ELE} série 1` });
  expect(partner.textContent).toBe('Concluir e descansar');
  expect(screen.queryByRole('timer')).toBeNull();
});

test('a plain set says "Concluir série"', async () => {
  await setup();
  expect(confirmBtn(DEV, 1).textContent).toBe('Concluir série');
});

test('progress header', async () => {
  await setup();
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('0');
  await confirmFirstDev();
  expect(screen.getByText('1 de 29 séries')).toBeTruthy();
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('1');
});

test('an upcoming line shows the predicted value, dimmed', async () => {
  await setup();
  await confirmFirstDev();
  expect(screen.getByRole('button', { name: `Ir para ${DEV} série 3` }).textContent).toBe('3 · 40 kg × 6');
  expect(screen.getByRole('button', { name: 'Ir para Supino Inclinado (Barra) série 1' }).textContent).toBe('1 · 8 reps');
});

test('after confirming a jumped set the focus continues from there, not from the first unfinished set', async () => {
  await setup();
  fireEvent.click(screen.getByRole('button', { name: 'Ir para Supino Inclinado (Barra) série 1' }));
  fireEvent.click(confirmBtn('Supino Inclinado (Barra)', 1));
  expect(await screen.findByLabelText('Peso Supino Inclinado (Barra) série 2')).toBeTruthy();
  expect(screen.queryByLabelText(`Peso ${DEV} série 1`)).toBeNull();
});

test('a failed save shows an error toast and changes nothing', async () => {
  const { repo } = await setup();
  vi.spyOn(repo, 'upsertSession').mockRejectedValueOnce(new Error('disk full'));
  fireEvent.input(screen.getByLabelText(`Peso ${DEV} série 1`), { target: { value: '40' } });
  fireEvent.click(confirmBtn(DEV, 1));
  expect((await screen.findByRole('alert')).textContent).toBe('Não foi possível salvar: tente de novo.');
  expect(screen.getByLabelText(`Peso ${DEV} série 1`)).toBeTruthy();
  expect(screen.queryByRole('timer')).toBeNull();
});
