import { proposeAdjustment, applySuggestion, missingFocusText } from '../../src/domain/suggestions';
import { weeklySetsPerGroup } from '../../src/domain/volume';
import { balance } from '../../src/domain/analysis';
import { SEED_WORKOUTS } from '../../src/domain/seed';
import type { WorkoutTemplate } from '../../src/domain/types';

const NOW = '2026-12-17T10:00:00.000Z';
const byId = (ws: WorkoutTemplate[], id: string) => ws.flatMap((w) => w.exercises).find((e) => e.id === id)!;
const group = (ws: WorkoutTemplate[], id: string) => byId(ws, id).groups[0];
const withSets = (sets: Record<string, number>) => {
  const ws: WorkoutTemplate[] = structuredClone(SEED_WORKOUTS);
  for (const [id, n] of Object.entries(sets)) byId(ws, id).sets = n;
  return ws;
};

test('leve panturrilha proposes +sets on a panturrilha exercise', () => {
  const ws = withSets({ c6: 3 }); // calf raise at 3 sets → 5,25/week
  const { suggestion: s } = proposeAdjustment(ws, { kind: 'leve', group: 'panturrilha' }, 3, NOW);
  expect(s).not.toBeNull();
  expect(s!.status).toBe('pending');
  expect(s!.changes.find((c) => c.exerciseId === 'c6')?.deltaSets).toBe(2); // up to the 5-set cap
  for (const c of s!.changes) expect(group(ws, c.exerciseId) === 'panturrilha').toBe(c.deltaSets > 0);
  expect(s!.changes.reduce((n, c) => n + c.deltaSets, 0)).toBe(0);
  expect(s!.reason).toContain('panturrilha');
  expect(s!.reason).toContain('+2 em panturrilha');
});

test('leve panturrilha on the seed (calf raise already at 5 sets) says to add another exercise', () => {
  expect(proposeAdjustment(SEED_WORKOUTS, { kind: 'leve', group: 'panturrilha' }, 3, NOW)).toEqual({
    suggestion: null,
    reason: 'Panturrilha: os exercícios já estão no máximo de 5 séries. Para crescer isso, adicione outro em Meus treinos (ex.: Panturrilha em pé).',
  });
});

test('pesado on a group that never donates explains it instead of the generic limits', () => {
  const ws: WorkoutTemplate[] = structuredClone(SEED_WORKOUTS);
  for (const w of ws) for (const e of w.exercises) { e.groups = ['gluteos']; e.sets = 5; }
  expect(weeklySetsPerGroup(ws, 3).gluteos).toBeGreaterThan(20);
  expect(proposeAdjustment(ws, { kind: 'pesado', group: 'gluteos' }, 3, NOW)).toEqual({
    suggestion: null,
    reason: 'Glúteos não perde séries automaticamente: reduza manualmente em Meus treinos se quiser.',
  });
});

test('pesado group gives sets away to the lightest group', () => {
  const ws = withSets({ a6: 5, c6: 3 });
  const before = weeklySetsPerGroup(ws, 3);
  expect(before.peito).toBeGreaterThan(23); // ~24/week
  const { suggestion: s } = proposeAdjustment(ws, { kind: 'pesado', group: 'peito' }, 3, NOW);
  expect(s).not.toBeNull();
  const peitoDelta = s!.changes.filter((c) => group(ws, c.exerciseId) === 'peito').reduce((n, c) => n + c.deltaSets, 0);
  expect(peitoDelta).toBeLessThan(0);
  for (const c of s!.changes) expect(group(ws, c.exerciseId) === 'peito').toBe(c.deltaSets < 0);
  // panturrilha is the lowest group below 20 → it receives first, and the most
  const ups = s!.changes.filter((c) => c.deltaSets > 0);
  const top = ups.reduce((a, b) => (b.deltaSets > a.deltaSets ? b : a));
  expect(group(ws, top.exerciseId)).toBe('panturrilha');
  const after = weeklySetsPerGroup(applySuggestion(ws, s!), 3);
  expect(after.peito).toBeLessThanOrEqual(20);
  for (const c of ups) expect(after[group(ws, c.exerciseId)]).toBeLessThanOrEqual(20);
});

test('balance moves from strong to weak', () => {
  const ws = withSets({ b3: 2 }); // costas 11,4 vs peito 20,1 → 57%
  expect(balance(weeklySetsPerGroup(ws, 3))).toEqual([{ weak: 'costas', strong: 'peito', pct: 57 }]);
  const { suggestion: s } = proposeAdjustment(ws, { kind: 'balance', weak: 'costas', strong: 'peito' }, 3, NOW);
  expect(s).not.toBeNull();
  for (const c of s!.changes) expect(group(ws, c.exerciseId)).toBe(c.deltaSets > 0 ? 'costas' : 'peito');
  expect(s!.reason).toContain('costas recebe 57% do trabalho de peito');
  expect(balance(weeklySetsPerGroup(applySuggestion(ws, s!), 3))).toEqual([]);
});

test('gluteos leve on seed returns no suggestion and the missing-focus reason', () => {
  expect(weeklySetsPerGroup(SEED_WORKOUTS, 1).gluteos).toBeLessThan(10); // leve with 1 day in a row
  const r = proposeAdjustment(SEED_WORKOUTS, { kind: 'leve', group: 'gluteos' }, 1, NOW);
  expect(r).toEqual({ suggestion: null, reason: missingFocusText('gluteos', 'Elevação pélvica') });
  expect(r.reason).toBe('Nenhum exercício com glúteos como foco nos seus treinos. Para crescer isso, adicione um em Meus treinos (ex.: Elevação pélvica).');
});

test('pesado with no group left to receive (seed, 7 days in a row) says so instead of the 2-5 sets limit', () => {
  const r = proposeAdjustment(SEED_WORKOUTS, { kind: 'pesado', group: 'peito' }, 7, NOW);
  expect(r).toEqual({
    suggestion: null,
    reason: 'Nenhum outro músculo pode receber essas séries: os demais estão perto de 20 por semana, não têm exercício próprio ou já estão com 5 séries em cada exercício. Para reduzir, tire séries em Meus treinos ou diminua os dias seguidos.',
  });
});

test('pesado whose exercises are all at 2 sets still gives the 2-5 sets limit', () => {
  const ws = [withSets({ a2: 2, a3: 2, a6: 2 })[0]]; // workout A alone: peito at 2 sets per exercise, nothing to give
  const d = 7;
  expect(weeklySetsPerGroup(ws, d).peito).toBeGreaterThan(20);
  expect(proposeAdjustment(ws, { kind: 'pesado', group: 'peito' }, d, NOW)).toEqual({ suggestion: null, reason: 'Os exercícios já estão no limite de 2 a 5 séries.' });
});
