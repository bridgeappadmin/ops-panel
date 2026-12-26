import type { CreatorDetail, CreatorRow, LedgerRow } from '../../src/lib/types';
import { expect, fail, mockApi, ok, signIn, test } from './helpers';

const row = (over: Partial<CreatorRow> = {}): CreatorRow => ({ _id: 'c1', name: 'Asha Rao', username: 'asha', email: 'asha@x.com', createdAt: '2026-10-01T00:00:00Z', status: 'active', connectsBalance: 40, totalFollowers: 1200, ...over });
const list = (results: unknown[]) => ok({ results, total: results.length, page: 1, totalPages: 1 });
const noSuspension = { admin: null, reportId: null };
const detail = (over: Partial<CreatorDetail> = {}, creator: Partial<CreatorDetail['creator']> = {}): CreatorDetail => ({
  creator: { _id: 'c1', name: 'Asha Rao', username: 'asha', email: 'asha@x.com', createdAt: '2026-10-01T00:00:00Z', connectsBalance: 40, ...creator },
  socials: [{ platform: 'instagram', username: 'asha_rao', followers: 12000, engagementRate: 3.5, tokenExpired: false }],
  counts: { applications: 3, jobs: 1 }, reports: [],
  history: [{ _id: 'h1', action: 'connects.adjust', details: '+10: welcome', createdAt: '2026-10-02T00:00:00Z', admin: { _id: 'a1', name: 'Meera' } }],
  suspension: noSuspension, ...over,
});
const ledger: LedgerRow = { _id: 'l1', type: 'admin_adjust', amount: 10, balanceAfter: 40, reason: 'welcome', createdAt: '2026-10-02T00:00:00Z' };
const ledgerPage = () => ok({ results: [ledger], total: 1, page: 1, totalPages: 1 });
const delivery = () => ok({ plans: 2, steps: 6, delivered: 5, onTime: 4, late: 1, overdueNow: 0, moved: 1, onTimePct: 80, avgDaysLate: 2 });
const creatorRoutes = (d: CreatorDetail = detail()) => ({
  'GET /admin/accounts/creators/c1': () => ok(d),
  'GET /admin/accounts/creators/c1/ledger': ledgerPage,
  'GET /admin/creators/c1/delivery': delivery,
});
const brand = (over: Record<string, unknown> = {}, suspension: unknown = noSuspension) => ok({
  brand: { _id: 'b1', name: 'Cafe Blue', createdAt: '2026-10-01T00:00:00Z', ...over },
  campaigns: [], reviews: { count: 0, average: 0, latest: [] }, reports: [], history: [], suspension,
});

test('search sends q and shows rows', async ({ page }) => {
  const calls = await mockApi(page, { 'GET /admin/accounts/creators': () => list([row()]) });
  await signIn(page);
  await page.goto('/creators');
  await expect(page.getByRole('row', { name: /Asha Rao/ })).toContainText('asha@x.com');
  await page.getByRole('button', { name: 'Active' }).click();
  await page.getByLabel('Search').fill('asha');
  await expect.poll(() => calls.at(-1)?.url()).toContain('q=asha&status=active&page=1');
  await expect(page.getByRole('link', { name: 'Asha Rao' })).toHaveAttribute('href', '/creators/c1');
});

test('creator page shows socials, balance, ledger and history', async ({ page }) => {
  await mockApi(page, creatorRoutes());
  await signIn(page);
  await page.goto('/creators/c1');
  await expect(page.getByRole('heading', { name: 'Asha Rao' })).toBeVisible();
  await expect(page.getByText('instagram')).toBeVisible();
  await expect(page.getByText('@asha_rao')).toBeVisible();
  await expect(page.getByTestId('balance')).toHaveText('40');
  await expect(page.getByRole('row', { name: /welcome/ })).toContainText('40');
  await expect(page.getByText('connects.adjust')).toBeVisible();
  await expect(page.getByText('Meera')).toBeVisible();
});

test('a social profile link opens only for http(s), and history by a removed admin says "Former admin"', async ({ page }) => {
  await mockApi(page, creatorRoutes(detail({
    socials: [
      { platform: 'instagram', username: 'asha_rao', profileLink: 'instagram.com/asha_rao', followers: 1, engagementRate: 1, tokenExpired: false },
      { platform: 'youtube', username: 'asha_yt', profileLink: 'https://youtube.com/@asha_yt', followers: 1, engagementRate: 1, tokenExpired: false },
    ],
    history: [{ _id: 'h1', action: 'connects.adjust', createdAt: '2026-10-02T00:00:00Z', admin: null }],
  })));
  await signIn(page);
  await page.goto('/creators/c1');
  await expect(page.getByText('@asha_rao')).toBeVisible();
  await expect(page.getByRole('link', { name: '@asha_rao' })).toHaveCount(0); // would be a relative panel link
  await expect(page.getByRole('link', { name: '@asha_yt' })).toHaveAttribute('href', 'https://youtube.com/@asha_yt');
  await expect(page.getByText(/^Former admin ·/)).toBeVisible();
});

test('admin adjusts Connects: the reason field is labeled "Shown to the creator", it posts { amount: -5, reason, note }, and the new balance shows', async ({ page }) => {
  let balance = 40;
  const calls = await mockApi(page, {
    'GET /admin/accounts/creators/c1': () => ok(detail({}, { connectsBalance: balance })),
    'GET /admin/accounts/creators/c1/ledger': ledgerPage,
  'GET /admin/creators/c1/delivery': delivery,
    'POST /admin/accounts/creators/c1/connects': () => { balance = 35; return ok({ balance }); },
  });
  await signIn(page);
  await page.goto('/creators/c1');
  await page.getByRole('button', { name: 'Adjust Connects' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Amount').fill('-5');
  await dialog.getByLabel('Shown to the creator').fill('Refund correction');
  await dialog.getByLabel('Internal note').fill('ticket 42');
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByTestId('balance')).toHaveText('35');
  expect(calls.find((r) => r.method() === 'POST')?.postDataJSON()).toEqual({ amount: -5, reason: 'Refund correction', note: 'ticket 42' });
});

test('suspend needs a reason, and an account held by a report shows "Suspended by a user report — lift it from Moderation"', async ({ page }) => {
  const calls = await mockApi(page, {
    'GET /admin/accounts/brands/b1': () => brand(),
    'GET /admin/brands/b1/scout': () => ok({ scout: null, attribution: null, history: [] }),
    'GET /admin/accounts/brands/b2': () => brand({ _id: 'b2', name: 'Cafe Red', moderationSuspended: true }, { admin: null, reportId: 'r1' }),
    'GET /admin/brands/b2/scout': () => ok({ scout: null, attribution: null, history: [] }),
  });
  await signIn(page);
  await page.goto('/brands/b1');
  await page.getByRole('button', { name: 'Suspend' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Suspend' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible();
  expect(calls.filter((r) => r.method() === 'POST')).toHaveLength(0);
  await page.goto('/brands/b2');
  await expect(page.getByText('Suspended by a user report — lift it from Moderation')).toBeVisible();
});

// The server's envelope moves `msg` out of `data` (into `message`), so these replies carry only what `data` does.
test('unsuspend says whether a report suspension is still in force', async ({ page }) => {
  const byAdmin = { admin: { by: { _id: 'a1', name: 'Meera' }, reason: 'spam', at: '2026-10-03T00:00:00Z' }, reportId: null };
  await mockApi(page, {
    'GET /admin/accounts/brands/b1': () => brand({ moderationSuspended: true }, byAdmin),
    'POST /admin/accounts/brands/b1/unsuspend': () => ok({ stillSuspendedByReport: true }),
    'GET /admin/brands/b1/scout': () => ok({ scout: null, attribution: null, history: [] }),
    'GET /admin/accounts/brands/b2': () => brand({ _id: 'b2', moderationSuspended: true }, byAdmin),
    'POST /admin/accounts/brands/b2/unsuspend': () => ok({ stillSuspendedByReport: false }),
    'GET /admin/brands/b2/scout': () => ok({ scout: null, attribution: null, history: [] }),
  });
  await signIn(page);
  for (const [id, text] of [['b1', 'Panel suspension lifted; a report suspension is still in force'], ['b2', 'Account unsuspended']]) {
    await page.goto(`/brands/${id}`);
    await page.getByRole('button', { name: 'Unsuspend' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Unsuspend' }).click();
    await expect(page.getByRole('main').getByRole('status')).toHaveText(text);
  }
});

test('intern sees no Suspend or Adjust buttons', async ({ page }) => {
  await mockApi(page, creatorRoutes());
  await signIn(page, { role: 'intern' });
  await page.goto('/creators/c1');
  await expect(page.getByRole('heading', { name: 'Asha Rao' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Suspend|Unsuspend|Adjust/ })).toHaveCount(0);
});

test('a deleted account shows "Deleted account" and no action buttons, even for Admin', async ({ page }) => {
  await mockApi(page, creatorRoutes(detail({}, { deletedAccount: true })));
  await signIn(page);
  await page.goto('/creators/c1');
  await expect(page.getByText('Deleted account')).toBeVisible();
  await expect(page.getByRole('button', { name: /Suspend|Unsuspend|Adjust/ })).toHaveCount(0);
});

test("a 400 from adjust shows the server's message in the dialog", async ({ page }) => {
  await mockApi(page, { ...creatorRoutes(), 'POST /admin/accounts/creators/c1/connects': () => fail(400, 'This account was deleted') });
  await signIn(page);
  await page.goto('/creators/c1');
  await page.getByRole('button', { name: 'Adjust Connects' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Amount').fill('5');
  await dialog.getByLabel('Shown to the creator').fill('Bonus');
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('This account was deleted');
});

test("the creator page shows their on-time record from work trackers", async ({ page }) => {
  await mockApi(page, creatorRoutes());
  await signIn(page);
  await page.goto('/creators/c1');
  await expect(page.getByText('80% on time')).toBeVisible();
  await expect(page.getByText('Internal only', { exact: false })).toBeVisible();
  await expect(page.getByText('1 (avg 2 days)')).toBeVisible();
});
