import { expect, test } from '@playwright/test';
import { canOpen, homeFor, SECTIONS } from '../../src/lib/roles';

test('homeFor gives each level its landing', () => {
  expect(homeFor('superadmin')).toBe('/dashboard');
  expect(homeFor('ops')).toBe('/offers');
  expect(homeFor('intern')).toBe('/tickets');
});

test('canOpen follows the level', () => {
  expect(canOpen('intern', '/settings')).toBe(false);
  expect(canOpen('intern', '/creators/abc')).toBe(true);
  expect(canOpen('ops', '/offers/new')).toBe(true);
  expect(canOpen('ops', '/dashboard')).toBe(false);
  expect(canOpen('ops', '/login')).toBe(true); // no section: open
});

test('Admin sees every section', () => {
  for (const s of SECTIONS) expect(s.roles, s.href).toContain('superadmin');
});

test('Scouts is open to Admin and Intern, not Operations', () => {
  expect(canOpen('superadmin', '/scouts/abc')).toBe(true);
  expect(canOpen('intern', '/scouts')).toBe(true);
  expect(canOpen('ops', '/scouts')).toBe(false);
});

test('a scout opens the field view only, and staff never do', () => {
  expect(homeFor('scout')).toBe('/field');
  expect(canOpen('scout', '/field')).toBe(true);
  expect(canOpen('scout', '/field/profile')).toBe(true);
  expect(canOpen('scout', '/dashboard')).toBe(false);
  expect(canOpen('scout', '/scouts')).toBe(false);
  expect(canOpen('scout', '/fieldwork')).toBe(false); // not under /field
  for (const role of ['superadmin', 'ops', 'intern'] as const) expect(canOpen(role, '/field')).toBe(false);
});

test('Attendance is Admin only', () => {
  expect(canOpen('superadmin', '/attendance')).toBe(true);
  expect(canOpen('intern', '/attendance')).toBe(false);
  expect(canOpen('ops', '/attendance')).toBe(false);
});
