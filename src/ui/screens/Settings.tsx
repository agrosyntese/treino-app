import { useState } from 'preact/hooks';
import { weekStart } from '../../domain/dates';
import { parseDecimal } from '../../domain/numbers';
import type { Profile, ShapeGoal } from '../../domain/types';
import { BackupCard } from '../components/BackupCard';
import { SaveButton } from '../components/SaveButton';
import { guarded, latestWeight, type Ctx } from '../ctx';
import { refreshSuggestion } from '../suggest';
import { DaysInRow, MyWorkouts } from './MyWorkouts';
import { toInput } from './sessionLogic';

const GOALS: Record<ShapeGoal, string> = { V: 'Shape em V (ombro/costas)', perna: 'Foco em perna', equilibrado: 'Equilibrado',
  peitoral: 'Peitoral', bracos: 'Braços', gluteo_posterior: 'Glúteo e posterior',
};

export function ProfileForm({ ctx, onboarding }: { ctx: Ctx; onboarding?: boolean }) {
  const p = ctx.data.profile;
  const [f, setF] = useState({
    age: String(p.age), sex: p.sex, height: String(p.heightCm), weight: toInput(latestWeight(ctx.data)),
    goalWeight: toInput(p.goalWeightKg), shapeGoal: p.shapeGoal, vRatio: toInput(p.vRatioTarget),
  });
  const [msg, setMsg] = useState('');
  const set = (k: keyof typeof f) => (e: Event) => setF({ ...f, [k]: (e.target as HTMLInputElement).value });

  const save = async () => {
    const weight = parseDecimal(f.weight);
    if (onboarding && weight === null) { setMsg('Informe seu peso atual'); return false; }
    setMsg('');
    const profile: Profile = {
      ...p,
      age: parseDecimal(f.age) ?? p.age,
      sex: f.sex as Profile['sex'],
      heightCm: parseDecimal(f.height) ?? p.heightCm,
      goalWeightKg: parseDecimal(f.goalWeight),
      shapeGoal: f.shapeGoal as ShapeGoal,
      vRatioTarget: parseDecimal(f.vRatio) ?? p.vRatioTarget,
    };
    const saved = await guarded(ctx, async () => {
      await ctx.repo.saveProfile(profile);
      if (onboarding && weight !== null) await ctx.repo.upsertCheckin({ weekStart: weekStart(ctx.today()), weightKg: weight, avgIntakeKcal: null });
      if (onboarding) await ctx.repo.setMeta({ onboarded: true });
      if (!onboarding && profile.shapeGoal !== p.shapeGoal) await refreshSuggestion(ctx.repo);
    }, '✓ Perfil salvo');
    if (saved) await ctx.reload();
    return saved;
  };

  return (
    <section class="card">
      <h2>Seu perfil</h2>
      {onboarding && <p class="muted">Usado para calcular calorias, metas e sugestões. Dá para mudar depois em Ajustes.</p>}
      <label class="block">Idade<input inputMode="numeric" value={f.age} onInput={set('age')} /></label>
      <label class="block">Sexo
        <select value={f.sex} onChange={set('sex')}><option value="M">Masculino</option><option value="F">Feminino</option></select>
      </label>
      <label class="block">Altura (cm)<input inputMode="numeric" value={f.height} onInput={set('height')} /></label>
      {onboarding && <label class="block">Peso atual (kg)<input inputMode="decimal" value={f.weight} onInput={set('weight')} /></label>}
      <label class="block">Peso meta (kg)<input inputMode="decimal" placeholder="opcional" value={f.goalWeight} onInput={set('goalWeight')} /></label>
      <label class="block">Objetivo de shape
        <select value={f.shapeGoal} onChange={set('shapeGoal')}>
          {(Object.keys(GOALS) as ShapeGoal[]).map((g) => <option key={g} value={g}>{GOALS[g]}</option>)}
        </select>
      </label>
      <label class="block">Meta da proporção ombro/cintura<input inputMode="decimal" value={f.vRatio} onInput={set('vRatio')} /></label>
      {msg && <p class="hint">{msg}</p>}
      <SaveButton label="Salvar perfil" onSave={save} />
    </section>
  );
}

export function Settings({ ctx }: { ctx: Ctx }) {
  return (
    <div>
      <h1>Ajustes</h1>
      <ProfileForm ctx={ctx} />
      <MyWorkouts ctx={ctx} />
      <DaysInRow ctx={ctx} />
      <BackupCard ctx={ctx} />
    </div>
  );
}
