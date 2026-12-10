'use client';

import { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Button, Card, Field, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import type { ConnectsConfig, Niche, ProfilePhotoPolicy, ProfilePhotoPrompt, TrackerSettings, TrackerSettingsResponse } from '@/lib/types';

const FIELDS: { key: keyof ConnectsConfig; label: string; min: number }[] = [
  { key: 'applicationCost', label: 'Application cost', min: 1 },
  { key: 'applicationCostFirst', label: 'Cost of the first applications', min: 1 },
  { key: 'applicationCostFirstCount', label: 'How many first applications', min: 0 },
  { key: 'signupGrant', label: 'Signup grant', min: 0 },
  { key: 'instagramGrant', label: 'Instagram grant', min: 0 },
  { key: 'youtubeGrant', label: 'YouTube grant', min: 0 },
  { key: 'monthlyRefill', label: 'Monthly refill', min: 0 },
  { key: 'balanceCeiling', label: 'Balance ceiling', min: 0 },
];
const MAX = 10000;

export default function SettingsPage() {
  return (
    <AppShell title="Settings" description="How creators earn and spend Connects, what sign-up requires, the work tracker, and the niches people pick from.">
      <div className="space-y-6">
        <ConnectsSettings />
        <ProfilePhotoSettings />
        <TrackerSwitches />
        <Niches />
      </div>
    </AppShell>
  );
}

function ConnectsSettings() {
  const [saved, setSaved] = useState<ConnectsConfig | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ config: ConnectsConfig }>('/admin/settings/connects').then((r) => setSaved(r.config), (e: Error) => setError(e.message));
  }, []);

  if (!saved) return error ? <p role="alert" className="text-danger-ink">{error}</p> : <Skeleton className="h-40 w-full" />;

  const num = (s: string) => (s.trim() === '' ? NaN : Number(s));
  const valid = (k: keyof ConnectsConfig, min: number) => {
    const n = num(draft[k] ?? String(saved[k]));
    return Number.isInteger(n) && n >= min && n <= MAX;
  };
  const changed = FIELDS.filter((f) => draft[f.key] !== undefined && num(draft[f.key]) !== saved[f.key]);
  const allValid = FIELDS.every((f) => valid(f.key, f.min));

  async function save() {
    if (busy) return;
    const body = Object.fromEntries(changed.map((f) => [f.key, num(draft[f.key])]));
    setBusy(true); setError(''); setDone(false);
    try {
      const r = await api<{ config: ConnectsConfig }>('/admin/settings/connects', { method: 'PATCH', body });
      setSaved(r.config); setDraft({}); setDone(true);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <Card>
      <h2 className="font-display text-h4">Connects</h2>
      <p className="mt-1 text-small text-ink-muted">Changes apply within a minute. Quest and milestone rewards are set in code.</p>
      <div className="mt-5 grid gap-x-5 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
        {FIELDS.map((f) => (
          <Field
            key={f.key} label={f.label} type="number" inputMode="numeric" min={f.min} max={MAX} step={1}
            value={draft[f.key] ?? String(saved[f.key])}
            error={valid(f.key, f.min) ? null : `Whole number from ${f.min} to ${MAX}`}
            onChange={(e) => { setDone(false); setDraft({ ...draft, [f.key]: e.target.value }); }}
          />
        ))}
      </div>
      <div className="mt-6 border-t border-line pt-5">
        {error ? <p role="alert" className="mb-3 text-danger-ink">{error}</p> : null}
        {done ? <p role="status" className="mb-3 text-success-ink">Saved</p> : null}
        <Button disabled={changed.length === 0 || !allValid} loading={busy} onClick={save}>Save Connects settings</Button>
      </div>
    </Card>
  );
}

const PROMPTS: { value: ProfilePhotoPrompt; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'soft', label: 'Soft: once a day, can be put off' },
  { value: 'hard', label: 'Hard: until they add one' },
];
const SELECT = 'h-11 w-full rounded-md border border-line-strong bg-white px-3.5 text-body text-ink outline-none focus:border-violet';
type Existing = Pick<ProfilePhotoPolicy, 'existingUsersPrompt' | 'hardFrom' | 'requireForActions'>;
const dateOnly = (iso: string | null) => (iso ? iso.slice(0, 10) : '');

function ProfilePhotoSettings() {
  const [saved, setSaved] = useState<ProfilePhotoPolicy | null>(null);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Existing | null>(null);
  const [confirmExisting, setConfirmExisting] = useState(false);
  const [existingError, setExistingError] = useState('');
  const [existingDone, setExistingDone] = useState(false);

  useEffect(() => {
    api<{ config: ProfilePhotoPolicy }>('/admin/settings/profile-photo').then((r) => setSaved(r.config), (e: Error) => setError(e.message));
  }, []);

  async function save(enforceOnboarding: boolean) {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const r = await api<{ config: ProfilePhotoPolicy }>('/admin/settings/profile-photo', { method: 'PATCH', body: { enforceOnboarding } });
      setSaved(r.config); setConfirming(false);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  if (!saved) return error ? <p role="alert" className="text-danger-ink">{error}</p> : <Skeleton className="h-32 w-full" />;
  const on = saved.enforceOnboarding;

  const current: Existing = draft ?? { existingUsersPrompt: saved.existingUsersPrompt, hardFrom: dateOnly(saved.hardFrom) || null, requireForActions: saved.requireForActions };
  const edit = (patch: Partial<Existing>) => { setExistingDone(false); setExistingError(''); setDraft({ ...current, ...patch }); };
  const changed = draft !== null && (
    draft.existingUsersPrompt !== saved.existingUsersPrompt
    || (draft.hardFrom || null) !== (dateOnly(saved.hardFrom) || null)
    || draft.requireForActions !== saved.requireForActions
  );
  // Making it required for people already using the app is the step worth a second look.
  const stricter = (current.existingUsersPrompt === 'hard' && saved.existingUsersPrompt !== 'hard') || (current.requireForActions && !saved.requireForActions);

  async function saveExisting() {
    if (busy || !draft) return;
    setBusy(true); setExistingError(''); setExistingDone(false);
    try {
      const body = { existingUsersPrompt: draft.existingUsersPrompt, hardFrom: draft.hardFrom || null, requireForActions: draft.requireForActions };
      const r = await api<{ config: ProfilePhotoPolicy }>('/admin/settings/profile-photo', { method: 'PATCH', body });
      setSaved(r.config); setDraft(null); setConfirmExisting(false); setExistingDone(true);
    } catch (e) { setExistingError((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <Card>
      <h2 className="font-display text-h4">Profile photo at sign-up</h2>
      <p className="mt-1 text-small text-ink-muted">
        The current app always asks new creators for a photo and new brands for a logo. When this is on, the server also refuses to finish
        onboarding without one, which covers people on older app versions. Turn it on once most people have updated the app. Takes effect within a minute.
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-line pt-5">
        <p role="status" className={on ? 'text-success-ink' : 'text-ink-muted'}>{on ? 'Required: onboarding cannot finish without one' : 'Not required by the server'}</p>
        {error && !confirming ? <p role="alert" className="w-full text-danger-ink">{error}</p> : null}
        <Button variant={on ? 'secondary' : 'primary'} loading={busy && !confirming && !confirmExisting} onClick={() => (on ? save(false) : (setError(''), setConfirming(true)))}>
          {on ? 'Stop requiring it' : 'Require a profile photo'}
        </Button>
      </div>

      <h3 className="mt-8 font-display text-h5">Accounts that already exist</h3>
      <p className="mt-1 text-small text-ink-muted">
        For accounts that finished sign-up without a picture. Soft shows a prompt at most once a day, and a card on their home and profile
        screens. Hard keeps the prompt open until they add one. The date only appears in the soft prompt (&ldquo;required from&rdquo;): switch to hard yourself on that day.
      </p>
      <div className="mt-4 grid max-w-3xl gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="photo-prompt" className="mb-1.5 block text-caption-sb text-ink">Prompt</label>
          <select id="photo-prompt" value={current.existingUsersPrompt} onChange={(e) => edit({ existingUsersPrompt: e.target.value as ProfilePhotoPrompt })} className={SELECT}>
            {PROMPTS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </div>
        <Field label="Required from (optional)" type="date" value={current.hardFrom ?? ''} onChange={(e) => edit({ hardFrom: e.target.value || null })} />
        <label className="flex items-center gap-2 text-body text-ink sm:col-span-2">
          <input type="checkbox" checked={current.requireForActions} onChange={(e) => edit({ requireForActions: e.target.checked })} className="h-4 w-4 accent-violet" />
          Require a picture to apply to campaigns (creators) and to publish or reopen them (brands)
        </label>
      </div>
      <div className="mt-6 border-t border-line pt-5">
        {existingError && !confirmExisting ? <p role="alert" className="mb-3 text-danger-ink">{existingError}</p> : null}
        {existingDone ? <p role="status" className="mb-3 text-success-ink">Saved</p> : null}
        <Button disabled={!changed} loading={busy && !confirmExisting && !confirming} onClick={() => (stricter ? (setExistingError(''), setConfirmExisting(true)) : saveExisting())}>
          Save prompt settings
        </Button>
      </div>

      <ConfirmDialog open={confirming} title="Require a profile photo" confirmLabel="Require it" loading={busy}
        onClose={() => { setConfirming(false); setError(''); }} onConfirm={() => save(true)}>
        <p>New creators and brands will not be able to finish onboarding until they add a photo or logo. Someone on an older app version who skipped it will be asked to go back and add one.</p>
        {error ? <p role="alert" className="mt-3 text-danger-ink">{error}</p> : null}
      </ConfirmDialog>
      <ConfirmDialog open={confirmExisting} title="Make it required for existing accounts" confirmLabel="Save" loading={busy}
        onClose={() => { setConfirmExisting(false); setExistingError(''); }} onConfirm={saveExisting}>
        <p>
          {current.existingUsersPrompt === 'hard' && saved.existingUsersPrompt !== 'hard' ? 'People without a picture will see a prompt they cannot close until they add one. ' : ''}
          {current.requireForActions && !saved.requireForActions ? 'Creators without a photo will not be able to apply, and brands without a logo will not be able to publish, until they add one (the app asks for it on the spot). ' : ''}
          Older app versions only show the error message.
        </p>
        {existingError ? <p role="alert" className="mt-3 text-danger-ink">{existingError}</p> : null}
      </ConfirmDialog>
    </Card>
  );
}

function Niches() {
  const [niches, setNiches] = useState<Niche[] | null>(null);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<Niche | null>(null);

  const load = async () => setNiches((await api<{ niches: Niche[] }>('/admin/niches')).niches);
  useEffect(() => {
    api<{ niches: Niche[] }>('/admin/niches').then((r) => setNiches(r.niches), (e: Error) => setError(e.message));
  }, []);

  // One change at a time, then a refetch. A refusal shows under the section title, or in the dialog while it is open.
  async function act(run: () => Promise<unknown>): Promise<boolean> {
    if (busy) return false;
    setBusy(true); setError('');
    try { await run(); await load(); return true; } catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); }
  }
  const valid = (s: string) => s.trim().length >= 2 && s.trim().length <= 50;

  return (
    <Card>
      <h2 className="font-display text-h4">Niches</h2>
      <p className="mt-1 text-small text-ink-muted">Rename or remove one, or add a new one below.</p>
      {error && !removing ? <p role="alert" className="mt-2 text-danger-ink">{error}</p> : null}
      {niches === null ? (error ? null : <Skeleton className="mt-3 h-24 w-full" />) : (
        <ul className="mt-4 grid gap-2 lg:grid-cols-2">
          {niches.map((n) => <NicheRow key={`${n._id}:${n.name}`} niche={n} disabled={busy} valid={valid}
            onRename={(v) => act(() => api(`/admin/niches/${n._id}`, { method: 'PATCH', body: { name: v.trim() } }))}
            onRemove={() => { setError(''); setRemoving(n); }} />)}
        </ul>
      )}
      <form className="mt-6 flex items-end gap-3 border-t border-line pt-5" onSubmit={async (e) => { e.preventDefault(); if (valid(name) && await act(() => api('/admin/niches', { method: 'POST', body: { name: name.trim() } }))) setName(''); }}>
        <Field label="New niche" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} className="w-full sm:w-80" />
        <Button type="submit" disabled={!valid(name) || busy}>Add niche</Button>
      </form>
      <ConfirmDialog open={!!removing} danger title="Remove niche" confirmLabel="Remove" loading={busy} onClose={() => { setRemoving(null); setError(''); }}
        onConfirm={async () => { if (removing && await act(() => api(`/admin/niches/${removing._id}`, { method: 'DELETE' }))) setRemoving(null); }}>
        <p>Remove {removing?.name}? It stops being offered to new sign-ups.</p>
        {error ? <p role="alert" className="mt-3 text-danger-ink">{error}</p> : null}
      </ConfirmDialog>
    </Card>
  );
}

function NicheRow({ niche, disabled, valid, onRename, onRemove }: { niche: Niche; disabled: boolean; valid: (s: string) => boolean; onRename: (v: string) => void; onRemove: () => void }) {
  const [v, setV] = useState(niche.name);
  const dirty = v.trim() !== niche.name;
  return (
    <li className="flex items-center gap-2 rounded-md border border-line p-2">
      <input aria-label={`Rename ${niche.name}`} value={v} maxLength={50} onChange={(e) => setV(e.target.value)}
        className="h-10 min-w-0 flex-1 rounded-sm border border-transparent bg-white px-3 text-body text-ink outline-none hover:border-line focus:border-violet" />
      <Button variant="secondary" size="sm" aria-label={`Save ${niche.name}`} disabled={disabled || !dirty || !valid(v)} onClick={() => onRename(v)}>Save</Button>
      <Button variant="danger" size="sm" aria-label={`Remove ${niche.name}`} disabled={disabled} onClick={onRemove}>Remove</Button>
    </li>
  );
}

const TRACKER_SWITCHES: { key: keyof TrackerSettings; title: string; on: string; off: string; turnOff: string; warning: string }[] = [
  {
    key: 'showInApp', title: 'Show in the app',
    on: 'Shown: job pages and lists show the work tracker', off: 'Hidden: the app shows no tracker cards or bars',
    turnOff: 'Hide from the app',
    warning: 'Creators and brands stop seeing the tracker on job pages and lists (app versions that know the switch). Plans and their data stay, and reminders keep going unless you stop them too.',
  },
  {
    key: 'sendReminders', title: 'Send reminders',
    on: 'Sending: due, overdue and review reminders go out', off: 'Stopped: no tracker reminders are sent',
    turnOff: 'Stop reminders',
    warning: 'No due, overdue or review reminders go out. When you turn them back on, each step gets only the latest reminder it is due, not every one it missed.',
  },
];

/** The work tracker's remote switches. TRACKER_ENABLED=false on the server overrides both. */
function TrackerSwitches() {
  const [data, setData] = useState<TrackerSettingsResponse | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<keyof TrackerSettings | null>(null);
  const [confirm, setConfirm] = useState<(typeof TRACKER_SWITCHES)[number] | null>(null);

  useEffect(() => {
    api<TrackerSettingsResponse>('/admin/settings/tracker').then(setData, (e: Error) => setError(e.message));
  }, []);

  async function set(key: keyof TrackerSettings, value: boolean) {
    if (busy) return;
    setBusy(key); setError('');
    try {
      setData(await api<TrackerSettingsResponse>('/admin/settings/tracker', { method: 'PATCH', body: { [key]: value } }));
      setConfirm(null);
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  }

  if (!data) return error ? <p role="alert" className="text-danger-ink">{error}</p> : <Skeleton className="h-32 w-full" />;
  return (
    <Card>
      <h2 className="font-display text-h4">Work tracker</h2>
      <p className="mt-1 text-small text-ink-muted">
        Turn the creator work plans off without a deploy, for example if reminders misfire. Each switch works on its own. Takes effect within a minute.
      </p>
      {!data.serverEnabled ? (
        <p role="status" className="mt-4 rounded-md bg-warning-tint px-3 py-2 text-small text-warning-ink">
          The server has the tracker switched off (TRACKER_ENABLED=false), so it is off everywhere whatever these say.
        </p>
      ) : null}
      {error && !confirm ? <p role="alert" className="mt-4 text-danger-ink">{error}</p> : null}
      <ul className="mt-5 divide-y divide-line border-t border-line">
        {TRACKER_SWITCHES.map((sw) => {
          const on = data.config[sw.key];
          return (
            <li key={sw.key} className="flex flex-wrap items-center gap-4 py-4">
              <div className="min-w-0 flex-1 basis-64">
                <h3 className="text-body-sb">{sw.title}</h3>
                <p role="status" className={on ? 'text-small text-success-ink' : 'text-small text-ink-muted'}>{on ? sw.on : sw.off}</p>
              </div>
              <Button variant="secondary" size="sm" disabled={!data.serverEnabled} loading={busy === sw.key && !confirm}
                onClick={() => (on ? (setError(''), setConfirm(sw)) : set(sw.key, true))}>
                {on ? sw.turnOff : 'Turn on'}
              </Button>
            </li>
          );
        })}
      </ul>
      <ConfirmDialog open={confirm !== null} title={confirm?.turnOff ?? ''} confirmLabel={confirm?.turnOff ?? ''} danger loading={busy !== null}
        onClose={() => { setConfirm(null); setError(''); }} onConfirm={() => confirm && set(confirm.key, false)}>
        <p>{confirm?.warning}</p>
        {error ? <p role="alert" className="mt-3 text-danger-ink">{error}</p> : null}
      </ConfirmDialog>
    </Card>
  );
}
