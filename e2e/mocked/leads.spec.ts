import type { Lead, LeadActivity, LeadDetail, MyLeads } from '../../src/lib/types';
import { expect, fail, mockApi, ok, signIn, test } from './helpers';

const RAVI = { _id: 's1', name: 'Ravi Kumar', code: 'SC-7K4Q2M' };
const lead = (over: Partial<Lead> = {}): Lead => ({
  _id: 'l1', name: 'Third Wave Coffee', kind: 'brand', action: 'visit', priority: 'normal', contactName: 'Priya', phone: '+91 98765 43210',
  email: null, address: '12th Main', area: 'Indiranagar', city: 'Bengaluru', lat: 12.9784, lng: 77.6408, notes: 'Ask for the manager',
  dueDate: null, assignedTo: RAVI, assignedAt: '2026-12-18T05:00:00.000Z', status: 'new', followUpAt: null, convertedAt: null, convertedBy: null, brandId: null, activityCount: 0,
  lastActivityAt: null, lastOutcome: null, source: 'manual', addedBy: null, importId: null, createdAt: '2026-12-18T04:00:00.000Z', ...over,
});
const activity = (over: Partial<LeadActivity> = {}): LeadActivity => ({
  _id: 'a1', leadId: 'l1', scout: RAVI, kind: 'visit', outcome: 'interested', note: 'Owner keen', followUpAt: null,
  lat: 12.99, lng: 77.64, accuracyM: 15, distanceM: 1300, photoUrl: null, createdAt: '2026-12-18T06:00:00.000Z', ...over,
});
const scoutList = { month: null, scouts: [{ ...RAVI, phone: '+919876543210', email: null, city: 'Bengaluru', status: 'active', createdAt: '2026-12-01T00:00:00Z',
  counts: { signedUp: 0, onboarded: 0, firstCampaign: 0, firstJob: 0, deleted: 0 } }] };
const myLeads = (leads: Lead[], bucket: MyLeads['bucket'] = 'todo'): MyLeads => ({ bucket, leads, counts: { todo: leads.length, follow_up: 0, done: 0 } });

test('an admin adds a lead and assigns it on the way', async ({ page }) => {
  const calls = await mockApi(page, {
    'GET /admin/scouts': () => ok(scoutList),
    'POST /admin/scout-leads': () => ok({ lead: lead(), msg: 'Lead added' }),
    'GET /admin/scout-leads/l1': () => ok({ lead: lead(), activities: [] }),
  });
  await signIn(page);
  await page.goto('/leads/new');
  await page.getByLabel('Name').fill('Third Wave Coffee');
  await page.getByLabel('What to do').selectOption('call');
  await page.getByLabel('Phone (optional)').fill('+91 98765 43210');
  await page.getByLabel('Do by (optional)').fill('2026-12-24');
  await page.getByRole('button', { name: 'Enter coordinates instead' }).click();
  await page.getByLabel('Pin (lat, lng)').fill('12.9784, 77.6408');
  await page.getByLabel('Assign to scout').selectOption('s1');
  await page.getByRole('button', { name: 'Add lead' }).click();
  await expect(page).toHaveURL('/leads/l1');

  const body = calls.find((c) => c.method() === 'POST')?.postDataJSON();
  expect(body).toMatchObject({ name: 'Third Wave Coffee', action: 'call', phone: '+91 98765 43210', lat: 12.9784, lng: 77.6408, assignedTo: 's1', dueDate: '2026-12-24T04:30:00.000Z' });
});

test('a bad pin is caught before sending', async ({ page }) => {
  await mockApi(page, { 'GET /admin/scouts': () => ok(scoutList) });
  await signIn(page);
  await page.goto('/leads/new');
  await page.getByLabel('Name').fill('Blue Tokai');
  await page.getByRole('button', { name: 'Enter coordinates instead' }).click();
  await page.getByLabel('Pin (lat, lng)').fill('somewhere');
  await page.getByRole('button', { name: 'Add lead' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Enter the pin as "lat, lng"');
});

test('the list filters by the linked scout and bulk-assigns the picked leads', async ({ page }) => {
  const calls = await mockApi(page, {
    'GET /admin/scouts': () => ok(scoutList),
    'GET /admin/scout-leads': () => ok({ leads: [lead(), lead({ _id: 'l2', name: 'Blue Tokai', assignedTo: null, priority: 'high' })], total: 2, page: 1, limit: 50, counts: { new: 2 } }),
    'POST /admin/scout-leads/assign': () => ok({ changed: 2, msg: '2 leads assigned to Ravi Kumar' }),
  });
  await signIn(page);
  await page.goto('/leads?scout=s1');
  await expect(page.getByRole('link', { name: /Blue Tokai/ })).toBeVisible();
  expect(new URL(calls.find((c) => c.url().includes('scout-leads'))!.url()).searchParams.get('scout')).toBe('s1');
  await expect(page.getByRole('button', { name: 'All (2)' })).toBeVisible();

  await page.getByLabel('Select all on this page').check();
  await expect(page.getByText('2 selected')).toBeVisible();
  await page.getByLabel('Assign to').selectOption('s1');
  await page.getByRole('button', { name: 'Assign', exact: true }).click();
  await expect(page.getByRole('main').getByRole('status')).toHaveText('2 leads assigned to Ravi Kumar');
  expect(calls.find((c) => c.method() === 'POST')?.postDataJSON()).toEqual({ leadIds: ['l1', 'l2'], scoutId: 's1' });
});

test('a lead page shows the history, flags a far visit, and sets a follow-up', async ({ page }) => {
  let detail: LeadDetail = { lead: lead({ status: 'in_progress', activityCount: 1 }), activities: [activity()] };
  const calls = await mockApi(page, {
    'GET /admin/scouts': () => ok(scoutList),
    'GET /admin/scout-leads/l1': () => ok(detail),
    'PATCH /admin/scout-leads/l1': () => { detail = { ...detail, lead: { ...detail.lead, status: 'follow_up', followUpAt: '2026-12-30T04:30:00.000Z' } }; return ok({ lead: detail.lead, msg: 'Lead updated' }); },
  });
  await signIn(page);
  await page.goto('/leads/l1');
  await expect(page.getByRole('heading', { name: 'Third Wave Coffee' })).toBeVisible();
  await expect(page.getByText('Logged 1.3 km from the pin, check this visit')).toBeVisible();
  // Worked on, so it can't be deleted (only dropped).
  await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);

  await page.getByLabel('Status').selectOption('follow_up');
  const save = page.getByRole('button', { name: 'Save' });
  await expect(save).toBeDisabled();
  await page.getByLabel('Follow up on').fill('2026-12-30');
  await save.click();
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Lead updated');
  expect(calls.find((c) => c.method() === 'PATCH')?.postDataJSON()).toEqual({ status: 'follow_up', followUpAt: '2026-12-30T04:30:00.000Z' });
});

test('a scout sees their lists and logs a call with a follow-up', async ({ page }) => {
  const calls = await mockApi(page, {
    'GET /scout/leads': () => ok(myLeads([lead({ action: 'call', priority: 'high' })])),
    'GET /scout/leads/l1': () => ok({ lead: lead({ action: 'call' }), activities: [] }),
    'POST /scout/leads/l1/activity': () => ok({
      lead: lead({ action: 'call', status: 'follow_up', followUpAt: '2026-12-30T04:30:00.000Z', activityCount: 1 }),
      activity: activity({ kind: 'call', outcome: 'follow_up', followUpAt: '2026-12-30T04:30:00.000Z', lat: null, lng: null, distanceM: null, accuracyM: null, note: 'Call after Christmas' }),
      msg: 'Call logged',
    }),
  });
  await signIn(page, { role: 'scout', name: 'Ravi Kumar' });
  await page.goto('/field/leads');
  await expect(page.getByRole('button', { name: 'To do (1)' })).toBeVisible();
  await expect(page.getByText('High priority')).toBeVisible();
  await page.getByRole('link', { name: /Third Wave Coffee/ }).click();
  await expect(page).toHaveURL('/field/leads/l1');
  await expect(page.getByRole('link', { name: 'Call' })).toHaveAttribute('href', 'tel:+919876543210');
  await expect(page.getByRole('link', { name: 'Directions' })).toHaveAttribute('href', /query=12\.9784,77\.6408/);

  await page.getByRole('button', { name: 'Log call' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('Pick how it went');
  await page.getByLabel(/Follow up/).check();
  await page.getByLabel('Follow up on').fill('2026-12-30');
  await page.getByLabel('Note (optional)').fill('Call after Christmas');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Call logged');
  await expect(page.getByText('Call after Christmas')).toBeVisible();
  expect(calls.find((c) => c.method() === 'POST')?.postDataJSON()).toEqual({ kind: 'call', outcome: 'follow_up', note: 'Call after Christmas', followUpAt: '2026-12-30T04:30:00.000Z' });
});

test('a visit sends the phone\'s location', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 12.9785, longitude: 77.6409, accuracy: 20 });
  const calls = await mockApi(page, {
    'GET /scout/leads/l1': () => ok({ lead: lead(), activities: [] }),
    'POST /scout/leads/l1/activity': () => ok({ lead: lead({ status: 'in_progress', activityCount: 1 }), activity: activity({ distanceM: 14, note: null }), msg: 'Visit logged' }),
  });
  await signIn(page, { role: 'scout', name: 'Ravi Kumar' });
  await page.goto('/field/leads/l1');
  await page.getByRole('button', { name: 'Log visit' }).click();
  await expect(page.getByText('Location found (±20 m)')).toBeVisible();
  await page.getByLabel(/Interested/).check();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Visit logged');
  await expect(page.getByText('14 m from the pin')).toBeVisible();
  expect(calls.find((c) => c.method() === 'POST')?.postDataJSON()).toEqual({ kind: 'visit', outcome: 'interested', lat: 12.9785, lng: 77.6409, accuracyM: 20 });
});

test('a visit without location access says how to fix it, and the server\'s refusal shows', async ({ page, context }) => {
  await context.clearPermissions();
  await mockApi(page, {
    'GET /scout/leads/l1': () => ok({ lead: lead(), activities: [] }),
    'POST /scout/leads/l1/activity': () => fail(400, 'Start your day before logging a visit or call'),
  });
  await signIn(page, { role: 'scout', name: 'Ravi Kumar' });
  await page.goto('/field/leads/l1');
  await page.getByRole('button', { name: 'Log visit' }).click();
  await expect(page.getByText(/Location is blocked/)).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();

  await page.getByRole('button', { name: 'Log call' }).click();
  await page.getByLabel(/Not reachable/).check();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('Start your day before logging a visit or call');
});

test('the lead page is admin only, and a scout can\'t open it', async ({ page }) => {
  await mockApi(page, { 'GET /scout/me': () => ok({
    scout: { _id: 's1', name: 'Ravi Kumar', phone: '+919876543210', city: null, code: 'SC-7K4Q2M' },
    today: { day: '2026-12-18', open: null, shifts: [], workedMinutes: 0 }, work: { visits: 0, calls: 0 },
  }) });
  await signIn(page, { role: 'scout' });
  await page.goto('/leads');
  await expect(page).toHaveURL('/field');
});

test('a scout adds a lead with the phone\'s location, then edits it', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 12.9785, longitude: 77.6409, accuracy: 20 });
  let mine = lead({ name: 'Corner Cafe', source: 'scout', notes: null });
  const calls = await mockApi(page, {
    'GET /scout/leads': () => ok(myLeads([])),
    'POST /scout/leads': () => ok({ lead: mine, duplicate: null }),
    'GET /scout/leads/l1': () => ok({ lead: mine, activities: [], canEdit: true }),
    'PATCH /scout/leads/l1': () => { mine = { ...mine, notes: 'Ask for Priya' }; return ok({ lead: mine, canEdit: true }); },
  });
  await signIn(page, { role: 'scout', name: 'Ravi Kumar' });
  await page.goto('/field/leads');
  await page.getByRole('link', { name: 'Add lead' }).click();
  await expect(page).toHaveURL('/field/leads/new');
  // The admin's fields aren't offered.
  await expect(page.getByLabel('Name')).toBeVisible();
  for (const label of ['Priority', 'Do by (optional)', 'Assign to scout']) await expect(page.getByLabel(label)).toHaveCount(0);

  await page.getByLabel('Name').fill('Corner Cafe');
  await page.getByRole('button', { name: 'Use my current location' }).click();
  await expect(page.getByText('12.9785, 77.6409')).toBeVisible();
  await page.getByRole('button', { name: 'Add lead' }).click();
  await expect(page).toHaveURL('/field/leads/l1');
  const body = calls.find((c) => c.method() === 'POST')?.postDataJSON();
  expect(body).toMatchObject({ name: 'Corner Cafe', kind: 'brand', action: 'visit', lat: 12.9785, lng: 77.6409 });
  for (const k of ['priority', 'dueDate', 'assignedTo']) expect(body).not.toHaveProperty(k);

  await page.getByRole('button', { name: 'Edit details' }).click();
  await page.getByLabel('Notes (optional)').fill('Ask for Priya');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Lead updated');
  await expect(page.getByText('Ask for Priya')).toBeVisible();
});

test('adding a place already on the scout\'s list links to it, and one in the system is refused', async ({ page }) => {
  let taken = false;
  await mockApi(page, {
    'POST /scout/leads': () => taken ? fail(400, 'This place is already in our system. Talk to your Tazmify contact about it.') : ok({ lead: null, duplicate: { _id: 'l9', name: 'Corner Cafe' } }),
  });
  await signIn(page, { role: 'scout', name: 'Ravi Kumar' });
  await page.goto('/field/leads/new');
  await page.getByLabel('Name').fill('corner cafe');
  await page.getByRole('button', { name: 'Add lead' }).click();
  await expect(page.getByRole('link', { name: 'Corner Cafe' })).toHaveAttribute('href', '/field/leads/l9');
  taken = true;
  await page.getByRole('button', { name: 'Add lead' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('already in our system');
  await expect(page.getByRole('link', { name: 'Corner Cafe' })).toHaveCount(0);
});

test('a scout can\'t edit a lead an admin gave them', async ({ page }) => {
  await mockApi(page, { 'GET /scout/leads/l1': () => ok({ lead: lead(), activities: [], canEdit: false }) });
  await signIn(page, { role: 'scout', name: 'Ravi Kumar' });
  await page.goto('/field/leads/l1');
  await expect(page.getByRole('button', { name: 'Log visit' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit details' })).toHaveCount(0);
});

test('an admin sees who added a lead and filters to the scouts\' own', async ({ page }) => {
  const calls = await mockApi(page, {
    'GET /admin/scouts': () => ok(scoutList),
    'GET /admin/scout-leads': () => ok({ leads: [lead({ source: 'scout', addedBy: RAVI })], total: 1, page: 1, limit: 50, counts: { new: 1 } }),
  });
  await signIn(page);
  await page.goto('/leads');
  await expect(page.getByText('Added by Ravi Kumar')).toBeVisible();
  await page.getByLabel('Added by').selectOption('scout');
  await expect.poll(() => calls.some((c) => new URL(c.url()).searchParams.get('source') === 'scout')).toBe(true);
});
