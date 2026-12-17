import { render } from '@testing-library/preact';
import { LineChart } from '../../src/ui/components/LineChart';

test('one point per entry plus a target line', () => {
  const { container } = render(
    <LineChart points={[{ x: '2026-11-30', y: 88.4 }, { x: '2026-12-07', y: 88.2 }, { x: '2026-12-14', y: 88 }]} unit="kg" target={80} />,
  );
  expect(container.querySelectorAll('circle')).toHaveLength(3);
  expect(container.querySelector('[data-testid="target"]')).toBeTruthy();
});

test('fewer than 2 points shows a hint instead of a chart', () => {
  const { container, getByText } = render(<LineChart points={[{ x: '2026-12-14', y: 88 }]} unit="kg" />);
  expect(container.querySelector('svg')).toBeNull();
  expect(getByText('Poucos dados para o gráfico ainda.')).toBeTruthy();
});
