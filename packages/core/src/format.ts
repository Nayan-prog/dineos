export { rupees as money } from '@dineos/shared';

const now = () => Date.now();
const mins_ = (d: string | Date) => Math.max(0, Math.round((now() - new Date(d).getTime()) / 60000));

/** Whole minutes since a time (0 when there is none) */
export const mins = (d: string | Date | null | undefined) => (d ? mins_(d) : 0);

/** "just now", "5 min", "1 h 20 min" */
export const timeAgo = (d: string | Date | null | undefined) => {
  if (!d) return '';
  const m = mins_(d);
  return m < 1 ? 'just now' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};

/** Short form for lists: "Now", "2m", "1h", "3d" */
export const since = (ms: number) => {
  const m = Math.max(0, Math.round((now() - ms) / 60000));
  return m < 1 ? 'Now' : m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
};

/** A length of time in minutes as "45 min" or "1 h 5 min" */
export const duration = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`);

/** "T1 to T7" for a run of table codes, otherwise a comma list */
export function tableRange(codes: string[]) {
  if (!codes.length) return 'No tables';
  const m = codes.map((c) => c.match(/^([A-Za-z]*)(\d+)$/));
  if (codes.length > 1 && m.every(Boolean) && m.every((x) => x![1] === m[0]![1])) {
    const n = m.map((x) => Number(x![2])).sort((a, b) => a - b);
    if (n.every((v, i) => i === 0 || v === n[i - 1] + 1)) return `${m[0]![1]}${n[0]} to ${m[0]![1]}${n[n.length - 1]}`;
  }
  return codes.join(', ');
}
