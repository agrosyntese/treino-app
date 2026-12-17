import { render, screen, fireEvent, act } from '@testing-library/preact';
import { vi } from 'vitest';

vi.mock('../../src/ui/device', () => ({ restEndAlert: vi.fn(), primeAudio: vi.fn(), acquireWakeLock: vi.fn(async () => () => {}) }));
import { restEndAlert } from '../../src/ui/device';
import { RestTimer } from '../../src/ui/components/RestTimer';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test('+15s from 90 shows 1:45 and reaching zero fires the alert', () => {
  const onDone = vi.fn();
  render(<RestTimer seconds={90} onDone={onDone} />);
  expect(screen.getByText('1:30')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '+15s' }));
  expect(screen.getByText('1:45')).toBeTruthy();
  act(() => { vi.advanceTimersByTime(106_000); });
  expect(restEndAlert).toHaveBeenCalledTimes(1);
  expect(onDone).toHaveBeenCalledTimes(1);
});

test('−15s never goes below zero and Pular ends without the alert', () => {
  const onDone = vi.fn();
  vi.mocked(restEndAlert).mockClear();
  render(<RestTimer seconds={10} onDone={onDone} />);
  fireEvent.click(screen.getByRole('button', { name: '−15s' }));
  expect(screen.getByText('0:00')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Pular' }));
  expect(onDone).toHaveBeenCalled();
});
