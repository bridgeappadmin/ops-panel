import { expect, test } from '@playwright/test';
import { formatDistance, istDayOf, istMorning, leadMapsUrl, telHref } from '../../src/lib/leads';

test('formatDistance: metres under a km, one decimal under 10 km', () => {
  expect(formatDistance(14.4)).toBe('14 m');
  expect(formatDistance(999)).toBe('999 m');
  expect(formatDistance(1300)).toBe('1.3 km');
  expect(formatDistance(12_600)).toBe('13 km');
});

test('leadMapsUrl: the pin first, then the address, else nothing', () => {
  const base = { name: 'Blue Tokai', address: null, area: null, city: null, lat: null, lng: null };
  expect(leadMapsUrl({ ...base, lat: 12.97, lng: 77.59, area: 'Indiranagar' })).toBe('https://www.google.com/maps/search/?api=1&query=12.97,77.59');
  expect(leadMapsUrl({ ...base, area: 'Indiranagar', city: 'Bengaluru' })).toBe(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('Blue Tokai, Indiranagar, Bengaluru')}`);
  expect(leadMapsUrl(base)).toBeNull();
});

test('IST days: a late-evening UTC instant is the next IST day, and a picked day is 10 AM IST', () => {
  expect(istDayOf('2026-12-18T19:00:00.000Z')).toBe('2026-12-19');
  expect(istMorning('2026-12-30')).toBe('2026-12-30T04:30:00.000Z');
});

test('telHref keeps digits and a leading plus', () => {
  expect(telHref('+91 98765-43210')).toBe('tel:+919876543210');
});
