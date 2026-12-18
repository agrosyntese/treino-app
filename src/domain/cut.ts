import { addDays } from './dates';
import { bmrMifflin, cardioKcal, liftingKcal, sessionKcal } from './energy';
import { formatNumber } from './numbers';
import { trainingDaysPerWeek } from './rotation';
import type { Profile, Session, WeeklyCheckin } from './types';
import { trainDaysInRow } from './workouts';
import { weeklyLossRate } from './weightTrend';

export const KCAL_PER_KG = 7700;
export const CARDIO_FLOOR_KM = 21;
export const CARDIO_CEIL_KM = 30;
export const CARDIO_STEP = 1.1;
const FOOD_STEP = 150;
const LOSS_MIN_PCT = 0.005;
const LOSS_MAX_PCT = 0.01;
const LOSS_TARGET_PCT = 0.0075;

export interface CutInputs { profile: Profile; weightKg: number; sessions: Session[]; checkins: WeeklyCheckin[]; today: string; }
export interface CutPlan {
  bmr: number;
  baseSpendExCardio: number;
  source: 'formula' | 'measured';
  foodDeficitKcal: number;
  intakeTargetKcal: number;
  cardioWeeklyKcal: number;
  cardioFloorKcal: number;
  cardioCeilKcal: number;
  expectedLossKgPerWeek: number;
  weeksToGoal: number | null;
  goalDate: string | null;
}
export type RecalStatus = 'insufficient_data' | 'on_track' | 'slow' | 'fast';
export interface Recalibration { plan: CutPlan; status: RecalStatus; changes: string[]; }

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const fmt = (n: number, d = 0) => formatNumber(n, d);

function last14(sessions: Session[], today: string): Session[] {
  const from = addDays(today, -14);
  return sessions.filter((s) => s.endedAt && s.date >= from && s.date < today);
}

export function avgLiftingKcalPerDay(sessions: Session[], today: string, weightKg: number, daysInRow = 3): number {
  const recent = last14(sessions, today);
  const first = sessions.filter((s) => s.endedAt).map((s) => s.date).sort()[0];
  // keep the default until there are 14 full days of history, so one workout doesn't swing the target
  if (recent.length === 0 || !first || first > addDays(today, -14)) return (trainingDaysPerWeek(daysInRow) / 7) * liftingKcal(weightKg, 60);
  return Math.round(recent.reduce((n, s) => n + sessionKcal(s, weightKg).lifting, 0) / 14);
}

function avgCardioKcalPerDay(sessions: Session[], today: string, weightKg: number): number {
  return last14(sessions, today).reduce((n, s) => n + sessionKcal(s, weightKg).cardio, 0) / 14;
}

function base(i: CutInputs): { bmr: number; baseSpendExCardio: number; source: CutPlan['source'] } {
  const bmr = bmrMifflin({ ...i.profile, weightKg: i.weightKg });
  const rate = weeklyLossRate(i.checkins);
  const intakes = [...i.checkins]
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart))
    .slice(-4)
    .map((c) => c.avgIntakeKcal)
    .filter((x): x is number => x !== null);
  if (rate !== null && intakes.length >= 2) {
    const avgIntake = intakes.reduce((a, b) => a + b, 0) / intakes.length;
    const measured = avgIntake + (rate * KCAL_PER_KG) / 7 - avgCardioKcalPerDay(i.sessions, i.today, i.weightKg);
    return { bmr, baseSpendExCardio: Math.round(measured), source: 'measured' };
  }
  return { bmr, baseSpendExCardio: bmr * 1.2 + avgLiftingKcalPerDay(i.sessions, i.today, i.weightKg, trainDaysInRow(i.profile)), source: 'formula' };
}

function buildPlan(i: CutInputs, foodDeficitKcal: number, storedCardioKcal: number): CutPlan {
  const b = base(i);
  // the 30 km ceiling is a hard limit at the CURRENT weight
  const cardioWeeklyKcal = Math.min(storedCardioKcal, cardioKcal('corrida', CARDIO_CEIL_KM, i.weightKg));
  const minIntake = Math.ceil(b.bmr);
  const intakeTargetKcal = Math.max(minIntake, Math.round(b.baseSpendExCardio - foodDeficitKcal));
  const effectiveDeficit = Math.max(0, b.baseSpendExCardio - intakeTargetKcal);
  const expectedLossKgPerWeek = (effectiveDeficit * 7 + cardioWeeklyKcal) / KCAL_PER_KG;
  const goal = i.profile.goalWeightKg;
  const weeksToGoal = goal !== null && goal < i.weightKg && expectedLossKgPerWeek > 0 ? (i.weightKg - goal) / expectedLossKgPerWeek : null;
  return {
    ...b,
    foodDeficitKcal: Math.round(Math.min(foodDeficitKcal, Math.max(0, b.baseSpendExCardio - minIntake))),
    intakeTargetKcal,
    cardioWeeklyKcal,
    cardioFloorKcal: cardioKcal('corrida', CARDIO_FLOOR_KM, i.weightKg),
    cardioCeilKcal: cardioKcal('corrida', CARDIO_CEIL_KM, i.weightKg),
    expectedLossKgPerWeek,
    weeksToGoal,
    goalDate: weeksToGoal === null ? null : addDays(i.today, Math.round(weeksToGoal * 7)),
  };
}

export function initialCutPlan(i: CutInputs): CutPlan {
  const cardio = cardioKcal('corrida', CARDIO_FLOOR_KM, i.weightKg);
  let food = clamp(Math.round((LOSS_TARGET_PCT * i.weightKg * KCAL_PER_KG - cardio) / 7), 300, 500);
  const maxWeekly = LOSS_MAX_PCT * i.weightKg * KCAL_PER_KG;
  if (food * 7 + cardio > maxWeekly) food = Math.max(0, Math.floor((maxWeekly - cardio) / 7));
  return buildPlan(i, food, cardio);
}

/** Daily kcal that keeps the weight (spending without cardio): the number shown on Treino when no cut is on. */
export function maintenanceKcal(i: CutInputs): number {
  return Math.round(initialCutPlan(i).baseSpendExCardio);
}

/** Plan for a cut already in progress: keeps the stored food deficit and cardio target. */
export function currentCutPlan(i: CutInputs): CutPlan {
  const { cardioWeeklyKcalTarget: cardio, foodDeficitKcal } = i.profile;
  if (cardio === null) return initialCutPlan(i);
  return buildPlan(i, foodDeficitKcal, cardio);
}

export function recalibrate(i: CutInputs, current: CutPlan): Recalibration {
  const rate = weeklyLossRate(i.checkins);
  let food = current.foodDeficitKcal;
  let cardio = current.cardioWeeklyKcal;
  if (rate === null) return { plan: buildPlan(i, food, cardio), status: 'insufficient_data', changes: [] };

  const probe = buildPlan(i, food, cardio);
  const pct = rate / i.weightKg;
  const pctTxt = `${fmt(rate, 2)} kg/sem (${fmt(pct * 100, 2)}%)`;
  const changes: string[] = [];
  let status: RecalStatus = 'on_track';

  if (pct < LOSS_MIN_PCT) {
    status = 'slow';
    if (cardio < probe.cardioCeilKcal) {
      const next = Math.min(probe.cardioCeilKcal, Math.round(cardio * CARDIO_STEP));
      changes.push(`Perda de ${pctTxt} abaixo de 0,5% → cardio ${fmt(cardio)} → ${fmt(next)} kcal/sem`);
      cardio = next;
    } else {
      const before = probe.intakeTargetKcal;
      food += FOOD_STEP;
      const after = buildPlan(i, food, cardio).intakeTargetKcal;
      changes.push(
        after < before
          ? `Perda de ${pctTxt} abaixo de 0,5% e cardio no teto → comida ${fmt(before)} → ${fmt(after)} kcal/dia`
          : `Perda de ${pctTxt} abaixo de 0,5%, mas cardio no teto e comida já na taxa basal: revise a alimentação`,
      );
    }
  } else if (pct > LOSS_MAX_PCT) {
    status = 'fast';
    if (food > 0) {
      const before = probe.intakeTargetKcal;
      food = Math.max(0, food - FOOD_STEP);
      changes.push(`Perda de ${pctTxt} acima de 1% → comida ${fmt(before)} → ${fmt(buildPlan(i, food, cardio).intakeTargetKcal)} kcal/dia`);
    } else {
      const next = Math.max(probe.cardioFloorKcal, Math.round(cardio / CARDIO_STEP));
      if (next !== cardio) changes.push(`Perda de ${pctTxt} acima de 1% → cardio ${fmt(cardio)} → ${fmt(next)} kcal/sem`);
      cardio = next;
    }
  }
  return { plan: buildPlan(i, food, cardio), status, changes };
}
