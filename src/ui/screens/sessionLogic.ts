export { restAfter } from '../../domain/workoutTime';

/** "PUSH" → "Push"; names the user typed in their own case stay as they are. */
export const prettyName = (name: string) =>
  name === name.toUpperCase() ? name.charAt(0) + name.slice(1).toLowerCase() : name;

/** Text for a weight in an input: 42.5 → "42,5". */
export const toInput = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n).replace('.', ','));

/** Elapsed time: 65 → "01:05", 3725 → "1:02:05". */
export function clock(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
}
