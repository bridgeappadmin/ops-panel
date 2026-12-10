import { expect, fail, mockApi, ok, signIn, test } from './helpers';

const photoPolicy = { enforceOnboarding: false, existingUsersPrompt: 'off', hardFrom: null, requireForActions: false };
const config = { applicationCost: 2, applicationCostFirst: 1, applicationCostFirstCount: 3, signupGrant: 10, instagramGrant: 5, youtubeGrant: 5, monthlyRefill: 4, balanceCeiling: 100 };

const trackerOn = { config: { showInApp: true, sendReminders: true }, serverEnabled: true };

test('saves only changed Connects fields', async ({ page }) => {
  const calls = await mockApi(page, {
    'GET /admin/settings/connects': () => ok({ config }),
    'PATCH /admin/settings/connects': (r) => ok({ config: { ...config, ...(r.postDataJSON() as object) } }),
    'GET /admin/settings/profile-photo': () => ok({ config: photoPolicy }),
    'GET /admin/settings/tracker': () => ok(trackerOn),
    'GET /admin/niches': () => ok({ niches: [] }),
  });
  await signIn(page);
  await page.goto('/settings');
  await page.getByLabel('Signup grant').fill('12');
  await page.getByLabel('Balance ceiling').fill('150');
  await page.getByRole('button', { name: 'Save Connects settings' }).click();
  await expect(page.getByText('Saved')).toBeVisible();
  expect(calls.filter((r) => r.method() === 'PATCH').map((r) => r.postDataJSON())).toEqual([{ signupGrant: 12, balanceCeiling: 150 }]);
});

test('shows the fixed copy, inline server refusals and blocks out-of-range values', async ({ page }) => {
  await mockApi(page, {
    'GET /admin/settings/connects': () => ok({ config }),
    'PATCH /admin/settings/connects': () => fail(422, 'signupGrant is too high'),
    'GET /admin/settings/profile-photo': () => ok({ config: photoPolicy }),
    'GET /admin/settings/tracker': () => ok(trackerOn),
    'GET /admin/niches': () => ok({ niches: [] }),
  });
  await signIn(page);
  await page.goto('/settings');
  await expect(page.getByText('Changes apply within a minute')).toBeVisible();
  await expect(page.getByText('Quest and milestone rewards are set in code')).toBeVisible();
  await page.getByLabel('Signup grant').fill('11');
  await page.getByRole('button', { name: 'Save Connects settings' }).click();
  await expect(page.getByText('signupGrant is too high')).toBeVisible();
  await page.getByLabel('Application cost', { exact: true }).fill('0');
  await expect(page.getByRole('button', { name: 'Save Connects settings' })).toBeDisabled();
});

test('niche add, rename and remove call the right endpoints', async ({ page }) => {
  let niches = [{ _id: 'n1', name: 'Fashion' }];
  const calls = await mockApi(page, {
    'GET /admin/settings/connects': () => ok({ config }),
    'GET /admin/settings/profile-photo': () => ok({ config: photoPolicy }),
    'GET /admin/settings/tracker': () => ok(trackerOn),
    'GET /admin/niches': () => ok({ niches }),
    'POST /admin/niches': (r) => { niches = [...niches, { _id: 'n2', name: (r.postDataJSON() as { name: string }).name }]; return ok({}); },
    'PATCH /admin/niches/n1': (r) => { niches = niches.map((n) => (n._id === 'n1' ? { ...n, name: (r.postDataJSON() as { name: string }).name } : n)); return ok({}); },
    'DELETE /admin/niches/n2': () => { niches = niches.filter((n) => n._id !== 'n2'); return ok({}); },
  });
  await signIn(page);
  await page.goto('/settings');
  await page.getByLabel('New niche').fill(' Food ');
  await page.getByRole('button', { name: 'Add niche' }).click();
  await expect(page.getByLabel('Rename Food')).toBeVisible();
  await page.getByLabel('Rename Fashion').fill('Style');
  await page.getByRole('button', { name: 'Save Fashion' }).click();
  await expect(page.getByLabel('Rename Style')).toBeVisible();
  await page.getByRole('button', { name: 'Remove Food' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByLabel('Rename Food')).toHaveCount(0);
  const m = calls.filter((r) => r.method() !== 'GET').map((r) => `${r.method()} ${new URL(r.url()).pathname} ${r.postData() ?? ''}`.trim());
  expect(m).toEqual(['POST /api/admin/niches {"name":"Food"}', 'PATCH /api/admin/niches/n1 {"name":"Style"}', 'DELETE /api/admin/niches/n2']);
});

test('a refused niche removal shows its reason in the dialog, which stays open', async ({ page }) => {
  await mockApi(page, {
    'GET /admin/settings/connects': () => ok({ config }),
    'GET /admin/settings/profile-photo': () => ok({ config: photoPolicy }),
    'GET /admin/settings/tracker': () => ok(trackerOn),
    'GET /admin/niches': () => ok({ niches: [{ _id: 'n1', name: 'Fashion' }] }),
    'DELETE /admin/niches/n1': () => fail(400, 'Niche is in use by 12 creators'),
  });
  await signIn(page);
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Remove Fashion' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Remove' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Niche is in use by 12 creators');
  await expect(page.getByText('Niche is in use by 12 creators')).toHaveCount(1); // not also behind the modal
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Niche is in use by 12 creators')).toHaveCount(0);
});

test('profile photo requirement turns on only after confirming, and off directly', async ({ page }) => {
  let enforceOnboarding = false;
  const calls = await mockApi(page, {
    'GET /admin/settings/connects': () => ok({ config }),
    'GET /admin/niches': () => ok({ niches: [] }),
    'GET /admin/settings/profile-photo': () => ok({ config: { ...photoPolicy, enforceOnboarding } }),
    'GET /admin/settings/tracker': () => ok(trackerOn),
    'PATCH /admin/settings/profile-photo': (r) => { ({ enforceOnboarding } = r.postDataJSON() as { enforceOnboarding: boolean }); return ok({ config: { ...photoPolicy, enforceOnboarding } }); },
  });
  await signIn(page);
  await page.goto('/settings');
  await expect(page.getByText('Not required by the server')).toBeVisible();

  await page.getByRole('button', { name: 'Require a profile photo' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  expect(calls.filter((r) => r.method() === 'PATCH')).toHaveLength(0);

  await page.getByRole('button', { name: 'Require a profile photo' }).click();
  await page.getByRole('button', { name: 'Require it' }).click();
  await expect(page.getByText('Required: onboarding cannot finish without one')).toBeVisible();

  await page.getByRole('button', { name: 'Stop requiring it' }).click();
  await expect(page.getByText('Not required by the server')).toBeVisible();
  expect(calls.filter((r) => r.method() === 'PATCH').map((r) => r.postDataJSON())).toEqual([{ enforceOnboarding: true }, { enforceOnboarding: false }]);
});

test('existing-account prompt settings save together, and making them stricter asks first', async ({ page }) => {
  let policy = { ...photoPolicy };
  const calls = await mockApi(page, {
    'GET /admin/settings/connects': () => ok({ config }),
    'GET /admin/niches': () => ok({ niches: [] }),
    'GET /admin/settings/profile-photo': () => ok({ config: policy }),
    'GET /admin/settings/tracker': () => ok(trackerOn),
    'PATCH /admin/settings/profile-photo': (r) => {
      const body = r.postDataJSON() as { hardFrom: string | null };
      policy = { ...policy, ...body, hardFrom: body.hardFrom ? `${body.hardFrom}T00:00:00.000Z` : null } as typeof policy;
      return ok({ config: policy });
    },
  });
  await signIn(page);
  await page.goto('/settings');

  const save = page.getByRole('button', { name: 'Save prompt settings' });
  await expect(save).toBeDisabled();
  await page.getByLabel('Prompt', { exact: true }).selectOption('soft');
  await page.getByLabel('Required from (optional)').fill('2026-12-20');
  await save.click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();

  await page.getByLabel('Prompt', { exact: true }).selectOption('hard');
  await page.getByLabel(/Require a picture to apply/).check();
  await save.click();
  await expect(page.getByRole('dialog')).toContainText('cannot close until they add one');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();

  expect(calls.filter((r) => r.method() === 'PATCH').map((r) => r.postDataJSON())).toEqual([
    { existingUsersPrompt: 'soft', hardFrom: '2026-12-20', requireForActions: false },
    { existingUsersPrompt: 'hard', hardFrom: '2026-12-20', requireForActions: true },
  ]);
});

test('tracker switches turn off only after confirming, on directly, and lock when the server has it off', async ({ page }) => {
  let tracker = { showInApp: true, sendReminders: true };
  const calls = await mockApi(page, {
    'GET /admin/settings/connects': () => ok({ config }),
    'GET /admin/settings/profile-photo': () => ok({ config: photoPolicy }),
    'GET /admin/niches': () => ok({ niches: [] }),
    'GET /admin/settings/tracker': () => ok({ config: tracker, serverEnabled: true }),
    'PATCH /admin/settings/tracker': (r) => { tracker = { ...tracker, ...(r.postDataJSON() as object) }; return ok({ config: tracker, serverEnabled: true }); },
  });
  await signIn(page);
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Stop reminders' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('only the latest reminder');
  await dialog.getByRole('button', { name: 'Stop reminders' }).click();
  await expect(page.getByText('Stopped: no tracker reminders are sent')).toBeVisible();
  expect(calls.filter((c) => c.method() === 'PATCH').map((c) => c.postDataJSON())).toEqual([{ sendReminders: false }]);
  await page.getByRole('button', { name: 'Turn on' }).click();
  await expect(page.getByText('Sending: due, overdue and review reminders go out')).toBeVisible();
  expect(calls.filter((c) => c.method() === 'PATCH').at(-1)?.postDataJSON()).toEqual({ sendReminders: true });
  await expect(page.getByText('Shown: job pages and lists show the work tracker')).toBeVisible();
});

test('tracker switches are locked while the server switch is off', async ({ page }) => {
  await mockApi(page, {
    'GET /admin/settings/connects': () => ok({ config }),
    'GET /admin/settings/profile-photo': () => ok({ config: photoPolicy }),
    'GET /admin/niches': () => ok({ niches: [] }),
    'GET /admin/settings/tracker': () => ok({ ...trackerOn, serverEnabled: false }),
  });
  await signIn(page);
  await page.goto('/settings');
  await expect(page.getByText('TRACKER_ENABLED=false')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hide from the app' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Stop reminders' })).toBeDisabled();
});
