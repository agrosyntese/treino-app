import { weeklyLossRate } from '../../src/domain/weightTrend';

const c = (weekStart: string, weightKg: number) => ({ weekStart, weightKg, avgIntakeKcal: null });

test('fewer than 3 check-ins → null', () => {
  expect(weeklyLossRate([c('2026-12-07', 88), c('2026-12-14', 87.5)])).toBeNull();
});
test('steady 0.5 kg/week loss', () => {
  expect(weeklyLossRate([c('2026-11-23', 88), c('2026-11-30', 87.5), c('2026-12-07', 87), c('2026-12-14', 86.5)])).toBeCloseTo(0.5, 5);
});
test('noisy series uses the regression, not the last weigh-in', () => {
  expect(weeklyLossRate([c('2026-11-23', 88), c('2026-11-30', 88.6), c('2026-12-07', 87.2), c('2026-12-14', 87.4)])).toBeCloseTo(0.32, 2);
});
test('uses only the last 4 and handles unsorted input and skipped weeks', () => {
  const r = weeklyLossRate([c('2026-12-14', 86), c('2026-10-05', 95), c('2026-11-30', 87), c('2026-11-16', 88), c('2026-12-07', 86.5)]);
  expect(r).toBeCloseTo(0.5, 5);
});
test('weight going up gives a negative rate', () => {
  expect(weeklyLossRate([c('2026-11-30', 80), c('2026-12-07', 80.5), c('2026-12-14', 81)])).toBeCloseTo(-0.5, 5);
});
