import type { ExerciseTemplate, Profile, WorkoutTemplate } from './types';

type Ex = Omit<ExerciseTemplate, 'restSec'> & { restSec?: number };
const ex = (e: Ex): ExerciseTemplate => ({ restSec: 90, ...e });

const REST_PAUSE = '+ 1 série de Rest-Pause';

export const SEED_WORKOUTS: WorkoutTemplate[] = [
  {
    id: 'A',
    name: 'PUSH',
    focus: 'Ombros 3D, peito superior e infra',
    kcalLabel: '580–680 kcal',
    cardioNote: 'Corrida moderada ou caminhada rápida',
    exercises: [
      ex({ id: 'a1', name: 'Desenvolvimento Militar (Barra)', kind: 'weighted', sets: 3, repMin: 6, repMax: 8,
        groups: ['ombro_frontal', 'ombro_lateral', 'triceps'], incrementKg: 2.5, technique: REST_PAUSE,
        protocol: 'Na última série: vá até a falha, descanse 15s, faça o quanto aguentar, descanse 15s e finalize com as últimas reps possíveis.',
        note: 'Foco: largura e densidade frontal.' }),
      ex({ id: 'a2', name: 'Supino Inclinado (Barra)', kind: 'weighted', sets: 3, repMin: 8, repMax: 10,
        groups: ['peito', 'ombro_frontal', 'triceps'], incrementKg: 2.5, technique: 'Excêntrica lenta (3s)' }),
      ex({ id: 'a3', name: 'Supino Inclinado (Halter)', kind: 'weighted', sets: 4, repMin: 10, repMax: 12,
        groups: ['peito', 'ombro_frontal'], incrementKg: 2, pairWithNext: true,
        technique: 'Sem descanso entre o supino e a elevação. Pré-exaure o deltoide e o finaliza no isolado.' }),
      ex({ id: 'a4', name: 'Elevação Lateral (Halter)', kind: 'weighted', sets: 3, repMin: 12, repMax: 15,
        groups: ['ombro_lateral'], incrementKg: 1 }),
      ex({ id: 'a5', name: 'Elevação Lateral (Cabo)', kind: 'weighted', sets: 3, repMin: 10, repMax: 12,
        groups: ['ombro_lateral'], incrementKg: 2.5, technique: 'Dropset triplo na última série',
        protocol: 'Tensão constante. Falhou? Tire 20% do peso. Falhou de novo? Tire mais 20%.' }),
      ex({ id: 'a6', name: 'Crucifixo Inclinado (Cabo)', kind: 'weighted', sets: 3, repMin: 12, repMax: 15,
        groups: ['peito'], incrementKg: 2.5, technique: 'Pico de contração 2s' }),
      ex({ id: 'a7', name: 'Paralelas', kind: 'bodyweight', sets: 3, repMin: null, repMax: null,
        groups: ['triceps', 'peito'], incrementKg: 2.5, pairWithNext: true, technique: 'Foco em exaustão' }),
      ex({ id: 'a8', name: 'Tríceps Corda', kind: 'weighted', sets: 3, repMin: 15, repMax: 15,
        groups: ['triceps'], incrementKg: 2.5 }),
      ex({ id: 'a9', name: 'Elevação de Pernas (Suspenso)', kind: 'bodyweight', sets: 4, repMin: 15, repMax: 20,
        groups: ['abdomen'], incrementKg: 2.5, technique: 'Foco em abdômen infra' }),
    ],
  },
  {
    id: 'B',
    name: 'PULL',
    focus: 'Largura das costas (V-Taper) e densidade de posterior de ombro',
    kcalLabel: '650–750 kcal',
    cardioNote: 'Corrida moderada ou caminhada rápida',
    exercises: [
      ex({ id: 'b1', name: 'Levantamento Terra', kind: 'weighted', sets: 3, repMin: 5, repMax: 8,
        groups: ['posteriores', 'lombar', 'costas', 'gluteos'], incrementKg: 5, technique: 'Carga máxima / Explosão' }),
      ex({ id: 'b2', name: 'Puxada Alta', kind: 'weighted', sets: 3, repMin: 10, repMax: 12,
        groups: ['costas', 'biceps'], incrementKg: 2.5, technique: REST_PAUSE }),
      ex({ id: 'b3', name: 'Remada Curvada (Barra)', kind: 'weighted', sets: 4, repMin: 8, repMax: 10,
        groups: ['costas', 'ombro_posterior', 'biceps'], incrementKg: 2.5, pairWithNext: true, technique: 'Pegada pronada' }),
      ex({ id: 'b4', name: 'Face Pull (Corda)', kind: 'weighted', sets: 4, repMin: 15, repMax: 15,
        groups: ['ombro_posterior'], incrementKg: 2.5, technique: 'Estímulo ao deltoide posterior' }),
      ex({ id: 'b5', name: 'Crucifixo Inverso (Máq/Halter)', kind: 'weighted', sets: 3, repMin: 15, repMax: 15,
        groups: ['ombro_posterior'], incrementKg: 1, technique: 'Isolamento de posterior' }),
      ex({ id: 'b6', name: 'Elevação Lateral (Halter)', kind: 'weighted', sets: 3, repMin: 15, repMax: 20,
        groups: ['ombro_lateral'], incrementKg: 1, technique: '"Pump" final de ombro' }),
      ex({ id: 'b7', name: 'Rosca Direta', kind: 'weighted', sets: 3, repMin: 10, repMax: 10,
        groups: ['biceps'], incrementKg: 2, pairWithNext: true, technique: 'Braços completos' }),
      ex({ id: 'b8', name: 'Rosca Martelo', kind: 'weighted', sets: 3, repMin: 12, repMax: 12,
        groups: ['biceps'], incrementKg: 1 }),
      ex({ id: 'b9', name: 'Abdominal Supra (Cabo)', kind: 'weighted', sets: 4, repMin: 15, repMax: 15,
        groups: ['abdomen'], incrementKg: 2.5, technique: 'Foco em hipertrofia dos "gomos"' }),
      ex({ id: 'b10', name: 'Prancha', kind: 'timed', sets: 3, repMin: null, repMax: null, seconds: 60,
        groups: ['abdomen'], incrementKg: 0 }),
    ],
  },
  {
    id: 'C',
    name: 'LEGS',
    focus: 'Força bruta de membros inferiores e estabilidade central',
    kcalLabel: '700–850 kcal',
    cardioNote: 'Se as pernas estiverem muito fadigadas, faça caminhada inclinada.',
    exercises: [
      ex({ id: 'c1', name: 'Agachamento Livre (Barra)', kind: 'weighted', sets: 4, repMin: 6, repMax: 8,
        groups: ['quadriceps', 'gluteos', 'posteriores'], incrementKg: 5, technique: 'Pesado, foco em técnica' }),
      ex({ id: 'c2', name: 'Leg Press 45°', kind: 'weighted', sets: 3, repMin: 12, repMax: 15,
        groups: ['quadriceps', 'gluteos'], incrementKg: 5, technique: REST_PAUSE }),
      ex({ id: 'c3', name: 'Stiff (Halteres)', kind: 'weighted', sets: 4, repMin: 10, repMax: 10,
        groups: ['posteriores', 'gluteos'], incrementKg: 2, pairWithNext: true, technique: 'Sem descanso' }),
      ex({ id: 'c4', name: 'Mesa Flexora', kind: 'weighted', sets: 4, repMin: 12, repMax: 12,
        groups: ['posteriores'], incrementKg: 2.5 }),
      ex({ id: 'c5', name: 'Cadeira Extensora', kind: 'weighted', sets: 3, repMin: 15, repMax: 15,
        groups: ['quadriceps'], incrementKg: 2.5, technique: 'Dropset final' }),
      ex({ id: 'c6', name: 'Panturrilha em Pé', kind: 'weighted', sets: 5, repMin: 15, repMax: 20,
        groups: ['panturrilha'], incrementKg: 2.5, restSec: 30, technique: 'Descanso curto (30s)' }),
      ex({ id: 'c7', name: 'Abdominal Rodinha (Ab Wheel)', kind: 'bodyweight', sets: 3, repMin: null, repMax: null,
        groups: ['abdomen'], incrementKg: 0, technique: 'Foco em core/estabilidade' }),
      ex({ id: 'c8', name: 'Prancha Abdominal', kind: 'timed', sets: 3, repMin: null, repMax: null, seconds: 60,
        groups: ['abdomen'], incrementKg: 0, technique: 'Estabilização final' }),
    ],
  },
];

export const DEFAULT_PROFILE: Profile = {
  sex: 'M',
  age: 30,
  heightCm: 175,
  goalWeightKg: null,
  shapeGoal: 'V',
  vRatioTarget: 1.6,
  cutActive: false,
  foodDeficitKcal: 500,
  cardioWeeklyKcalTarget: null,
};

export const trainingTips = (daysInRow: number): string[] => [
  'Se no treino de perna não conseguir fazer o cardio, troque para outro dia e ajuste a distância que não foi feita.',
  'A ideia é bater a meta de cardio da semana, que aparece no painel Cardio semana.',
  daysInRow >= 7
    ? 'Treine todos os dias, sem folga fixa: descanse quando o corpo pedir e retorne de onde parou.'
    : `Treine ${daysInRow} ${daysInRow === 1 ? 'dia seguido' : 'dias seguidos'}, descanse 1 e retorne de onde parou.`,
];
export const TRAINING_TIPS: string[] = trainingTips(3);
