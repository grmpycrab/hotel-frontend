/**
 * 'YYYY-MM-DD' for a moment, in `timeZone` (IANA name, e.g. the hotel's)
 * or the browser's local zone. toISOString() would give the UTC date.
 */
export function isoDate(d: Date, timeZone?: string): string {
  if (timeZone) {
    try {
      // en-CA formats as YYYY-MM-DD
      return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    } catch {
      // unknown zone name: fall back to local time
    }
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Adds whole days to a 'YYYY-MM-DD' date (calendar arithmetic, no time zone). */
export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` ('YYYY-MM-DD'); negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** 'YYYY-MM-DD HH:MM:SS' for a moment in `timeZone`, the format the API uses for created_at / paid_at. */
export function localStamp(d: Date, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')}`;
}

/** "just now", "5 min ago", "3 h ago", "2 d ago" between two API stamps in the same time zone. */
export function relativeStamp(stamp: string, now: string): string {
  const ms = Date.parse(`${now.replace(' ', 'T')}Z`) - Date.parse(`${stamp.replace(' ', 'T')}Z`);
  const min = Math.floor(ms / 60_000);
  if (Number.isNaN(min)) return '';
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.floor(h / 24)} d ago`;
}

/**
 * Short calendar date for a 'YYYY-MM-DD' day: "Dec 16", or "Today, Dec 16"
 * when it is `today`. The year shows only when it differs from today's.
 */
export function shortDay(iso: string, today?: string): string {
  if (!iso) return '';
  const sameYear = !today || iso.slice(0, 4) === today.slice(0, 4);
  const text = new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: sameYear ? undefined : 'numeric',
    timeZone: 'UTC',
  });
  return iso === today ? `Today, ${text}` : text;
}
