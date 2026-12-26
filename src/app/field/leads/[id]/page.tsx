'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FieldShell } from '@/components/FieldShell';
import { LeadActivityList } from '@/components/LeadActivityList';
import { LeadForm } from '@/components/LeadForm';
import { Button, Card, Field, Icon, Pill, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDay } from '@/lib/format';
import { locate, shrinkPhoto, type Fix } from '@/lib/fieldPhoto';
import { ACTION_LABEL, formatDistance, istDayOf, istMorning, istToday, leadMapsUrl, OUTCOMES, STATUS_LABEL, STATUS_TONE, telHref } from '@/lib/leads';
import type { ActivityInput, ActivityKind, ActivityOutcome, Lead, LeadDetail } from '@/lib/types';

export default function FieldLeadPage() {
  return <FieldShell title="Lead"><LeadView /></FieldShell>;
}

function LeadView() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<LeadDetail | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [logging, setLogging] = useState<ActivityKind | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    let current = true;
    api<LeadDetail>(`/scout/leads/${id}`).then((r) => { if (current) { setData(r); setError(''); } }, (e: Error) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [id]);

  if (error && !data) return <p role="alert" className="text-danger-ink">{error}</p>;
  if (!data) return <Skeleton className="h-56 w-full" />;
  const { lead, activities } = data;
  const maps = leadMapsUrl(lead);

  if (editing) {
    return (
      <LeadForm field lead={lead} submitLabel="Save" onCancel={() => setEditing(false)}
        onSubmit={async (body) => {
          const r = await api<{ lead: Lead; canEdit: boolean }>(`/scout/leads/${id}`, { method: 'PATCH', body });
          setData({ ...data, lead: r.lead, canEdit: r.canEdit });
          setEditing(false);
          setNotice('Lead updated');
          window.scrollTo({ top: 0 });
        }} />
    );
  }

  return (
    <div className="space-y-4">
      <Link href="/field/leads" className="inline-flex items-center gap-1.5 text-small-sb text-ink-muted hover:text-ink">← My leads</Link>
      {notice ? <p role="status" className="text-success-ink">{notice}</p> : null}

      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 font-display text-h3">{lead.name}</h2>
          <Pill label={ACTION_LABEL[lead.action]} tone={lead.action === 'visit' ? 'violet' : 'neutral'} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Pill label={STATUS_LABEL[lead.status]} tone={STATUS_TONE[lead.status]} />
          {lead.priority === 'high' ? <Pill label="High priority" tone="danger" /> : null}
          {lead.status === 'follow_up' && lead.followUpAt ? <Pill label={`Follow up ${formatDay(istDayOf(lead.followUpAt))}`} tone="warning" /> : null}
          {lead.dueDate ? <Pill label={`Do by ${formatDay(istDayOf(lead.dueDate))}`} tone="neutral" /> : null}
        </div>
        {lead.contactName ? <p className="flex items-center gap-2 text-body"><Icon name="user" size={16} />{lead.contactName}</p> : null}
        {[lead.address, lead.area, lead.city].some(Boolean) ? (
          <p className="flex items-start gap-2 text-body"><Icon name="mapPin" size={16} className="mt-1 shrink-0" />{[lead.address, lead.area, lead.city].filter(Boolean).join(', ')}</p>
        ) : null}
        {lead.notes ? <p className="whitespace-pre-line rounded-md bg-cloud px-3 py-2 text-body">{lead.notes}</p> : null}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          {lead.phone ? (
            <a href={telHref(lead.phone)} className="inline-flex h-12 items-center justify-center gap-2 rounded-md border border-line-strong bg-white text-body-sb text-ink hover:bg-cloud">
              <Icon name="call" size={18} />Call
            </a>
          ) : null}
          {maps ? (
            <a href={maps} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center justify-center gap-2 rounded-md border border-line-strong bg-white text-body-sb text-ink hover:bg-cloud">
              <Icon name="mapPin" size={18} />Directions
            </a>
          ) : null}
        </div>
        {data.canEdit && !logging ? <Button variant="secondary" size="sm" onClick={() => { setNotice(''); setEditing(true); }}>Edit details</Button> : null}
      </Card>

      {logging ? (
        <LogForm key={logging} kind={logging} lead={lead} onCancel={() => setLogging(null)}
          onLogged={(r, msg) => { setData({ lead: r.lead, activities: [r.activity, ...activities] }); setLogging(null); setNotice(msg); window.scrollTo({ top: 0 }); }} />
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          <Button size="lg" variant={lead.action === 'visit' ? 'primary' : 'secondary'} onClick={() => { setNotice(''); setLogging('visit'); }}>
            <Icon name="mapPin" size={18} />Log visit
          </Button>
          <Button size="lg" variant={lead.action === 'call' ? 'primary' : 'secondary'} onClick={() => { setNotice(''); setLogging('call'); }}>
            <Icon name="call" size={18} />Log call
          </Button>
        </div>
      )}

      <Card>
        <h2 className="font-display text-h4">History</h2>
        <LeadActivityList activities={activities} />
      </Card>
    </div>
  );
}

type Logged = { lead: Lead; activity: LeadDetail['activities'][number]; msg: string };

/**
 * How the visit or call went. A visit finds the phone's location as soon as the form opens and can't be sent
 * without it; a photo is optional.
 */
function LogForm({ kind, lead, onCancel, onLogged }: { kind: ActivityKind; lead: Lead; onCancel: () => void; onLogged: (r: Logged, msg: string) => void }) {
  const [outcome, setOutcome] = useState<ActivityOutcome | ''>('');
  const [note, setNote] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [fix, setFix] = useState<Fix | null>(null);
  const [gps, setGps] = useState<'idle' | 'finding' | 'error'>('idle');
  const [gpsError, setGpsError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const findMe = () => {
    setGps('finding');
    setGpsError('');
    locate().then((f) => { setFix(f); setGps('idle'); }, (e: Error) => { setGps('error'); setGpsError(e.message); });
  };
  // A visit looks up the location straight away, so it's ready by the time the form is filled in.
  useEffect(() => {
    if (kind !== 'visit') return;
    let current = true;
    locate().then((f) => { if (current) setFix(f); }, (e: Error) => { if (current) { setGps('error'); setGpsError(e.message); } });
    return () => { current = false; };
  }, [kind]);
  const finding = kind === 'visit' && !fix && gps !== 'error';

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!outcome) { setError('Pick how it went'); return; }
    if (outcome === 'follow_up' && !followUp) { setError('Pick a follow-up date'); return; }
    if (kind === 'visit' && !fix) { setError('Your location is needed to log a visit'); return; }
    setBusy(true);
    setError('');
    try {
      let photoUrl: string | undefined;
      if (photo) {
        const form = new FormData();
        form.append('file', await shrinkPhoto(photo));
        photoUrl = (await api<{ publicUrl: string }>('/scout/upload', { method: 'POST', body: form })).publicUrl;
      }
      const body: ActivityInput = {
        kind, outcome,
        ...(note.trim() && { note: note.trim() }),
        ...(outcome === 'follow_up' && { followUpAt: istMorning(followUp) }),
        ...(fix && { lat: fix.lat, lng: fix.lng, accuracyM: fix.accuracyM }),
        ...(photoUrl && { photoUrl }),
      };
      const r = await api<Logged>(`/scout/leads/${lead._id}/activity`, { method: 'POST', body });
      onLogged(r, r.msg);
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  return (
    <Card>
      <form onSubmit={submit} className="space-y-4">
        <h2 className="font-display text-h4">{kind === 'visit' ? 'Log visit' : 'Log call'}</h2>

        {kind === 'visit' ? (
          <div className="rounded-md bg-cloud px-3 py-2.5 text-small" aria-live="polite">
            {fix ? (
              <p className="flex items-center gap-2 text-success-ink"><Icon name="mapPin" size={16} />Location found (±{formatDistance(fix.accuracyM)})</p>
            ) : finding ? (
              <p className="text-ink-muted">Finding your location…</p>
            ) : (
              <div className="space-y-2">
                <p className="text-danger-ink">{gpsError}</p>
                <Button size="sm" variant="secondary" onClick={findMe}>Try again</Button>
              </div>
            )}
          </div>
        ) : null}

        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-small-sb text-ink">How did it go?</legend>
          {OUTCOMES.map((o) => (
            <label key={o.value} className={`flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5 ${outcome === o.value ? 'border-violet bg-violet-tint/40' : 'border-line'}`}>
              <input type="radio" name="outcome" value={o.value} checked={outcome === o.value} onChange={() => setOutcome(o.value)} className="mt-1 h-4 w-4 accent-violet" />
              <span><span className="block text-body-sb">{o.label}</span><span className="block text-small text-ink-muted">{o.hint}</span></span>
            </label>
          ))}
        </fieldset>

        {outcome === 'follow_up' ? <Field label="Follow up on" type="date" required min={istToday()} value={followUp} onChange={(e) => setFollowUp(e.target.value)} /> : null}
        <Field label="Note (optional)" area maxLength={1000} placeholder="Who you met, what they said…" value={note} onChange={(e) => setNote(e.target.value)} />

        {kind === 'visit' ? (
          <div>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" aria-label="Photo"
              onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
            {photo ? (
              <p className="flex items-center gap-3 text-small">
                <Icon name="camera" size={16} />Photo added
                <button type="button" className="text-small-sb text-violet-pressed" onClick={() => { setPhoto(null); if (fileRef.current) fileRef.current.value = ''; }}>Remove</button>
              </p>
            ) : (
              <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}><Icon name="camera" size={16} />Add photo (optional)</Button>
            )}
          </div>
        ) : null}

        {error ? <p role="alert" className="text-danger-ink">{error}</p> : null}
        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="secondary" size="lg" disabled={busy} onClick={onCancel}>Cancel</Button>
          <Button type="submit" size="lg" loading={busy} disabled={finding}>Save</Button>
        </div>
      </form>
    </Card>
  );
}
