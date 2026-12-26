import type { ActivityFeed, Lead, LeadDetail, LiveBoard, ScoutPerformance } from '../../src/lib/types';
import { expect, mockApi, ok, signIn, test } from './helpers';

const RAVI = { _id: 's1', name: 'Ravi Kumar', code: 'SC-7K4Q2M' };
const scoutList = { month: null, scouts: [{ ...RAVI, phone: '+919876543210', email: null, city: 'Bengaluru', status: 'active', createdAt: '2026-12-01T00:00:00Z',
  counts: { signedUp: 0, onboarded: 0, firstCampaign: 0, firstJob: 0, deleted: 0 } }] };
const board: LiveBoard = {
  day: '2026-12-18',
  counts: { onShift: 1, ended: 0, notStarted: 0, visits: 3, calls: 2 },
  rows: [{
    scout: { ...RAVI, city: 'Bengaluru', phone: '+91', status: 'active' }, canSignIn: true, state: 'on_shift', onShiftSince: '2026-12-18T03:30:00.000Z',
    firstStart: '2026-12-18T03:30:00.000Z', lastEnd: null, workedMinutes: 95, shifts: 1,
    work: { visits: 3, calls: 2, last: { at: '2026-12-18T05:05:00.000Z', kind: 'visit', outcome: 'interested', leadId: 'l1', leadName: 'Blue Tokai' },
      routeUrl: 'https://www.google.com/maps/dir/12.9,77.6/12.95,77.64' },
  }],
};
const feed = (day: string): ActivityFeed => ({
  day,
  activities: [
    { _id: 'a2', at: '2026-12-18T05:05:00.000Z', kind: 'visit', outcome: 'interested', note: 'Owner keen', scout: RAVI, lead: { _id: 'l1', name: 'Blue Tokai' },
      lat: 12.95, lng: 77.64, distanceM: 1300, photoUrl: null },
    { _id: 'a1', at: '2026-12-18T04:00:00.000Z', kind: 'call', outcome: 'not_reachable', note: null, scout: RAVI, lead: { _id: 'l2', name: 'Third Wave' },
      lat: null, lng: null, distanceM: null, photoUrl: null },
  ],
});

test('the live board shows today\'s visits, calls, last update and route, and the feed filters by day and scout', async ({ page }) => {
  const calls = await mockApi(page, {
    'GET /admin/scouts/live': () => ok(board),
    'GET /admin/scouts': () => ok(scoutList),
    'GET /admin/scouts/activity': (req) => ok(feed(new URL(req.url()).searchParams.get('day') as string)),
    'GET /admin/scouts/attendance': () => ok({ month: '2026-12', scouts: [{ scout: board.rows[0].scout, daysWorked: 12, totalMinutes: 5400, avgMinutes: 450,
      autoClosedDays: 0, visits: 40, calls: 61, converted: 7, outcomes: {} }] }),
  });
  await signIn(page);
  await page.goto('/attendance');
  await expect(page.getByTestId('visits-today')).toHaveText('3');
  const row = page.getByRole('row', { name: /Ravi Kumar/ }).first();
  await expect(row).toContainText('Visit: Interested · Blue Tokai');
  await expect(row.getByRole('link', { name: 'Today\'s route' })).toHaveAttribute('href', 'https://www.google.com/maps/dir/12.9,77.6/12.95,77.64');

  await expect(page.getByText('1.3 km from pin')).toHaveClass(/text-danger-ink/);
  await expect(page.getByRole('link', { name: 'Third Wave' })).toHaveAttribute('href', '/leads/l2');
  await page.getByLabel('Day').fill('2026-12-17');
  await page.getByLabel('Scout', { exact: true }).selectOption('s1');
  await expect.poll(() => calls.map((c) => new URL(c.url())).filter((u) => u.pathname.endsWith('/activity')).map((u) => u.search).pop()).toBe('?day=2026-12-17&scout=s1');

  // The month has the results too.
  const month = page.getByRole('row', { name: /SC-7K4Q2M/ });
  await expect(month.getByRole('cell')).toHaveText(['Ravi KumarSC-7K4Q2M', '12', '90h 00m', '7h 30m', '', '40', '61', '7']);
});

const lead = (over: Partial<Lead> = {}): Lead => ({
  _id: 'l1', name: 'Blue Tokai', kind: 'brand', action: 'visit', priority: 'normal', contactName: null, phone: null, email: null, address: null,
  area: null, city: null, lat: null, lng: null, notes: null, dueDate: null, assignedTo: RAVI, assignedAt: null, status: 'in_progress', followUpAt: null,
  convertedAt: null, convertedBy: null, brandId: null, activityCount: 1, lastActivityAt: null, lastOutcome: null, source: 'manual', addedBy: null, importId: null,
  createdAt: '2026-12-18T04:00:00.000Z', ...over,
});

test('an admin links a lead to its brand account by hand, which shows it converted', async ({ page }) => {
  let detail: LeadDetail = { lead: lead(), activities: [], brand: null };
  const calls = await mockApi(page, {
    'GET /admin/scouts': () => ok(scoutList),
    'GET /admin/scout-leads/l1': () => ok(detail),
    'GET /admin/brands': () => ok({ brands: [{ _id: 'b1', name: 'Blue Tokai Coffee', username: 'bluetokai', city: 'Bengaluru', phoneNumber: null, location: null }] }),
    'POST /admin/scout-leads/l1/brand': () => {
      detail = { ...detail, lead: lead({ status: 'converted', convertedAt: '2026-12-19T05:00:00.000Z', convertedBy: 'admin', brandId: 'b1' }),
        brand: { _id: 'b1', name: 'Blue Tokai Coffee', username: 'bluetokai' } };
      return ok({ msg: 'Brand linked and lead marked converted' });
    },
  });
  await signIn(page);
  await page.goto('/leads/l1');
  await page.getByLabel('Find the brand').fill('blue');
  await page.getByRole('button', { name: /Blue Tokai Coffee/ }).click();
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Brand linked and lead marked converted');
  expect(calls.find((c) => c.method() === 'POST')?.postDataJSON()).toEqual({ brandId: 'b1' });
  await expect(page.getByRole('link', { name: 'Blue Tokai Coffee' })).toHaveAttribute('href', '/brands/b1');
  await expect(page.getByTestId('converted')).toHaveText('Converted 19 Dec, 10:30 AM, marked by an admin');
});

test('an automatic conversion says so on the lead', async ({ page }) => {
  await mockApi(page, {
    'GET /admin/scouts': () => ok(scoutList),
    'GET /admin/scout-leads/l1': () => ok({ lead: lead({ status: 'converted', convertedAt: '2026-12-19T05:00:00.000Z', convertedBy: 'auto', brandId: 'b1' }),
      activities: [], brand: { _id: 'b1', name: 'Blue Tokai Coffee', username: null } }),
  });
  await signIn(page);
  await page.goto('/leads/l1');
  await expect(page.getByTestId('converted')).toContainText('automatically: the brand signed up with the scout\'s code');
  await expect(page.getByRole('button', { name: 'Unlink' })).toBeVisible();
});

test('the scout page shows the month\'s field work and changes month', async ({ page }) => {
  const perf = (month: string): ScoutPerformance => ({
    month, daysWorked: 12, totalMinutes: 5400, visits: month === '2026-11' ? 9 : 40, calls: 61, converted: 7,
    outcomes: { interested: 20, converted: 7 }, openLeads: 14, overdueFollowUps: 2,
  });
  const calls = await mockApi(page, {
    'GET /admin/scouts/s1': () => ok({ month: null, scout: { ...RAVI, phone: '+919876543210', email: null, city: 'Bengaluru', status: 'active',
      createdAt: '2026-12-01T00:00:00Z', counts: { signedUp: 0, onboarded: 0, firstCampaign: 0, firstJob: 0, deleted: 0 } } }),
    'GET /admin/scouts/s1/brands': () => ok({ brands: [], total: 0, page: 1, limit: 50 }),
    'GET /admin/scouts/s1/account': () => ok({ account: null }),
    'GET /admin/scouts/s1/shifts': () => ok({ month: '2026-12', days: [], daysWorked: 0, totalMinutes: 0 }),
    'GET /admin/scouts/s1/lead-counts': () => ok({ counts: { new: 3, follow_up: 4, converted: 9 } }),
    'GET /admin/scouts/s1/performance': (req) => ok(perf(new URL(req.url()).searchParams.get('month') as string)),
  });
  await signIn(page);
  await page.goto('/scouts/s1');
  await expect(page.getByTestId('perf-visits')).toHaveText('40');
  await expect(page.getByTestId('perf-converted')).toHaveText('7');
  await expect(page.getByTestId('perf-overdue')).toHaveText('2');
  await expect(page.getByText('Interested 20 · Signed up 7')).toBeVisible();
  await page.getByLabel('Field work month').fill('2026-11');
  await expect(page.getByTestId('perf-visits')).toHaveText('9');
  expect(calls.some((c) => c.url().includes('/performance?month=2026-11'))).toBe(true);
});
