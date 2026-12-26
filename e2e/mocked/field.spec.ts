import type { FieldMe, LiveBoard, Shift, ShiftToday } from '../../src/lib/types';
import { expect, fail, mockApi, ok, signIn, test } from './helpers';

const shift = (over: Partial<Shift> = {}): Shift => ({
  _id: 'sh1', startedAt: '2026-12-18T03:30:00.000Z', endedAt: '2026-12-18T07:30:00.000Z', open: false,
  endedBy: 'scout', edited: false, note: null, minutes: 240, ...over,
});
const today = (shifts: Shift[]): ShiftToday => ({
  day: '2026-12-18', open: shifts.find((s) => s.open) ?? null, shifts, workedMinutes: shifts.reduce((n, s) => n + s.minutes, 0),
});
const me = (t: ShiftToday): FieldMe => ({ scout: { _id: 's1', name: 'Ravi Kumar', phone: '+919876543210', city: 'Bengaluru', code: 'SC-7K4Q2M' }, today: t, work: { visits: 0, calls: 0 } });

test('a scout signs in to the field view and starts, then ends, the day', async ({ page }) => {
  let t = today([]);
  const calls = await mockApi(page, {
    'POST /moderation/login': () => ({ json: { accessToken: 't', role: 'scout', name: 'Ravi Kumar' } }),
    'GET /scout/me': () => ok(me(t)),
    'POST /scout/shift/start': () => { t = today([shift({ endedAt: null, open: true, endedBy: null, minutes: 0, startedAt: new Date().toISOString() })]); return ok({ today: t }); },
    'POST /scout/shift/end': () => { t = today([shift()]); return ok({ today: t }); },
  });
  await page.goto('/login');
  await page.getByLabel('Email').fill('ravi@tazmify.com');
  await page.getByLabel('Password').fill('correct horse battery');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/field');
  await expect(page.getByText('Not started')).toBeVisible();

  await page.getByRole('button', { name: 'Start day' }).click();
  await expect(page.getByText('On shift')).toBeVisible();
  await expect(page.getByTestId('worked')).toHaveText('0m');

  await page.getByRole('button', { name: 'End day' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'End day' }).click();
  await expect(page.getByText('Day ended')).toBeVisible();
  await expect(page.getByTestId('worked')).toHaveText('4h 00m');
  await expect(page.getByRole('button', { name: 'Start again' })).toBeVisible();
  // No staff navigation in the field view.
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
  expect(calls.map((c) => `${c.method()} ${new URL(c.url()).pathname}`).filter((k) => k.includes('/shift/'))).toEqual(['POST /api/scout/shift/start', 'POST /api/scout/shift/end']);
});

test('shows the server\'s refusal on the field view', async ({ page }) => {
  await mockApi(page, {
    'GET /scout/me': () => ok(me(today([]))),
    'POST /scout/shift/start': () => fail(400, 'Your day has already started'),
  });
  await signIn(page, { role: 'scout' });
  await page.goto('/field');
  await page.getByRole('button', { name: 'Start day' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('Your day has already started');
});

test('a scout opening a staff page is sent to the field view, with no staff call', async ({ page }) => {
  await mockApi(page, { 'GET /scout/me': () => ok(me(today([]))) });
  await signIn(page, { role: 'scout' });
  await page.goto('/scouts');
  await expect(page).toHaveURL('/field');
});

test('staff opening the field view go to their own home', async ({ page }) => {
  await mockApi(page, { 'GET /admin/tickets': () => ok({ results: [], total: 0, page: 1, totalPages: 1 }) });
  await signIn(page, { role: 'intern' });
  await page.goto('/field');
  await expect(page).toHaveURL(/\/tickets/);
});

test('history lists the month\'s days', async ({ page }) => {
  await mockApi(page, {
    'GET /scout/shifts': () => ok({ month: '2026-12', daysWorked: 1, totalMinutes: 240, days: [
      { day: '2026-12-18', firstStart: shift().startedAt, lastEnd: shift().endedAt, minutes: 240, open: false, autoClosed: false, shifts: [shift()] },
    ] }),
  });
  await signIn(page, { role: 'scout' });
  await page.goto('/field/history');
  await expect(page.getByRole('heading', { name: '18 Dec' })).toBeVisible();
  await expect(page.getByText('9:00 AM – 1:00 PM')).toBeVisible();
});

test('profile changes the password and catches a mismatch first', async ({ page }) => {
  const calls = await mockApi(page, { 'GET /scout/me': () => ok(me(today([]))), 'POST /scout/password': () => ok({}) });
  await signIn(page, { role: 'scout' });
  await page.goto('/field/profile');
  await expect(page.getByText('SC-7K4Q2M')).toBeVisible();
  await page.getByLabel('Current password').fill('old-password-123');
  await page.getByLabel('New password', { exact: true }).fill('new-password-1234');
  await page.getByLabel('New password again').fill('different-password');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('The new passwords don\'t match');
  await page.getByLabel('New password again').fill('new-password-1234');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Password changed');
  expect(calls.filter((c) => c.method() === 'POST').map((c) => c.postDataJSON())).toEqual([{ currentPassword: 'old-password-123', password: 'new-password-1234' }]);
});

const board: LiveBoard = {
  day: '2026-12-18',
  counts: { onShift: 1, ended: 0, notStarted: 1, visits: 3, calls: 2 },
  rows: [
    { scout: { _id: 's1', name: 'Ravi Kumar', code: 'SC-7K4Q2M', city: 'Bengaluru', phone: '+91', status: 'active' }, canSignIn: true, state: 'on_shift',
      onShiftSince: '2026-12-18T03:30:00.000Z', firstStart: '2026-12-18T03:30:00.000Z', lastEnd: null, workedMinutes: 95, shifts: 1,
      work: { visits: 3, calls: 2, last: { at: '2026-12-18T05:05:00.000Z', kind: 'visit', outcome: 'interested', leadId: 'l1', leadName: 'Blue Tokai' }, routeUrl: 'https://www.google.com/maps/dir/12.9,77.6/12.95,77.64' } },
    { scout: { _id: 's2', name: 'Asha', code: 'SC-AAAA22', city: null, phone: '+91', status: 'active' }, canSignIn: false, state: 'not_started',
      onShiftSince: null, firstStart: null, lastEnd: null, workedMinutes: 0, shifts: 0, work: { visits: 0, calls: 0, last: null, routeUrl: null } },
  ],
};

test('Admin sees today\'s board and the month, and downloads the CSV', async ({ page }) => {
  const calls = await mockApi(page, {
    'GET /admin/scouts/live': () => ok(board),
    'GET /admin/scouts/activity': () => ok({ day: '2026-12-18', activities: [] }),
    'GET /admin/scouts': () => ok({ month: null, scouts: [] }),
    'GET /admin/scouts/attendance': (req) => new URL(req.url()).searchParams.get('format') === 'csv'
      ? { body: 'Scout\r\n', contentType: 'text/csv' }
      : ok({ month: '2026-12', scouts: [{ scout: board.rows[0].scout, daysWorked: 12, totalMinutes: 5400, avgMinutes: 450, autoClosedDays: 1, visits: 40, calls: 61, converted: 7, outcomes: {} }] }),
  });
  await signIn(page);
  await page.goto('/attendance');
  await expect(page.getByTestId('on-shift')).toHaveText('1');
  await expect(page.getByRole('row', { name: /Ravi Kumar/ }).first()).toContainText('since 9:00 AM');
  await expect(page.getByRole('row', { name: /Asha/ })).toContainText('No sign-in');
  await expect(page.getByRole('row', { name: /SC-7K4Q2M/ })).toContainText('90h 00m');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download CSV' }).click();
  expect((await download).suggestedFilename()).toMatch(/^scout-attendance-\d{4}-\d{2}\.csv$/);
  expect(calls.some((c) => new URL(c.url()).searchParams.get('format') === 'csv')).toBe(true);
});

test('an Intern does not get Attendance', async ({ page }) => {
  await mockApi(page, {});
  await signIn(page, { role: 'intern' });
  await page.goto('/attendance');
  await expect(page.getByText('This page isn\'t available for your level.')).toBeVisible();
});

test('scout page: Admin creates a sign-in and corrects a shift in Indian time', async ({ page }) => {
  let account: unknown = null;
  const calls = await mockApi(page, {
    'GET /admin/scouts/s1': () => ok({ month: null, scout: { _id: 's1', name: 'Ravi Kumar', phone: '+919876543210', email: null, city: 'Bengaluru',
      code: 'SC-7K4Q2M', status: 'active', createdAt: '2026-11-01T05:00:00Z', counts: { signedUp: 0, onboarded: 0, firstCampaign: 0, firstJob: 0, deleted: 0 } } }),
    'GET /admin/scouts/s1/brands': () => ok({ brands: [], total: 0, page: 1, limit: 50 }),
    'GET /admin/scouts/s1/account': () => ok({ account }),
    'GET /admin/scouts/s1/lead-counts': () => ok({ counts: {} }),
    'GET /admin/scouts/s1/performance': () => ok({ month: '2026-12', daysWorked: 0, totalMinutes: 0, visits: 0, calls: 0, converted: 0, outcomes: {}, openLeads: 0, overdueFollowUps: 0 }),
    'POST /admin/scouts/s1/account': () => { account = { _id: 'a1', email: 'ravi@tazmify.com', disabled: false, createdAt: '2026-12-18T05:00:00Z' }; return ok({ account }); },
    'GET /admin/scouts/s1/shifts': () => ok({ month: '2026-12', daysWorked: 1, totalMinutes: 240, days: [
      { day: '2026-12-18', firstStart: shift().startedAt, lastEnd: shift().endedAt, minutes: 240, open: false, autoClosed: false, shifts: [shift()] },
    ] }),
    'PATCH /admin/scouts/shifts/sh1': () => ok({ shift: shift({ edited: true }) }),
  });
  await signIn(page);
  await page.goto('/scouts/s1');

  await page.getByRole('button', { name: 'Create sign-in' }).click();
  await page.getByRole('dialog').getByLabel('Email').fill(' ravi@tazmify.com ');
  await page.getByRole('dialog').getByLabel('Password').fill('first-password-12');
  await page.getByRole('dialog').getByRole('button', { name: 'Create sign-in' }).click();
  await expect(page.getByText('Can sign in')).toBeVisible();

  await page.getByRole('row', { name: /18 Dec/ }).getByRole('button', { name: 'Correct' }).click();
  await page.getByLabel('Start').fill('08:45');
  await page.getByLabel('Note (optional)').fill('Forgot to tap');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('main').getByRole('status').filter({ hasText: 'Shift corrected' })).toBeVisible();

  const bodies = calls.filter((c) => c.method() !== 'GET').map((c) => c.postDataJSON());
  expect(bodies).toEqual([
    { email: 'ravi@tazmify.com', password: 'first-password-12' },
    { startedAt: '2026-12-18T03:15:00.000Z', note: 'Forgot to tap' },
  ]);
});

test('scout page: a scout with an email gets a sign-in with it, asks only for the password, and both can be copied', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  let account: unknown = null;
  const calls = await mockApi(page, {
    'GET /admin/scouts/s1': () => ok({ month: null, scout: { _id: 's1', name: 'Ravi Kumar', phone: '+919876543210', email: 'ravi@tazmify.com', city: 'Bengaluru',
      code: 'SC-7K4Q2M', status: 'active', createdAt: '2026-11-01T05:00:00Z', counts: { signedUp: 0, onboarded: 0, firstCampaign: 0, firstJob: 0, deleted: 0 } } }),
    'GET /admin/scouts/s1/brands': () => ok({ brands: [], total: 0, page: 1, limit: 50 }),
    'GET /admin/scouts/s1/account': () => ok({ account }),
    'GET /admin/scouts/s1/lead-counts': () => ok({ counts: {} }),
    'GET /admin/scouts/s1/performance': () => ok({ month: '2026-12', daysWorked: 0, totalMinutes: 0, visits: 0, calls: 0, converted: 0, outcomes: {}, openLeads: 0, overdueFollowUps: 0 }),
    'GET /admin/scouts/s1/shifts': () => ok({ month: '2026-12', daysWorked: 0, totalMinutes: 0, days: [] }),
    'POST /admin/scouts/s1/account': () => { account = { _id: 'a1', email: 'ravi@tazmify.com', disabled: false, createdAt: '2026-12-18T05:00:00Z' }; return ok({ account }); },
    'POST /admin/scouts/s1/account/reset-password': () => ok({ account }),
  });
  await signIn(page);
  await page.goto('/scouts/s1');

  await page.getByRole('button', { name: 'Create sign-in' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('ravi@tazmify.com')).toBeVisible();
  await expect(dialog.getByLabel('Email')).toHaveCount(0);
  await dialog.getByLabel('Password').fill('first-password-12');
  await dialog.getByRole('button', { name: 'Create sign-in' }).click();
  await expect(page.getByText('Can sign in')).toBeVisible();

  const share = page.getByRole('group', { name: 'Sign-in details to share' });
  const copied = () => page.evaluate(() => navigator.clipboard.readText());
  await share.getByRole('button', { name: 'Copy email and password' }).click();
  await expect(share.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await copied()).toBe('Email: ravi@tazmify.com\nPassword: first-password-12');
  await share.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('first-password-12')).toHaveCount(0);

  // A reset offers the new password the same way.
  await page.getByRole('button', { name: 'Reset password' }).click();
  await dialog.getByLabel('New password').fill('second-password-12');
  await dialog.getByRole('button', { name: 'Reset password' }).click();
  await share.getByRole('button', { name: 'Copy email and password' }).click();
  await expect(share.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await copied()).toBe('Email: ravi@tazmify.com\nPassword: second-password-12');

  expect(calls.filter((c) => c.method() !== 'GET').map((c) => c.postDataJSON())).toEqual([
    { email: 'ravi@tazmify.com', password: 'first-password-12' },
    { password: 'second-password-12' },
  ]);
});
