import { expect, test } from '@playwright/test';
import { funnel, scoutShareLink, share } from '../../src/lib/scouts';

test('the share link opens brand sign-up with the code', () => {
  expect(scoutShareLink('SC-7K4Q2M')).toBe('tazmify-mobile://signup?role=brand&scout=SC-7K4Q2M');
});

test('shares read as part of the whole', () => {
  expect(share(3, 4)).toBe('3 of 4 (75%)');
  expect(share(0, 0)).toBe('0');
  expect(share(1, 3)).toBe('1 of 3 (33%)');
});

test('the funnel counts every later stage against signed up', () => {
  expect(funnel({ signedUp: 4, onboarded: 3, firstCampaign: 2, firstJob: 1, deleted: 1 }).map((s) => s.value))
    .toEqual(['4', '3 of 4 (75%)', '2 of 4 (50%)', '1 of 4 (25%)']);
});
