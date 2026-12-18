import { useState } from 'preact/hooks';
import { bodyReadings, vRatio } from '../../domain/body';
import { formatNumber, parseDecimal } from '../../domain/numbers';
import type { Measurement } from '../../domain/types';
import { LineChart } from '../components/LineChart';
import { SaveButton } from '../components/SaveButton';
import { guarded, type Ctx } from '../ctx';
import { SuggestionCard } from '../components/SuggestionCard';
import { refreshSuggestion } from '../suggest';
import { suggestionSource } from '../../domain/suggestions';

/** Said after "Suas medidas não pedem ajuste." when a suggestion is pending; an old reading's proposal names no source. */
const SOURCE_TEXT: Record<ReturnType<typeof suggestionSource>, string> = {
  goal: ' A sugestão abaixo vem do seu objetivo.',
  analysis: ' A sugestão abaixo vem da Análise do treino.',
  other: '',
};

type Field = Exclude<keyof Measurement, 'date'>;
const FIELDS: { key: Field; label: string; help: string }[] = [
  { key: 'ombro', label: 'Ombro', help: 'contorno, na parte mais larga' },
  { key: 'peito', label: 'Peito', help: 'na linha dos mamilos' },
  { key: 'cintura', label: 'Cintura', help: 'na altura do umbigo' },
  { key: 'braco', label: 'Braço', help: 'contraído, parte mais grossa' },
  { key: 'coxa', label: 'Coxa', help: 'parte mais grossa' },
  { key: 'panturrilha', label: 'Panturrilha', help: 'parte mais grossa' },
];

export function Body({ ctx, onSaved }: { ctx: Ctx; onSaved?: () => void }) {
  const { data } = ctx;
  const last = data.measurements[data.measurements.length - 1];
  const [vals, setVals] = useState<Record<Field, string>>(
    Object.fromEntries(FIELDS.map((f) => [f.key, ''])) as Record<Field, string>,
  );
  const [err, setErr] = useState('');
  const [chart, setChart] = useState<Field | 'ratio'>('ratio');
  const target = data.profile.vRatioTarget;
  const pending = data.suggestions.find((x) => x.status === 'pending');
  const readings = bodyReadings(data.measurements, data.checkins, data.profile.cutActive, target);

  const save = async () => {
    const parsed = Object.fromEntries(FIELDS.map((f) => [f.key, parseDecimal(vals[f.key])])) as Record<Field, number | null>;
    if (FIELDS.some((f) => parsed[f.key] === null || parsed[f.key]! <= 0)) { setErr('Preencha as 6 medidas em cm.'); return false; }
    setErr('');
    const saved = await guarded(ctx, async () => {
      await ctx.repo.addMeasurement({ date: ctx.today(), ...(parsed as Record<Field, number>) });
      await refreshSuggestion(ctx.repo);
    }, '✓ Medidas salvas');
    if (!saved) return false;
    setVals(Object.fromEntries(FIELDS.map((f) => [f.key, ''])) as Record<Field, string>);
    await ctx.reload();
    onSaved?.();
    return true;
  };

  const points = data.measurements.map((m) => ({ x: m.date, y: chart === 'ratio' ? vRatio(m) : m[chart] }));

  return (
    <div>
      <h1>Corpo</h1>
      {last && (
        <section class="card">
          <p class="eyebrow">Proporção ombro/cintura</p>
          <div class="big">{`${formatNumber(vRatio(last), 2)} (meta ${formatNumber(target, 2)})`}</div>
        </section>
      )}
      {last && (
        <section class="card">
          <p class="eyebrow">O que suas medidas dizem</p>
          {data.measurements.length < 2 ? (
            <p>Primeira medida salva. A comparação começa na próxima, daqui a ~1 mês.</p>
          ) : readings.length === 0 ? (
            <p>{pending ? `Suas medidas não pedem ajuste.${SOURCE_TEXT[suggestionSource(pending.reason)]}` : 'Sem mudanças que peçam ajuste.'}</p>
          ) : (
            readings.filter((r) => !pending?.reason.includes(r.text)).map((r) => <p key={r.kind + (r.group ?? '')} class="hint">{r.text}</p>)
          )}
          {data.measurements.length >= 2 && data.measurements.length < 3 && !data.profile.cutActive && <p class="muted">As leituras de tendência aparecem a partir da 3ª medição.</p>}
          {data.measurements.length >= 2 && <p class="muted">O app compara suas medidas e o seu objetivo com o treino. Quando falta série, propõe um ajuste aqui e no Treino. Nada muda sem você tocar em Aplicar.</p>}
          {pending && <SuggestionCard ctx={ctx} s={pending} />}
        </section>
      )}
      <section class="card">
        <h2>Medidas do mês</h2>
        <p class="muted">Fita métrica, de manhã, sem contrair (exceto braço).{last ? ` Última: ${last.date.split('-').reverse().join('/')}.` : ''}</p>
        <div class="grid2">
          {FIELDS.map((f) => (
            <label key={f.key} class="block">
              {f.label} (cm)
              <input inputMode="decimal" placeholder={last ? formatNumber(last[f.key], 1) : f.help} value={vals[f.key]}
                onInput={(e) => setVals({ ...vals, [f.key]: (e.target as HTMLInputElement).value })} />
            </label>
          ))}
        </div>
        {err && <p class="hint down">{err}</p>}
        <SaveButton label="Salvar medidas" onSave={save} />
      </section>
      {data.measurements.length > 0 && (
        <section class="card">
          <div class="picker">
            {(['ratio', ...FIELDS.map((f) => f.key)] as const).map((k) => (
              <button key={k} type="button" class={k === chart ? 'chip active' : 'chip'} onClick={() => setChart(k)}>
                {k === 'ratio' ? 'Proporção V' : FIELDS.find((f) => f.key === k)!.label}
              </button>
            ))}
          </div>
          <LineChart points={points} unit={chart === 'ratio' ? 'proporção' : 'cm'} target={chart === 'ratio' ? target : null} />
        </section>
      )}
    </div>
  );
}
