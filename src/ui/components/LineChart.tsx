import { formatNumber } from '../../domain/numbers';

interface Props { points: { x: string; y: number }[]; unit: string; target?: number | null; }

const W = 320;
const H = 140;
const PAD = { l: 34, r: 10, t: 10, b: 20 };
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

export function LineChart({ points, unit, target }: Props) {
  if (points.length < 2) return <p class="muted">Poucos dados para o gráfico ainda.</p>;
  const ys = points.map((p) => p.y).concat(target ?? []);
  let min = Math.min(...ys);
  let max = Math.max(...ys);
  if (max - min < 1) { min -= 0.5; max += 0.5; }
  const x = (i: number) => PAD.l + (i * (W - PAD.l - PAD.r)) / (points.length - 1);
  const y = (v: number) => PAD.t + ((max - v) * (H - PAD.t - PAD.b)) / (max - min);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join(' ');
  const dec = max - min < 10 ? 1 : 0;
  return (
    <svg class="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Gráfico em ${unit}`}>
      <text x={PAD.l - 4} y={PAD.t + 4} class="axis" text-anchor="end">{formatNumber(max, dec)}</text>
      <text x={PAD.l - 4} y={H - PAD.b} class="axis" text-anchor="end">{formatNumber(min, dec)}</text>
      {target != null && (
        <line data-testid="target" x1={PAD.l} x2={W - PAD.r} y1={y(target)} y2={y(target)} class="target" />
      )}
      <path d={path} class="line" />
      {points.map((p, i) => <circle key={p.x} cx={x(i)} cy={y(p.y)} r={3.5} class="dot" />)}
      <text x={PAD.l} y={H - 4} class="axis">{ddmm(points[0].x)}</text>
      <text x={W - PAD.r} y={H - 4} class="axis" text-anchor="end">{ddmm(points[points.length - 1].x)}</text>
    </svg>
  );
}
