export type WorkoutId = 'A' | 'B' | 'C';
export type MuscleGroup =
  | 'peito' | 'costas' | 'ombro_frontal' | 'ombro_lateral' | 'ombro_posterior'
  | 'biceps' | 'triceps' | 'quadriceps' | 'posteriores' | 'gluteos' | 'panturrilha' | 'lombar' | 'abdomen';
export const MUSCLE_GROUPS: MuscleGroup[] = [
  'peito', 'costas', 'ombro_frontal', 'ombro_lateral', 'ombro_posterior',
  'biceps', 'triceps', 'quadriceps', 'posteriores', 'gluteos', 'panturrilha', 'lombar', 'abdomen',
];
export type ExerciseKind = 'weighted' | 'bodyweight' | 'timed';
export type CardioType = 'corrida' | 'caminhada' | 'caminhada_inclinada';

export interface ExerciseTemplate {
  id: string;
  name: string;
  kind: ExerciseKind;
  sets: number;
  /** null/null = "até a falha" */
  repMin: number | null;
  repMax: number | null;
  /** for kind 'timed' */
  seconds?: number;
  /** groups[0] = primary */
  groups: MuscleGroup[];
  incrementKg: number;
  restSec: number;
  /** bi-set with the next exercise */
  pairWithNext?: boolean;
  technique?: string;
  protocol?: string;
  note?: string;
}

export interface WorkoutTemplate {
  id: WorkoutId;
  name: string;
  focus: string;
  kcalLabel: string;
  exercises: ExerciseTemplate[];
  cardioNote: string;
}

export interface SetLog {
  exerciseId: string;
  setIndex: number;
  weightKg: number | null;
  reps: number | null;
  seconds?: number;
  extras?: { weightKg: number | null; reps: number }[];
  doneAt: string;
}

export interface CardioLog { type: CardioType; km: number; minutes?: number; }

export interface Session {
  id: string;
  workoutId: WorkoutId;
  /** YYYY-MM-DD, local, day the session started */
  date: string;
  startedAt: string;
  endedAt?: string;
  bodyWeightKg: number | null;
  sets: SetLog[];
  cardio?: CardioLog;
}

export type ShapeGoal = 'V' | 'perna' | 'equilibrado';

export interface Profile {
  sex: 'M' | 'F';
  age: number;
  heightCm: number;
  goalWeightKg: number | null;
  shapeGoal: ShapeGoal;
  vRatioTarget: number;
  cutActive: boolean;
  foodDeficitKcal: number;
  cardioWeeklyKcalTarget: number | null;
  /** daily intake target, frozen between weekly check-ins */
  intakeTargetKcal?: number | null;
  /** targets as they were before this week's check-in, so re-saving the same week recalibrates once */
  cutBaseline?: { weekStart: string; foodDeficitKcal: number; cardioWeeklyKcalTarget: number } | null;
}

export interface WeeklyCheckin { weekStart: string; weightKg: number; avgIntakeKcal: number | null; }

export interface Measurement {
  date: string;
  ombro: number; peito: number; cintura: number; braco: number; coxa: number; panturrilha: number;
}

export interface StructuralChange { workoutId: WorkoutId; exerciseId: string; deltaSets: number; }

export interface Suggestion {
  id: string;
  createdAt: string;
  reason: string;
  changes: StructuralChange[];
  status: 'pending' | 'applied' | 'rejected';
}
