import { readFile } from 'node:fs/promises';
import type { ImportPreview, LeadImport } from '../../src/lib/types';
import { readXlsx } from '../../src/lib/xlsx';
import { expect, fail, mockApi, ok, signIn, test } from './helpers';

const scoutList = { month: null, scouts: [{ _id: 's1', name: 'Ravi Kumar', code: 'SC-7K4Q2M', phone: '+919876543210', email: null, city: 'Bengaluru', status: 'active',
  createdAt: '2026-12-01T00:00:00Z', counts: { signedUp: 0, onboarded: 0, firstCampaign: 0, firstJob: 0, deleted: 0 } }] };
const CSV = 'Name,What to do,Phone,Area,Scout code\nBlue Tokai,Visit,98765 00001,Indiranagar,SC-7K4Q2M\nThird Wave,Call,,,\nblue tokai,Visit,,Indiranagar,\nBad,Drive by,,,\n';
const preview: ImportPreview = {
  counts: { total: 4, ready: 2, errors: 1, duplicates: 1 },
  rows: [
    { row: 2, errors: [], duplicate: null, lead: { name: 'Blue Tokai', kind: 'brand', action: 'visit', priority: 'normal', phone: '98765 00001', area: 'Indiranagar', city: null, hasPin: false, dueDate: null, scout: { _id: 's1', name: 'Ravi Kumar', code: 'SC-7K4Q2M' } } },
    { row: 3, errors: [], duplicate: null, lead: { name: 'Third Wave', kind: 'brand', action: 'call', priority: 'normal', phone: null, area: null, city: null, hasPin: false, dueDate: null, scout: null } },
    { row: 4, errors: [], duplicate: { of: 'file', row: 2 }, lead: { name: 'blue tokai', kind: 'brand', action: 'visit', priority: 'normal', phone: null, area: 'Indiranagar', city: null, hasPin: false, dueDate: null, scout: null } },
    { row: 5, errors: ['What to do must be Visit or Call, not "Drive by"'], duplicate: null, lead: null },
  ],
};
const imp = (over: Partial<LeadImport> = {}): LeadImport => ({
  _id: 'i1', fileName: 'december.csv', createdAt: '2026-12-19T05:00:00.000Z', createdBy: 'Asha', rows: 4, created: 2, skippedErrors: 1,
  skippedDuplicates: 1, undoneAt: null, removed: null, kept: null, ...over,
});

test('an admin previews a CSV, imports the good rows with a fallback scout, then undoes it', async ({ page }) => {
  let history: LeadImport[] = [];
  const calls = await mockApi(page, {
    'GET /admin/scouts': () => ok(scoutList),
    'GET /admin/scout-leads/imports': () => ok({ imports: history }),
    'POST /admin/scout-leads/import/preview': () => ok(preview),
    'POST /admin/scout-leads/import': () => { history = [imp()]; return ok({ import: imp(), msg: '2 leads imported' }); },
    'POST /admin/scout-leads/imports/i1/undo': () => { history = [imp({ undoneAt: '2026-12-19T06:00:00.000Z', removed: 2, kept: 0 })]; return ok({ msg: '2 leads removed' }); },
  });
  await signIn(page);
  await page.goto('/leads/import');
  await expect(page.getByText('No imports yet.')).toBeVisible();
  await page.getByLabel('Lead file').setInputFiles({ name: 'december.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });

  await expect(page.getByTestId('ready')).toHaveText('2');
  await expect(page.getByTestId('problems')).toHaveText('1');
  await expect(page.getByText('Same as row 2')).toBeVisible();
  await page.getByRole('button', { name: 'Problems (1)' }).click();
  await expect(page.getByText('What to do must be Visit or Call, not "Drive by"')).toBeVisible();
  await expect(page.getByText('Third Wave')).toHaveCount(0);

  const sent = calls.find((c) => c.url().endsWith('/import/preview'))?.postDataJSON();
  expect(sent.rows).toEqual([
    { row: 2, name: 'Blue Tokai', action: 'Visit', phone: '98765 00001', area: 'Indiranagar', scout: 'SC-7K4Q2M' },
    { row: 3, name: 'Third Wave', action: 'Call' },
    { row: 4, name: 'blue tokai', action: 'Visit', area: 'Indiranagar' },
    { row: 5, name: 'Bad', action: 'Drive by' },
  ]);

  // Including duplicates raises the count; the fallback scout covers rows with no code.
  await page.getByLabel(/Leave out duplicates/).uncheck();
  await expect(page.getByRole('button', { name: 'Import 3 leads' })).toBeVisible();
  await page.getByLabel(/Leave out duplicates/).check();
  await expect(page.getByText('1 row has no scout code.')).toBeVisible();
  await page.getByLabel('Rows with no scout code go to').selectOption('s1');
  await page.getByRole('button', { name: 'Import 2 leads' }).click();

  await expect(page.getByRole('main').getByRole('status')).toContainText('2 leads imported (1 with problems and 1 duplicates left out)');
  await expect(page.getByRole('link', { name: 'See them' })).toHaveAttribute('href', '/leads?import=i1');
  const commit = calls.find((c) => c.url().endsWith('/scout-leads/import'))?.postDataJSON();
  expect(commit).toMatchObject({ fileName: 'december.csv', skipDuplicates: true, assignTo: 's1' });
  expect(commit.rows).toHaveLength(4);

  await page.getByRole('main').getByRole('status').getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Undo import' }).click();
  await expect(page.getByRole('main').getByRole('status')).toHaveText('2 leads removed');
  await expect(page.getByRole('cell', { name: 'Undone' })).toBeVisible();
});

test('a sheet without the required columns is refused before anything is sent', async ({ page }) => {
  await mockApi(page, { 'GET /admin/scouts': () => ok(scoutList), 'GET /admin/scout-leads/imports': () => ok({ imports: [] }) });
  await signIn(page);
  await page.goto('/leads/import');
  await page.getByLabel('Lead file').setInputFiles({ name: 'shops.csv', mimeType: 'text/csv', buffer: Buffer.from('Name,City\nBlue Tokai,Pune\n') });
  await expect(page.getByRole('main').getByRole('alert')).toContainText('The "What to do" column is missing');
  await page.getByLabel('Lead file').setInputFiles({ name: 'old.xls', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from('x') });
  await expect(page.getByRole('main').getByRole('alert')).toContainText('For an old .xls file');
});

test('the server\'s refusal of an import shows', async ({ page }) => {
  await mockApi(page, {
    'GET /admin/scouts': () => ok(scoutList),
    'GET /admin/scout-leads/imports': () => ok({ imports: [] }),
    'POST /admin/scout-leads/import/preview': () => ok(preview),
    'POST /admin/scout-leads/import': () => fail(400, 'Ravi Kumar is disabled. Enable them first, or pick another scout.'),
  });
  await signIn(page);
  await page.goto('/leads/import');
  await page.getByLabel('Lead file').setInputFiles({ name: 'december.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  await page.getByRole('button', { name: 'Import 2 leads' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('Ravi Kumar is disabled. Enable them first, or pick another scout.');
});

test('the template downloads as an .xlsx with the header row and the scouts\' codes', async ({ page }) => {
  await mockApi(page, { 'GET /admin/scouts': () => ok(scoutList), 'GET /admin/scout-leads/imports': () => ok({ imports: [] }) });
  await signIn(page);
  await page.goto('/leads/import');
  await expect(page.getByText('No imports yet.')).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download template' }).click()]);
  expect(download.suggestedFilename()).toBe('tazmify-leads-template.xlsx');
  const bytes = await readFile(await download.path());
  const grid = await readXlsx(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  expect(grid[0].slice(0, 3)).toEqual(['Name', 'What to do', 'Kind']);
});

test('the lead list links to the import and filters by one', async ({ page }) => {
  const calls = await mockApi(page, {
    'GET /admin/scouts': () => ok(scoutList),
    'GET /admin/scout-leads': () => ok({ leads: [], total: 0, page: 1, limit: 50, counts: {} }),
  });
  await signIn(page);
  await page.goto('/leads?import=i1');
  await expect(page.getByText('From one import')).toBeVisible();
  await expect(page.getByText('No leads match.')).toBeVisible();
  expect(new URL(calls.find((c) => c.url().includes('scout-leads'))!.url()).searchParams.get('import')).toBe('i1');
  await expect(page.getByRole('link', { name: 'Import from Excel' })).toHaveAttribute('href', '/leads/import');
});
