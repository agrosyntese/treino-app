import { localDate, weekStart, addDays, daysBetween } from '../../src/domain/dates';

test('localDate uses local time, not UTC (Sunday 23:50 stays Sunday)', () => {
  expect(localDate(new Date(2026, 11, 20, 23, 50))).toBe('2026-12-20');
});
test('weekStart returns the Monday of the week', () => {
  expect(weekStart('2026-12-20')).toBe('2026-12-14');
  expect(weekStart('2026-12-21')).toBe('2026-12-21');
  expect(weekStart('2026-12-17')).toBe('2026-12-14');
});
test('addDays crosses month and year', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
});
test('daysBetween counts calendar days', () => {
  expect(daysBetween('2026-12-14', '2026-12-21')).toBe(7);
  expect(daysBetween('2026-12-21', '2026-12-14')).toBe(-7);
});
