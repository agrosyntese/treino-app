import { vRatio, bodyReadings } from '../../src/domain/body';
import type { Measurement } from '../../src/domain/types';

const m = (date: string, o: Partial<Measurement> = {}): Measurement => ({ date, ombro: 120, peito: 105, cintura: 80, braco: 38, coxa: 60, panturrilha: 39, ...o });
const kinds = (r: ReturnType<typeof bodyReadings>) => r.map((x) => x.kind + (x.group ? `:${x.group}` : ''));

test('vRatio = shoulder / waist with 2 decimals', () => {
  expect(vRatio(m('2026-12-01'))).toBe(1.5);
  expect(vRatio(m('2026-12-01', { ombro: 121, cintura: 83 }))).toBe(1.46);
});

test('off-cut: flat ratio over 3 measures below target → v_stalled', () => {
  const ms = [m('2026-10-01'), m('2026-11-01', { ombro: 120.5, cintura: 80.3 }), m('2026-12-01', { ombro: 120.4, cintura: 80.2 })];
  expect(kinds(bodyReadings(ms, [], false, 1.6))).toContain('v_stalled');
});
test('off-cut: growing ratio → no v_stalled', () => {
  const ms = [m('2026-10-01'), m('2026-11-01', { ombro: 121 }), m('2026-12-01', { ombro: 122.5 })];
  expect(kinds(bodyReadings(ms, [], false, 1.6))).not.toContain('v_stalled');
});
test('cut active never yields v_stalled or lagging, even if the ratio is flat', () => {
  const ms = [m('2026-10-01'), m('2026-11-01'), m('2026-12-01')];
  const k = kinds(bodyReadings(ms, [], true, 1.6));
  expect(k).not.toContain('v_stalled');
  expect(k.some((x) => x.startsWith('lagging'))).toBe(false);
});
test('cut: shoulder held and waist falling', () => {
  const ms = [m('2026-11-01', { ombro: 120, cintura: 85 }), m('2026-12-01', { ombro: 119.8, cintura: 83 })];
  expect(kinds(bodyReadings(ms, [], true, 1.6))).toEqual(['shoulder_held', 'waist_falling']);
});
test('cut: shoulder dropping more than 0.5 cm', () => {
  const ms = [m('2026-11-01', { ombro: 120 }), m('2026-12-01', { ombro: 119 })];
  expect(kinds(bodyReadings(ms, [], true, 1.6))).toContain('shoulder_dropping');
});
test('off-cut: arm flat while shoulder grows → lagging braco', () => {
  const ms = [m('2026-10-01'), m('2026-11-01', { ombro: 121, coxa: 61, panturrilha: 39.5 }), m('2026-12-01', { ombro: 122, coxa: 62, panturrilha: 40 })];
  expect(kinds(bodyReadings(ms, [], false, 1.4))).toEqual(['lagging:braco']);
});
test('fewer than 3 measures → no trend readings', () => {
  const ms = [m('2026-11-01'), m('2026-12-01')];
  expect(bodyReadings(ms, [], false, 1.6)).toEqual([]);
});
test('weight up with stable waist → good; both up → alert', () => {
  const ck = [{ weekStart: '2026-10-26', weightKg: 80, avgIntakeKcal: null }, { weekStart: '2026-11-30', weightKg: 81, avgIntakeKcal: null }];
  const good = [m('2026-11-01', { cintura: 80 }), m('2026-12-01', { cintura: 80.3 })];
  expect(kinds(bodyReadings(good, ck, false, 1.6))).toContain('weight_waist_good');
  const bad = [m('2026-11-01', { cintura: 80 }), m('2026-12-01', { cintura: 82 })];
  expect(kinds(bodyReadings(bad, ck, false, 1.6))).toContain('weight_waist_alert');
});
