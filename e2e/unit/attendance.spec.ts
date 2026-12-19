import { expect, test } from '@playwright/test';
import { formatMinutes, istHhMm, istInstant, minutesSince } from '../../src/lib/attendance';

test('formatMinutes', () => {
  expect(formatMinutes(0)).toBe('0m');
  expect(formatMinutes(45)).toBe('45m');
  expect(formatMinutes(245)).toBe('4h 05m');
  expect(formatMinutes(-3)).toBe('0m');
});

test('IST time inputs round-trip whatever the browser zone', () => {
  expect(istInstant('2026-12-18', '09:30')).toBe('2026-12-18T04:00:00.000Z');
  expect(istInstant('2026-12-18', '00:15')).toBe('2026-12-17T18:45:00.000Z');
  expect(istHhMm('2026-12-17T18:45:00.000Z')).toBe('00:15');
});

test('minutesSince counts whole minutes', () => {
  expect(minutesSince('2026-12-18T04:00:00.000Z', Date.parse('2026-12-18T04:59:59.000Z'))).toBe(59);
});
