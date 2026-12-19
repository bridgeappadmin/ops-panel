import { formatMinutes, minutesSince } from '@/lib/attendance';
import { formatIstTime } from '@/lib/format';
import type { Shift } from '@/lib/types';

/** One shift as '9:00 AM – 1:00 PM   4h 00m', with a note when it closed at midnight or Ops corrected it. */
export function ShiftLine({ s, now }: { s: Shift; now?: number }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2.5 text-body-md">
      <span>
        {formatIstTime(s.startedAt)} – {s.endedAt ? formatIstTime(s.endedAt) : 'now'}
        {s.endedBy === 'auto' ? <span className="ml-2 text-caption text-warning-ink">closed at midnight</span> : null}
        {s.edited ? <span className="ml-2 text-caption text-ink-muted">corrected by Ops</span> : null}
      </span>
      <span className="tabular-nums text-ink-muted">{formatMinutes(s.open && now ? minutesSince(s.startedAt, now) : s.minutes)}</span>
    </li>
  );
}
