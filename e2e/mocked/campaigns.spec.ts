import type { CampaignDetail, CampaignRow, JobDetail, JobRow, TrackerView } from '../../src/lib/types';
import { expect, fail, mockApi, ok, signIn, test } from './helpers';

const list = (results: unknown[]) => ok({ results, total: results.length, page: 1, totalPages: 1 });
const row = (over: Partial<CampaignRow> = {}): CampaignRow => ({ _id: 'k1', title: 'Summer Reels', status: 'active', brand: { _id: 'b1', name: 'Cafe Blue' }, applications: 4, createdAt: '2026-10-01T00:00:00Z', adminClosed: null, ...over });
const job = (over: Partial<JobRow> = {}): JobRow => ({ _id: 'j1', status: 'in_progress', campaign: { _id: 'k1', title: 'Summer Reels' }, creator: { _id: 'c1', name: 'Asha Rao' }, brand: { _id: 'b1', name: 'Cafe Blue' }, createdAt: '2026-10-02T00:00:00Z', ...over });
const detail = (status: CampaignDetail['campaign']['status'] = 'active', adminClosed: CampaignDetail['campaign']['adminClosed'] = null): CampaignDetail => ({
  campaign: { _id: 'k1', title: 'Summer Reels', status, createdAt: '2026-10-01T00:00:00Z', adminClosed },
  brand: { _id: 'b1', name: 'Cafe Blue' }, applicationCounts: { pending: 2, accepted: 1, rejected: 0, hired: 1 },
  jobs: [job()], reports: [], history: [],
});

test('list filters by status', async ({ page }) => {
  const calls = await mockApi(page, { 'GET /admin/campaigns': () => list([row()]) });
  await signIn(page);
  await page.goto('/campaigns');
  await expect(page.getByRole('row', { name: /Summer Reels/ })).toContainText('Cafe Blue');
  await expect(page.getByRole('link', { name: 'Summer Reels' })).toHaveAttribute('href', '/campaigns/k1');
  await page.getByRole('button', { name: 'Closed' }).click();
  await expect.poll(() => calls.at(-1)?.url()).toContain('status=closed&page=1');
});

test('admin closes with a reason; the page then shows "Closed by Tazmify: <reason>" and a Reopen button', async ({ page }) => {
  let closed: { reason: string; at: string } | null = null;
  const calls = await mockApi(page, {
    'GET /admin/campaigns/k1': () => ok(closed ? detail('closed', closed) : detail()),
    'POST /admin/campaigns/k1/close': (req) => { closed = { reason: req.postDataJSON().reason, at: '2026-10-05T00:00:00Z' }; return ok({ msg: 'Campaign closed' }); },
  });
  await signIn(page);
  await page.goto('/campaigns/k1');
  await page.getByRole('button', { name: 'Close campaign' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Close campaign' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  expect(calls.filter((r) => r.method() === 'POST')).toHaveLength(0);
  await dialog.getByLabel('Shown to the brand').fill('Policy breach');
  await dialog.getByRole('button', { name: 'Close campaign' }).click();
  await expect(page.getByText('Closed by Tazmify: Policy breach')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reopen' })).toBeVisible();
  expect(calls.find((r) => r.method() === 'POST')?.postDataJSON()).toEqual({ reason: 'Policy breach' });
});

test('admin reopens a closed campaign', async ({ page }) => {
  let reopened = false;
  const calls = await mockApi(page, {
    'GET /admin/campaigns/k1': () => ok(reopened ? detail() : detail('closed', { reason: 'Spam', at: '2026-10-05T00:00:00Z' })),
    'POST /admin/campaigns/k1/reopen': () => { reopened = true; return ok({ msg: 'ok' }); },
  });
  await signIn(page);
  await page.goto('/campaigns/k1');
  await page.getByRole('button', { name: 'Reopen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Reopen' }).click();
  await expect(page.getByRole('button', { name: 'Close campaign' })).toBeVisible();
  expect(calls.find((r) => r.method() === 'POST')?.url()).toContain('/admin/campaigns/k1/reopen');
});

test('a server refusal on close shows in the dialog', async ({ page }) => {
  await mockApi(page, { 'GET /admin/campaigns/k1': () => ok(detail()), 'POST /admin/campaigns/k1/close': () => fail(400, 'Only active campaigns can be closed') });
  await signIn(page);
  await page.goto('/campaigns/k1');
  await page.getByRole('button', { name: 'Close campaign' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Shown to the brand').fill('Because');
  await dialog.getByRole('button', { name: 'Close campaign' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Only active campaigns can be closed');
});

test('intern sees no Close', async ({ page }) => {
  await mockApi(page, { 'GET /admin/campaigns/k1': () => ok(detail()) });
  await signIn(page, { role: 'intern' });
  await page.goto('/campaigns/k1');
  await expect(page.getByRole('heading', { name: 'Summer Reels' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Close|Reopen/ })).toHaveCount(0);
});

test('jobs list links each row to the campaign, creator and brand pages', async ({ page }) => {
  const calls = await mockApi(page, { 'GET /admin/jobs': () => list([job()]) });
  await signIn(page);
  await page.goto('/jobs');
  const r = page.getByRole('row', { name: /Asha Rao/ });
  await expect(r.getByRole('link', { name: 'Summer Reels' })).toHaveAttribute('href', '/campaigns/k1');
  await expect(r.getByRole('link', { name: 'Asha Rao' })).toHaveAttribute('href', '/creators/c1');
  await expect(r.getByRole('link', { name: 'Cafe Blue' })).toHaveAttribute('href', '/brands/b1');
  await expect(page.getByLabel('Search')).toHaveCount(0);
  await page.getByRole('button', { name: 'Completed' }).click();
  await expect.poll(() => calls.at(-1)?.url()).toContain('status=completed&page=1');
  expect(calls.every((c) => !new URL(c.url()).searchParams.has('q'))).toBe(true);
});

test('a job with a deleted creator shows "Deleted account"', async ({ page }) => {
  await mockApi(page, { 'GET /admin/jobs': () => list([job({ creator: null, campaign: null })]) });
  await signIn(page);
  await page.goto('/jobs');
  const r = page.getByRole('row', { name: /Cafe Blue/ });
  await expect(r.getByText('Deleted account')).toBeVisible();
  await expect(r.getByText('Deleted campaign')).toBeVisible();
  await expect(r.getByRole('link', { name: 'Deleted account' })).toHaveCount(0);
});

const summary = { status: 'active' as const, progressPct: 50, health: 'overdue' as const, total: 2, awaitingReview: 0, pendingExtensions: 0, overdue: 1, nextTitle: 'Shoot', nextDueDay: '2026-10-10' };

test('jobs list shows each work tracker, links rows to the job, and filters to delayed jobs', async ({ page }) => {
  const calls = await mockApi(page, { 'GET /admin/jobs': () => list([job({ tracker: summary }), job({ _id: 'j2', creator: { _id: 'c2', name: 'Ravi K' }, tracker: null })]) });
  await signIn(page);
  await page.goto('/jobs');
  const r = page.getByRole('row', { name: /Asha Rao/ });
  await expect(r.getByText('Delayed')).toBeVisible();
  await expect(r.getByText('50%')).toBeVisible();
  await expect(r.getByText('1 step late')).toBeVisible();
  await expect(page.getByRole('row', { name: /Ravi K/ }).getByText('No plan')).toBeVisible();
  await expect(r.getByRole('link').first()).toHaveAttribute('href', '/jobs/j1');
  await page.getByRole('button', { name: 'Delayed' }).click();
  await expect.poll(() => calls.at(-1)?.url()).toContain('status=delayed&page=1');
});

const tracker = (over: Partial<TrackerView> = {}): TrackerView => ({
  _id: 't1', status: 'active', brandFeedback: null, submittedAt: '2026-10-02T00:00:00Z', approvedAt: '2026-10-03T00:00:00Z',
  progressPct: 50, health: 'overdue', campaignEndDay: '2026-10-31',
  milestones: [
    { _id: 'm1', order: 0, title: 'Script', description: null, deliverableRef: null, dueDay: '2026-10-05', originalDueDay: '2026-10-05', status: 'approved', health: 'done', daysLeft: -5, beyondCampaignEnd: false,
      submission: { note: 'Final script', links: ['https://drive.google.com/x'], submittedAt: '2026-10-04T06:00:00Z' }, brandComment: null, approvedAt: '2026-10-05T00:00:00Z', extensionRequest: null },
    { _id: 'm2', order: 1, title: 'Shoot', description: null, deliverableRef: null, dueDay: '2026-10-08', originalDueDay: '2026-10-06', status: 'in_progress', health: 'overdue', daysLeft: -2, beyondCampaignEnd: false,
      submission: null, brandComment: null, approvedAt: null,
      extensionRequest: { proposedDay: '2026-10-08', previousDueDay: '2026-10-06', reason: 'Rain', requestedAt: '2026-10-05T00:00:00Z', status: 'accepted', respondedAt: '2026-10-05T05:00:00Z', responseNote: null } },
  ],
  activity: [
    { at: '2026-10-05T05:00:00Z', actorRole: 'brand', action: 'extension_accepted', note: 'Shoot' },
    { at: '2026-10-04T06:00:00Z', actorRole: 'creator', action: 'milestone_submitted', note: 'Script' },
  ],
  ...over,
});
const jobDetail = (t: TrackerView | null = tracker()): JobDetail => ({
  job: { ...job(), completedAt: null, cancelledAt: null, cancelledBy: null, cancellationReason: null },
  tracker: t,
  creatorDelivery: { plans: 1, steps: 2, delivered: 1, onTime: 1, late: 0, overdueNow: 1, moved: 1, onTimePct: 50, avgDaysLate: null },
});

test('job page shows the work tracker read-only: steps, delivery, moved dates, history and the creator record', async ({ page }) => {
  await mockApi(page, { 'GET /admin/jobs/j1': () => ok(jobDetail()) });
  await signIn(page);
  await page.goto('/jobs/j1');
  await expect(page.getByRole('heading', { name: 'Summer Reels' })).toBeVisible();
  await expect(page.getByTestId('progress')).toHaveText('50%');
  await expect(page.getByText('Due 8 Oct')).toBeVisible();
  await expect(page.getByText('(agreed 6 Oct)')).toBeVisible();
  await expect(page.getByText('2 days late')).toBeVisible();
  await expect(page.getByRole('link', { name: 'https://drive.google.com/x' })).toHaveAttribute('target', '_blank');
  await expect(page.getByText('Brand accepted a new date')).toBeVisible();
  await expect(page.getByText('Creator delivered a step')).toBeVisible();
  await expect(page.getByText('50% on time')).toBeVisible();
  await expect(page.getByRole('button', { name: /Approve|Accept|Decline/ })).toHaveCount(0);
});

test('job page without a work plan says so', async ({ page }) => {
  await mockApi(page, { 'GET /admin/jobs/j1': () => ok(jobDetail(null)) });
  await signIn(page);
  await page.goto('/jobs/j1');
  await expect(page.getByText("The creator hasn't made a work plan for this job.")).toBeVisible();
});

test('an unknown job shows the server message', async ({ page }) => {
  await mockApi(page, { 'GET /admin/jobs/j1': () => fail(404, 'Job not found') });
  await signIn(page);
  await page.goto('/jobs/j1');
  await expect(page.getByRole('alert').filter({ hasText: 'Job not found' })).toBeVisible();
});
