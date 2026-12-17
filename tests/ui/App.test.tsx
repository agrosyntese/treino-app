import { render, screen } from '@testing-library/preact';
import { App } from '../../src/ui/App';

test('renders the five tabs', () => {
  render(<App />);
  for (const label of ['Treino', 'Secagem', 'Corpo', 'Análise', 'Ajustes']) {
    expect(screen.getByRole('button', { name: label })).toBeTruthy();
  }
});
