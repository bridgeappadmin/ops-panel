import type { PillTone } from '@/components/ui';
import type { ActivityOutcome, Lead, LeadAction, LeadStatus } from './types';

const IST_OFFSET_MS = 330 * 60 * 1000;

export const STATUS_LABEL: Record<LeadStatus, string> = {
  new: 'New', in_progress: 'In progress', follow_up: 'Follow-up', converted: 'Converted', not_interested: 'Not interested', dropped: 'Dropped',
};
export const STATUS_TONE: Record<LeadStatus, PillTone> = {
  new: 'violet', in_progress: 'warning', follow_up: 'warning', converted: 'success', not_interested: 'neutral', dropped: 'neutral',
};
export const STATUSES = Object.keys(STATUS_LABEL) as LeadStatus[];

export const ACTION_LABEL: Record<LeadAction, string> = { visit: 'Visit', call: 'Call' };

/** In the order the field form offers them. */
export const OUTCOMES: { value: ActivityOutcome; label: string; hint: string }[] = [
  { value: 'interested', label: 'Interested', hint: 'Keen, still deciding' },
  { value: 'follow_up', label: 'Follow up', hint: 'Come back or call again on a date' },
  { value: 'converted', label: 'Signed up', hint: 'They joined Tazmify' },
  { value: 'not_interested', label: 'Not interested', hint: 'Said no' },
  { value: 'not_reachable', label: 'Not reachable', hint: 'No answer, closed, or owner away' },
  { value: 'wrong_details', label: 'Wrong details', hint: 'Wrong number or address' },
];
export const OUTCOME_LABEL = Object.fromEntries(OUTCOMES.map((o) => [o.value, o.label])) as Record<ActivityOutcome, string>;

/** A visit logged further than this from the lead's pin is flagged. */
export const FAR_M = 300;

/** '120 m', '2.3 km' */
export function formatDistance(m: number): string {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)} km`;
}

/** Google Maps for the lead: its pin, else its address. Null with neither. */
export function leadMapsUrl(l: Pick<Lead, 'lat' | 'lng' | 'name' | 'address' | 'area' | 'city'>): string | null {
  if (l.lat != null && l.lng != null) return `https://www.google.com/maps/search/?api=1&query=${l.lat},${l.lng}`;
  const where = [l.address, l.area, l.city].filter(Boolean).join(', ');
  return where ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${l.name}, ${where}`)}` : null;
}

export const pointMapsUrl = (lat: number, lng: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

/** The IST day ('2026-12-18') an instant falls on, for a date input. */
export function istDayOf(iso: string): string {
  return new Date(new Date(iso).getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** A date input's day as an instant: 10:00 AM IST that day. */
export function istMorning(day: string): string {
  return new Date(`${day}T10:00:00+05:30`).toISOString();
}

/** Today in IST, as 'YYYY-MM-DD'. */
export const istToday = (now: Date = new Date()) => istDayOf(now.toISOString());

/** `tel:` link: digits and a leading + only. */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;
