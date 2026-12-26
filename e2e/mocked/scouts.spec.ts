import type { BrandScoutResponse, ScoutBrandsPage, ScoutWithCounts } from '../../src/lib/types';
import { expect, fail, mockApi, ok, signIn, test } from './helpers';

const counts = { signedUp: 4, onboarded: 3, firstCampaign: 2, firstJob: 1, deleted: 0 };
const scout = (over: Partial<ScoutWithCounts> = {}): ScoutWithCounts => ({
  _id: 's1', name: 'Ravi Kumar', phone: '+919876543210', email: null, city: 'Bengaluru', code: 'SC-7K4Q2M',
  status: 'active', createdAt: '2026-11-01T05:00:00Z', counts, ...over,
});
const brandsPage: ScoutBrandsPage = {
  brands: [{ _id: 'b1', name: 'Cafe Bloom', username: 'cafebloom', city: 'Bengaluru', onboardingComplete: true, deletedAccount: false,
    createdAt: '2026-11-02T05:00:00Z', attributedAt: '2026-11-02T05:00:00Z', source: 'onboarding', hasCampaign: true, hasJob: false }],
  total: 1, page: 1, limit: 50,
};

test('lists scouts with their funnel', async ({ page }) => {
  await mockApi(page, { 'GET /admin/scouts': () => ok({ scouts: [scout()], month: null }) });
  await signIn(page);
  await page.goto('/scouts');
  const row = page.getByRole('row', { name: /Ravi Kumar/ });
  await expect(row).toContainText('SC-7K4Q2M');
  await expect(row).toContainText('Bengaluru');
  await expect(row.getByRole('cell')).toHaveText(['Ravi Kumar+919876543210', 'SC-7K4Q2M', 'Bengaluru', 'active', '4', '3', '2', '1']);
  await expect(page.getByRole('link', { name: 'Scouts' })).toBeVisible();
});

test('sends the month and status filters', async ({ page }) => {
  const calls = await mockApi(page, { 'GET /admin/scouts': () => ok({ scouts: [scout()], month: null }) });
  await signIn(page);
  await page.goto('/scouts');
  await page.getByRole('button', { name: 'Disabled' }).click();
  await page.getByLabel('Month').fill('2026-11');
  await expect.poll(() => calls.map((c) => new URL(c.url()).search).at(-1)).toBe('?status=disabled&month=2026-11');
});

test('adds a scout and shows the new code', async ({ page }) => {
  let list = [] as ScoutWithCounts[];
  const calls = await mockApi(page, {
    'GET /admin/scouts': () => ok({ scouts: list, month: null }),
    'POST /admin/scouts': () => { list = [scout()]; return ok({ scout: scout({ counts: { ...counts, signedUp: 0, onboarded: 0, firstCampaign: 0, firstJob: 0 } }) }); },
  });
  await signIn(page);
  await page.goto('/scouts');
  await expect(page.getByText('No scouts yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Add scout' }).click();
  await page.getByLabel('Name', { exact: true }).fill(' Ravi Kumar ');
  await page.getByLabel('Phone', { exact: true }).fill('+91 98765 43210');
  await page.getByLabel('City (optional)').fill('Bengaluru');
  await page.getByRole('dialog').getByRole('button', { name: 'Add scout' }).click();
  await expect(page.getByRole('dialog', { name: 'Scout added' })).toContainText('SC-7K4Q2M');
  expect(calls.filter((c) => c.method() === 'POST').map((c) => c.postDataJSON())).toEqual([{ name: 'Ravi Kumar', phone: '+91 98765 43210', city: 'Bengaluru' }]);
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('row', { name: /Ravi Kumar/ })).toBeVisible();
});

test('shows a refused add inside the dialog', async ({ page }) => {
  await mockApi(page, {
    'GET /admin/scouts': () => ok({ scouts: [], month: null }),
    'POST /admin/scouts': () => fail(422, 'Enter a valid phone number'),
  });
  await signIn(page);
  await page.goto('/scouts');
  await page.getByRole('button', { name: 'Add scout' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Ravi');
  await page.getByLabel('Phone', { exact: true }).fill('12345678');
  await page.getByRole('dialog').getByRole('button', { name: 'Add scout' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('Enter a valid phone number');
});

test('an Intern can look scouts up but not add them or download', async ({ page }) => {
  await mockApi(page, { 'GET /admin/scouts': () => ok({ scouts: [scout()], month: null }) });
  await signIn(page, { role: 'intern' });
  await page.goto('/scouts');
  await expect(page.getByRole('row', { name: /Ravi Kumar/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add scout' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Download/ })).toHaveCount(0);
});

test('Operations does not see Scouts', async ({ page }) => {
  await mockApi(page, { 'GET /admin/offers': () => ok({ results: [], total: 0, page: 1, totalPages: 1 }), 'GET /admin/budget': () => ok({}) });
  await signIn(page, { role: 'ops' });
  await page.goto('/scouts');
  await expect(page.getByRole('link', { name: 'Scouts' })).toHaveCount(0);
});

test('scout page: funnel, brands, and disabling', async ({ page }) => {
  let s = scout();
  const calls = await mockApi(page, {
    'GET /admin/scouts/s1': () => ok({ scout: s, month: null }),
    'GET /admin/scouts/s1/brands': () => ok(brandsPage),
    'GET /admin/scouts/s1/account': () => ok({ account: null }),
    'GET /admin/scouts/s1/shifts': () => ok({ month: '2026-12', days: [], daysWorked: 0, totalMinutes: 0 }),
    'GET /admin/scouts/s1/lead-counts': () => ok({ counts: { new: 2, follow_up: 1 } }),
    'GET /admin/scouts/s1/performance': () => ok({ month: '2026-12', daysWorked: 0, totalMinutes: 0, visits: 0, calls: 0, converted: 0, outcomes: {}, openLeads: 0, overdueFollowUps: 0 }),
    'PATCH /admin/scouts/s1': (req) => { s = { ...s, ...(req.postDataJSON() as Partial<ScoutWithCounts>) }; return ok({ scout: s }); },
  });
  await signIn(page);
  await page.goto('/scouts/s1');
  await expect(page.getByRole('heading', { name: 'Ravi Kumar' })).toBeVisible();
  await expect(page.getByText('3 of 4 (75%)')).toBeVisible();
  const row = page.getByRole('row', { name: /Cafe Bloom/ });
  await expect(row).toContainText('Entered at sign-up');
  await expect(row).toContainText('Posted a campaign');
  await page.getByRole('button', { name: 'Disable' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Disable' }).click();
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Scout disabled');
  await expect(page.getByRole('button', { name: 'Enable' })).toBeVisible();
  expect(calls.filter((c) => c.method() === 'PATCH').map((c) => c.postDataJSON())).toEqual([{ status: 'disabled' }]);
});

test('brand page: Admin changes the scout with a reason', async ({ page }) => {
  let scoutInfo: BrandScoutResponse = { scout: null, attribution: null, history: [] };
  const calls = await mockApi(page, {
    'GET /admin/accounts/brands/b1': () => ok({
      brand: { _id: 'b1', name: 'Cafe Bloom', createdAt: '2026-11-02T05:00:00Z' },
      campaigns: [], reviews: { count: 0, average: 0, latest: [] }, reports: [], history: [], suspension: { admin: null, reportId: null },
    }),
    'GET /admin/brands/b1/scout': () => ok(scoutInfo),
    'GET /admin/scouts': () => ok({ scouts: [scout()], month: null }),
    'PATCH /admin/brands/b1/scout': () => {
      scoutInfo = { scout: scout(), attribution: { code: 'SC-7K4Q2M', source: 'ops', attributedAt: '2026-11-03T05:00:00Z' }, history: [] };
      return ok({ msg: 'Scout updated for this brand' });
    },
  });
  await signIn(page);
  await page.goto('/brands/b1');
  await expect(page.getByText('No scout. The brand signed up without a code.')).toBeVisible();
  await page.getByRole('button', { name: 'Set scout' }).click();
  await page.getByRole('radio', { name: /Ravi Kumar/ }).check();
  await page.getByLabel('Reason (optional)').fill('Brand forgot the code');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Scout updated for this brand');
  await expect(page.getByRole('link', { name: 'Ravi Kumar' })).toBeVisible();
  expect(calls.filter((c) => c.method() === 'PATCH').map((c) => c.postDataJSON())).toEqual([{ scoutId: 's1', reason: 'Brand forgot the code' }]);
});
