import { render, screen, fireEvent } from '@testing-library/preact';
import { App } from '../../src/ui/App';
import { openRepo } from '../../src/storage/db';

test('saving the monthly form stores the measurement and shows the V ratio', async () => {
  const name = `body-ui-${Date.now()}`;
  const repo = await openRepo(name);
  await repo.load();
  await repo.setMeta({ onboarded: true });
  render(<App dbName={name} today="2026-12-17" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Corpo' }));
  const vals: Record<string, string> = { Ombro: '120', Peito: '105', Cintura: '80', Braço: '38', Coxa: '60', Panturrilha: '39' };
  for (const [label, v] of Object.entries(vals)) fireEvent.input(await screen.findByLabelText(`${label} (cm)`), { target: { value: v } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar medidas' }));
  expect(await screen.findByText('1,50 (meta 1,60)')).toBeTruthy();
  expect((await repo.load()).measurements).toEqual([{ date: '2026-12-17', ombro: 120, peito: 105, cintura: 80, braco: 38, coxa: 60, panturrilha: 39 }]);
});
