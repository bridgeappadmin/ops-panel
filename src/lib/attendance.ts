import type { LiveState } from './types';

const IST_OFFSET_MS = 330 * 60 * 1000;

/** '4h 05m', '45m', '0m' */
export function formatMinutes(total: number): string {
  const m = Math.max(0, Math.round(total));
  const h = Math.floor(m / 60);
  return h ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`;
}

/** The IST wall-clock 'HH:MM' of an instant, for a time input. */
export function istHhMm(iso: string): string {
  return new Date(new Date(iso).getTime() + IST_OFFSET_MS).toISOString().slice(11, 16);
}

/** An IST day ('2026-12-18') and wall-clock time ('09:30') as an ISO instant. */
export function istInstant(day: string, hhmm: string): string {
  return new Date(`${day}T${hhmm}:00+05:30`).toISOString();
}

/** Minutes from `since` to `now`, for a running shift's timer. */
export const minutesSince = (since: string, now: number): number => Math.max(0, Math.floor((now - Date.parse(since)) / 60000));

export const STATE_LABEL: Record<LiveState, string> = { on_shift: 'On shift', ended: 'Day ended', not_started: 'Not started' };
