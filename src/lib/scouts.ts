import type { ScoutCounts, ScoutSource } from './types';

/** The link a scout shares: opens the app's brand sign-up with the code filled in. */
export const scoutShareLink = (code: string): string => `tazmify-mobile://signup?role=brand&scout=${encodeURIComponent(code)}`;

export const SOURCE_LABEL: Record<ScoutSource, string> = {
  onboarding: 'Entered at sign-up',
  settings: 'Added in settings',
  ops: 'Set by Ops',
};

/** '3 of 4 (75%)', or '0' when there is nothing to divide by. */
export function share(part: number, whole: number): string {
  if (!whole) return String(part);
  return `${part} of ${whole} (${Math.round((part / whole) * 100)}%)`;
}

/** The funnel row: signed up, then each later stage as a share of signed up. */
export function funnel(c: ScoutCounts) {
  return [
    { label: 'Signed up', value: String(c.signedUp) },
    { label: 'Onboarded', value: share(c.onboarded, c.signedUp) },
    { label: 'First campaign', value: share(c.firstCampaign, c.signedUp) },
    { label: 'First hire', value: share(c.firstJob, c.signedUp) },
  ];
}

/** Copies `text`; false when the browser refused (no permission, or not a secure page). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
