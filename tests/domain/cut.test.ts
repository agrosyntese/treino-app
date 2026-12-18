import { initialCutPlan, currentCutPlan, recalibrate, avgLiftingKcalPerDay, maintenanceKcal, type CutInputs } from '../../src/domain/cut';
import { bmrMifflin } from '../../src/domain/energy';
import { DEFAULT_PROFILE } from '../../src/domain/seed';
import type { WeeklyCheckin } from '../../src/domain/types';
import { mkSession } from '../helpers';

const profile = { ...DEFAULT_PROFILE, sex: 'M' as const, age: 30, heightCm: 175, goalWeightKg: 80, cutActive: true };
const ck = (weekStart: string, weightKg: number, avgIntakeKcal: number | null = null): WeeklyCheckin => ({ weekStart, weightKg, avgIntakeKcal });
const inputs = (over: Partial<CutInputs> = {}): CutInputs => ({ profile, weightKg: 88, sessions: [], checkins: [], today: '2026-12-17', ...over });

test('no sessions → lifting average assumes 0.75 one-hour sessions/day', () => {
  expect(avgLiftingKcalPerDay([], '2026-12-17', 88)).toBe(330);
});
test('lifting average uses the last 14 days of finished sessions (once there are 14 days of history)', () => {
  const s = [
    mkSession('C', '2026-11-20', { startedAt: '2026-11-20T18:00:00', endedAt: '2026-11-20T19:00:00', bodyWeightKg: 84 }),
    mkSession('A', '2026-12-10', { startedAt: '2026-12-10T18:00:00', endedAt: '2026-12-10T19:00:00', bodyWeightKg: 84 }),
  ];
  expect(avgLiftingKcalPerDay(s, '2026-12-17', 88)).toBe(30); // 420 / 14
});

test('initial plan for an 88 kg man', () => {
  const p = initialCutPlan(inputs());
  expect(p.bmr).toBe(1828.75);
  expect(p.source).toBe('formula');
  expect(p.cardioWeeklyKcal).toBe(1848);
  expect(p.cardioFloorKcal).toBe(1848);
  expect(p.cardioCeilKcal).toBe(2640);
  expect(p.foodDeficitKcal).toBe(462);
  expect(p.intakeTargetKcal).toBe(2063);
  expect(p.expectedLossKgPerWeek).toBeCloseTo(0.66, 2);
  expect(p.weeksToGoal).toBeCloseTo(12.12, 1);
  expect(p.goalDate).toBe('2027-03-12');
});
test('food deficit clamps to 300–500', () => {
  expect(initialCutPlan(inputs({ weightKg: 140 })).foodDeficitKcal).toBe(500);
  expect(initialCutPlan(inputs({ weightKg: 55 })).foodDeficitKcal).toBe(300);
});
test('expected loss never exceeds 1% of body weight per week', () => {
  const p = initialCutPlan(inputs({ weightKg: 55 }));
  expect(p.expectedLossKgPerWeek).toBeLessThanOrEqual(0.55 + 1e-9);
});
test('intake target never below BMR', () => {
  const p = currentCutPlan(inputs({ profile: { ...profile, foodDeficitKcal: 2000, cardioWeeklyKcalTarget: 1848 } }));
  expect(p.intakeTargetKcal).toBe(Math.ceil(p.bmr));
});
test('no goal → no forecast', () => {
  const p = initialCutPlan(inputs({ profile: { ...profile, goalWeightKg: null } }));
  expect(p.weeksToGoal).toBeNull();
  expect(p.goalDate).toBeNull();
});
test('currentCutPlan keeps stored deficit and cardio target', () => {
  const p = currentCutPlan(inputs({ profile: { ...profile, foodDeficitKcal: 400, cardioWeeklyKcalTarget: 2000 } }));
  expect(p.foodDeficitKcal).toBe(400);
  expect(p.cardioWeeklyKcal).toBe(2000);
});

describe('recalibrate', () => {
  const base = () => initialCutPlan(inputs());
  test('no check-ins → insufficient data, formula source, nothing changes', () => {
    const r = recalibrate(inputs(), base());
    expect(r.status).toBe('insufficient_data');
    expect(r.plan.source).toBe('formula');
    expect(r.plan.cardioWeeklyKcal).toBe(1848);
    expect(r.changes).toEqual([]);
  });
  test('slow loss raises cardio by 10%', () => {
    const r = recalibrate(inputs({ checkins: [ck('2026-11-30', 88.4), ck('2026-12-07', 88.2), ck('2026-12-14', 88)] }), base());
    expect(r.status).toBe('slow');
    expect(r.plan.cardioWeeklyKcal).toBe(2033);
    expect(r.plan.foodDeficitKcal).toBe(462);
    expect(r.changes[0]).toContain('cardio 1.848 → 2.033 kcal/sem');
  });
  test('slow loss with cardio near the ceiling stops at the ceiling', () => {
    const cur = { ...base(), cardioWeeklyKcal: 2500 };
    const r = recalibrate(inputs({ checkins: [ck('2026-11-30', 88.4), ck('2026-12-07', 88.2), ck('2026-12-14', 88)] }), cur);
    expect(r.plan.cardioWeeklyKcal).toBe(2640);
  });
  test('slow loss at the ceiling lowers intake by 150', () => {
    const cur = { ...base(), cardioWeeklyKcal: 2640 };
    const r = recalibrate(inputs({ checkins: [ck('2026-11-30', 88.4), ck('2026-12-07', 88.2), ck('2026-12-14', 88)] }), cur);
    expect(r.plan.cardioWeeklyKcal).toBe(2640);
    expect(r.plan.foodDeficitKcal).toBe(612);
    expect(r.plan.intakeTargetKcal).toBe(1913);
  });
  test('lowering intake stops at BMR', () => {
    const cur = { ...base(), cardioWeeklyKcal: 2640, foodDeficitKcal: 650 };
    const r = recalibrate(inputs({ checkins: [ck('2026-11-30', 88.4), ck('2026-12-07', 88.2), ck('2026-12-14', 88)] }), cur);
    expect(r.plan.intakeTargetKcal).toBe(1829);
  });
  test('fast loss raises intake first', () => {
    const r = recalibrate(inputs({ checkins: [ck('2026-11-30', 91), ck('2026-12-07', 89.5), ck('2026-12-14', 88)] }), base());
    expect(r.status).toBe('fast');
    expect(r.plan.foodDeficitKcal).toBe(312);
    expect(r.plan.cardioWeeklyKcal).toBe(1848);
  });
  test('fast loss with zero food deficit lowers cardio, never below the floor', () => {
    const cur = { ...base(), foodDeficitKcal: 0, cardioWeeklyKcal: 1900 };
    const r = recalibrate(inputs({ checkins: [ck('2026-11-30', 91), ck('2026-12-07', 89.5), ck('2026-12-14', 88)] }), cur);
    expect(r.plan.cardioWeeklyKcal).toBe(1848);
  });
  test('on track changes nothing', () => {
    const r = recalibrate(inputs({ checkins: [ck('2026-11-30', 89.4), ck('2026-12-07', 88.7), ck('2026-12-14', 88)] }), base());
    expect(r.status).toBe('on_track');
    expect(r.changes).toEqual([]);
  });
  test('with intake data the base becomes measured', () => {
    const r = recalibrate(
      inputs({ checkins: [ck('2026-11-30', 89, null), ck('2026-12-07', 88.5, 2200), ck('2026-12-14', 88, 2200)] }),
      base(),
    );
    expect(r.plan.source).toBe('measured');
    expect(r.plan.baseSpendExCardio).toBe(2750); // 2200 + 0.5 × 1100 − 0 cardio/day
  });
});

test('lifting average default scales with days in row', () => {
  expect(avgLiftingKcalPerDay([], '2026-12-17', 88, 7)).toBe(440);
  expect(avgLiftingKcalPerDay([], '2026-12-17', 88, 1)).toBe(220);
  expect(avgLiftingKcalPerDay([], '2026-12-17', 88, 3)).toBe(330);
});

test('maintenanceKcal for the v1 example (88 kg, 30 y, 175 cm, M, no history) = round(BMR x 1.2 + default lifting)', () => {
  const i = inputs({ profile: { ...profile, cutActive: false } });
  const expected = Math.round(bmrMifflin({ sex: 'M', age: 30, heightCm: 175, weightKg: 88 }) * 1.2 + avgLiftingKcalPerDay([], '2026-12-17', 88, 3));
  expect(maintenanceKcal(i)).toBe(expected);
  expect(Number.isInteger(maintenanceKcal(i))).toBe(true);
});
