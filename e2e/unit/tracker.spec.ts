import { expect, test } from '@playwright/test';
import { activityLabel, daysLeftText, healthPill, onTimeTone, planPill, trackerNote } from '../../src/lib/tracker';

const t = { status: 'active' as const, progressPct: 40, health: 'on_track' as const, total: 3, awaitingReview: 0, pendingExtensions: 0, overdue: 0, nextTitle: 'Shoot', nextDueDay: '2026-10-10' };

test('pills for plan state and health', () => {
  expect(planPill('pending_approval')).toEqual({ label: 'Awaiting brand', tone: 'warning' });
  expect(healthPill('overdue')).toEqual({ label: 'Delayed', tone: 'danger' });
  expect(healthPill(null)).toBeNull();
});

test('the list note leads with what is holding things up', () => {
  expect(trackerNote({ ...t, overdue: 2, awaitingReview: 1 })).toBe('2 steps late');
  expect(trackerNote({ ...t, pendingExtensions: 1, awaitingReview: 1 })).toBe('1 date request open');
  expect(trackerNote({ ...t, awaitingReview: 1 })).toBe('1 step in review');
  expect(trackerNote(t)).toBe('Next: Shoot');
  expect(trackerNote({ ...t, status: 'draft' })).toBe('3 steps');
});

test('days left reads late, today, or ahead', () => {
  expect(daysLeftText(-1)).toBe('1 day late');
  expect(daysLeftText(-3)).toBe('3 days late');
  expect(daysLeftText(0)).toBe('Due today');
  expect(daysLeftText(2)).toBe('In 2 days');
});

test('history lines name who did it', () => {
  expect(activityLabel({ actorRole: 'creator', action: 'extension_requested' })).toBe('Creator asked for a new date');
  expect(activityLabel({ actorRole: 'system', action: 'closed' })).toBe('Tracker closed');
  expect(activityLabel({ actorRole: 'brand', action: 'something_new' })).toBe('Brand something new');
});

test('on-time tone thresholds', () => {
  expect(onTimeTone({ onTimePct: null })).toBe('neutral');
  expect(onTimeTone({ onTimePct: 85 })).toBe('success');
  expect(onTimeTone({ onTimePct: 60 })).toBe('warning');
  expect(onTimeTone({ onTimePct: 59 })).toBe('danger');
});
