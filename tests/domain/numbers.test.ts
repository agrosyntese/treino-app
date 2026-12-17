import { parseDecimal, formatNumber, kcalRange } from '../../src/domain/numbers';

test('parseDecimal accepts comma decimals from pt-BR keyboards', () => {
  expect(parseDecimal('42,5')).toBe(42.5);
  expect(parseDecimal(' 40 ')).toBe(40);
  expect(parseDecimal('37.5')).toBe(37.5);
});
test('parseDecimal returns null for empty or garbage, never NaN', () => {
  expect(parseDecimal('')).toBeNull();
  expect(parseDecimal('abc')).toBeNull();
  expect(parseDecimal('4,5,6')).toBeNull();
});
test('formatNumber uses comma and optional decimals', () => {
  expect(formatNumber(42.5, 1)).toBe('42,5');
  expect(formatNumber(40)).toBe('40');
  expect(formatNumber(1848)).toBe('1.848');
});
test('kcalRange is ±20% rounded to 10', () => {
  expect(kcalRange(650)).toEqual([520, 780]);
});
