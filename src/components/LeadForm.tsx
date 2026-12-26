'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { MapsLinkField } from '@/components/MapsLinkField';
import { Button, Card, Field, Icon } from '@/components/ui';
import { api } from '@/lib/api';
import { locate } from '@/lib/fieldPhoto';
import { istDayOf, istMorning } from '@/lib/leads';
import { parseCoords } from '@/lib/offerForm';
import type { Lead, LeadAction, LeadInput, LeadKind, LeadPriority, ScoutListResponse, ScoutWithCounts } from '@/lib/types';

export const SELECT = 'h-11 w-full rounded-md border border-line-strong bg-white px-3.5 text-body text-ink outline-none focus:border-violet';

/** Active scouts, for an assign picker. */
export function useActiveScouts(): ScoutWithCounts[] | null {
  const [scouts, setScouts] = useState<ScoutWithCounts[] | null>(null);
  useEffect(() => {
    let current = true;
    api<ScoutListResponse>('/admin/scouts?status=active').then((r) => { if (current) setScouts(r.scouts); }, () => { if (current) setScouts([]); });
    return () => { current = false; };
  }, []);
  return scouts;
}

interface Values {
  name: string; kind: LeadKind; action: LeadAction; priority: LeadPriority; contactName: string; phone: string; email: string;
  address: string; area: string; city: string; coords: string; notes: string; dueDate: string; assignedTo: string;
}
const fromLead = (l?: Lead): Values => ({
  name: l?.name ?? '', kind: l?.kind ?? 'brand', action: l?.action ?? 'visit', priority: l?.priority ?? 'normal',
  contactName: l?.contactName ?? '', phone: l?.phone ?? '', email: l?.email ?? '', address: l?.address ?? '', area: l?.area ?? '',
  city: l?.city ?? '', coords: l?.lat != null && l?.lng != null ? `${l.lat}, ${l.lng}` : '', notes: l?.notes ?? '',
  dueDate: l?.dueDate ? istDayOf(l.dueDate) : '', assignedTo: '',
});

/**
 * Add or edit a lead. Blank optional fields are sent as '' (or null), which the server ignores on create and clears
 * on edit, so one body serves both. `scouts` shows the assign picker (create only). `field` is the scout's own form:
 * no priority or due date (the admin's), and the pin can come from the phone.
 */
export function LeadForm({ lead, scouts, field = false, submitLabel, onSubmit, onCancel, footer }: {
  lead?: Lead;
  scouts?: ScoutWithCounts[] | null;
  field?: boolean;
  submitLabel: string;
  onSubmit: (body: LeadInput) => Promise<void>;
  onCancel?: () => void;
  footer?: ReactNode;
}) {
  const [v, setV] = useState<Values>(() => fromLead(lead));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [manual, setManual] = useState(false);
  const [finding, setFinding] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const set = <K extends keyof Values>(k: K, value: Values[K]) => setV((x) => ({ ...x, [k]: value }));

  async function pinHere() {
    setFinding(true);
    setGpsError('');
    try {
      const fix = await locate();
      set('coords', `${Number(fix.lat.toFixed(6))}, ${Number(fix.lng.toFixed(6))}`);
    } catch (e) { setGpsError((e as Error).message); } finally { setFinding(false); }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    const pin = v.coords.trim() ? parseCoords(v.coords) : null;
    if (v.coords.trim() && !pin) { setError('Enter the pin as "lat, lng", for example 12.9716, 77.5946'); return; }
    const body: LeadInput = {
      name: v.name.trim(), kind: v.kind, action: v.action,
      contactName: v.contactName.trim(), phone: v.phone.trim(), email: v.email.trim(), address: v.address.trim(),
      area: v.area.trim(), city: v.city.trim(), notes: v.notes.trim(),
      lat: pin?.lat ?? null, lng: pin?.lng ?? null,
      ...(!field && { priority: v.priority, dueDate: v.dueDate ? istMorning(v.dueDate) : null }),
      ...(v.assignedTo && { assignedTo: v.assignedTo }),
    };
    setBusy(true);
    try { await onSubmit(body); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  const text = (k: keyof Values, label: string, extra: Record<string, unknown> = {}) => (
    <Field label={label} value={v[k]} onChange={(e) => set(k, e.target.value as never)} {...extra} />
  );
  const choice = <T extends string>(id: string, label: string, value: T, options: [T, string][], onChange: (x: T) => void) => (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-small-sb text-ink">{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)} className={SELECT}>
        {options.map(([o, l]) => <option key={o} value={o}>{l}</option>)}
      </select>
    </div>
  );

  return (
    <form onSubmit={submit} className="space-y-6">
      <Card>
        <h2 className="font-display text-h4">The lead</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {text('name', 'Name', { required: true, minLength: 2, maxLength: 120, className: 'sm:col-span-2', placeholder: 'Third Wave Coffee, Indiranagar' })}
          {choice('lead-kind', 'Kind', v.kind, [['brand', 'Brand'], ['location', 'Place']], (x) => set('kind', x))}
          {choice('lead-action', 'What to do', v.action, [['visit', 'Visit'], ['call', 'Call']], (x) => set('action', x))}
          {field ? null : choice('lead-priority', 'Priority', v.priority, [['normal', 'Normal'], ['high', 'High']], (x) => set('priority', x))}
          {field ? null : text('dueDate', 'Do by (optional)', { type: 'date' })}
          {text('notes', field ? 'Notes (optional)' : 'Notes for the scout (optional)', { area: true, maxLength: 1000, className: 'sm:col-span-2', placeholder: 'Who to ask for, what to pitch…' })}
        </div>
      </Card>
      <Card>
        <h2 className="font-display text-h4">Contact and place</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {text('contactName', 'Contact person (optional)', { maxLength: 80 })}
          {text('phone', 'Phone (optional)', { type: 'tel', maxLength: 20, placeholder: '+91 98765 43210' })}
          {text('email', 'Email (optional)', { type: 'email', maxLength: 120 })}
          {text('area', 'Area (optional)', { maxLength: 80, placeholder: 'Indiranagar' })}
          {text('address', 'Address (optional)', { maxLength: 300 })}
          {text('city', 'City (optional)', { maxLength: 60 })}
        </div>
        <div className="mt-5 space-y-3">
          {field ? (
            <div className="space-y-2">
              <Button variant="secondary" loading={finding} onClick={pinHere}><Icon name="mapPin" size={16} />Use my current location</Button>
              {gpsError ? <p role="alert" className="text-small text-danger-ink">{gpsError}</p> : null}
            </div>
          ) : null}
          <MapsLinkField coords={v.coords} onPlace={(p) => set('coords', `${p.lat}, ${p.lng}`)} />
          <button type="button" aria-expanded={manual} className="text-small-sb text-violet-pressed hover:underline" onClick={() => setManual((m) => !m)}>
            {v.coords ? 'Edit or clear the pin' : 'Enter coordinates instead'}
          </button>
          {manual ? text('coords', 'Pin (lat, lng)', { placeholder: '12.9716, 77.5946', hint: 'Leave empty for no pin.' }) : null}
          <p className="text-caption text-ink-muted">{field ? 'Only use your location if you are at the place now. The pin gives you directions later.' : 'With a pin, the scout gets directions and you see how far from it each visit was logged.'}</p>
        </div>
      </Card>
      {scouts !== undefined ? (
        <Card>
          <h2 className="font-display text-h4">Assign</h2>
          <div className="mt-5 sm:w-1/2">
            {choice('lead-scout', 'Assign to scout', v.assignedTo, [['', 'Not yet'], ...(scouts ?? []).map((s) => [s._id, `${s.name} (${s.code})`] as [string, string])], (x) => set('assignedTo', x))}
          </div>
        </Card>
      ) : null}
      {error ? <p role="alert" className="text-danger-ink">{error}</p> : null}
      <div className="flex flex-wrap justify-end gap-2.5">
        {footer}
        {onCancel ? <Button variant="secondary" disabled={busy} onClick={onCancel}>Cancel</Button> : null}
        <Button type="submit" loading={busy} disabled={finding}>{submitLabel}</Button>
      </div>
    </form>
  );
}
