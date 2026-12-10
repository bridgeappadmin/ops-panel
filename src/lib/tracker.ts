import type { PillTone } from '@/components/ui';
import type { DeliveryStats, MilestoneStatus, TrackerActivity, TrackerHealth, TrackerStatus, TrackerSummary } from './types';

// Words and tones for the work tracker, as ops sees it. Pure, so e2e/unit tests it alone.

const PLAN: Record<TrackerStatus, [string, PillTone]> = {
  draft: ['Draft', 'neutral'],
  pending_approval: ['Awaiting brand', 'warning'],
  changes_requested: ['Changes requested', 'warning'],
  active: ['Active', 'success'],
  completed: ['All approved', 'success'],
  archived: ['Closed', 'neutral'],
};
const HEALTH: Record<TrackerHealth, [string, PillTone]> = {
  on_track: ['On track', 'success'],
  due_soon: ['Due soon', 'warning'],
  overdue: ['Delayed', 'danger'],
  completed: ['Done', 'success'],
};
const STEP: Record<MilestoneStatus, [string, PillTone]> = {
  upcoming: ['Not started', 'neutral'],
  in_progress: ['In progress', 'violet'],
  submitted: ['Delivered, in review', 'violet'],
  changes_requested: ['Sent back', 'warning'],
  approved: ['Approved', 'success'],
};

const pill = ([label, tone]: [string, PillTone]) => ({ label, tone });

export const planPill = (status: TrackerStatus) => pill(PLAN[status]);
/** Health exists once the brand has approved the plan. */
export const healthPill = (health: TrackerHealth | null) => (health ? pill(HEALTH[health]) : null);
export const stepPill = (status: MilestoneStatus) => pill(STEP[status]);

/** The job list's tracker cell, second line: what's holding things up, or what's next. */
export function trackerNote(t: TrackerSummary): string {
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (t.status !== 'active') return plural(t.total, 'step');
  if (t.overdue) return `${plural(t.overdue, 'step')} late`;
  if (t.pendingExtensions) return `${plural(t.pendingExtensions, 'date request')} open`;
  if (t.awaitingReview) return `${plural(t.awaitingReview, 'step')} in review`;
  return t.nextTitle ? `Next: ${t.nextTitle}` : plural(t.total, 'step');
}

/** "3 days late", "Due today", "In 4 days". */
export function daysLeftText(daysLeft: number): string {
  if (daysLeft < 0) return `${-daysLeft} day${daysLeft === -1 ? '' : 's'} late`;
  if (daysLeft === 0) return 'Due today';
  return `In ${daysLeft} day${daysLeft === 1 ? '' : 's'}`;
}

const ACTIONS: Record<string, string> = {
  created: 'started the plan',
  edited: 'edited the plan',
  submitted: 'sent the plan for approval',
  approved: 'approved the plan',
  changes_requested: 'asked for changes to the plan',
  milestone_started: 'started a step',
  milestone_submitted: 'delivered a step',
  milestone_approved: 'approved a step',
  milestone_changes_requested: 'sent a step back',
  extension_requested: 'asked for a new date',
  extension_accepted: 'accepted a new date',
  extension_declined: 'declined a new date',
  completed: 'every step approved',
  closed: 'tracker closed',
};

/** "Creator delivered a step". System entries read on their own. */
export function activityLabel(a: Pick<TrackerActivity, 'actorRole' | 'action'>): string {
  const what = ACTIONS[a.action] ?? a.action.replace(/_/g, ' ');
  if (a.actorRole === 'system') return what.charAt(0).toUpperCase() + what.slice(1);
  return `${a.actorRole === 'brand' ? 'Brand' : 'Creator'} ${what}`;
}

/** Green from 85%, amber from 60%, red below; neutral with nothing to judge. */
export function onTimeTone(s: Pick<DeliveryStats, 'onTimePct'>): PillTone {
  if (s.onTimePct === null) return 'neutral';
  if (s.onTimePct >= 85) return 'success';
  if (s.onTimePct >= 60) return 'warning';
  return 'danger';
}
