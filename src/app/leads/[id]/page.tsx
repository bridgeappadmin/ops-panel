'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { LeadActivityList } from '@/components/LeadActivityList';
import { LeadForm, SELECT, useActiveScouts } from '@/components/LeadForm';
import { VenueSearch } from '@/components/VenueSearch';
import { Button, Card, Field, Icon, Pill, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDay, formatIstDateTime } from '@/lib/format';
import { ACTION_LABEL, istDayOf, istMorning, istToday, leadMapsUrl, STATUS_LABEL, STATUS_TONE, STATUSES, telHref } from '@/lib/leads';
import type { Lead, LeadDetail, LeadInput, LeadStatus } from '@/lib/types';

export default function LeadPage() {
  return <AppShell title="Lead" hideTitle><LeadView /></AppShell>;
}

function LeadView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const scouts = useActiveScouts();
  const [data, setData] = useState<LeadDetail | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    let current = true;
    api<LeadDetail>(`/admin/scout-leads/${id}`).then((r) => { if (current) { setData(r); setError(''); } }, (e: Error) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [id]);

  const reload = async () => setData(await api<LeadDetail>(`/admin/scout-leads/${id}`));

  async function run(action: () => Promise<{ msg: string }>) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { msg } = await action();
      await reload();
      setNotice(msg);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  const patch = (body: LeadInput) => run(() => api<{ msg: string }>(`/admin/scout-leads/${id}`, { method: 'PATCH', body }));
  const assign = (scoutId: string | null) => run(() => api<{ msg: string }>('/admin/scout-leads/assign', { method: 'POST', body: { leadIds: [id], scoutId } }));

  async function remove() {
    setBusy(true);
    setError('');
    try {
      await api(`/admin/scout-leads/${id}`, { method: 'DELETE' });
      router.push('/leads');
    } catch (e) { setError((e as Error).message); setConfirmDelete(false); } finally { setBusy(false); }
  }

  if (error && !data) return <p role="alert" className="text-danger-ink">{error}</p>;
  if (!data) return <Skeleton className="h-40 w-full" />;
  const { lead, activities } = data;

  if (editing) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-h2">Edit {lead.name}</h1>
        <LeadForm lead={lead} submitLabel="Save" onCancel={() => setEditing(false)}
          onSubmit={async (body) => {
            const { msg } = await api<{ msg: string }>(`/admin/scout-leads/${id}`, { method: 'PATCH', body });
            await reload();
            setEditing(false);
            setNotice(msg);
          }} />
      </div>
    );
  }

  const maps = leadMapsUrl(lead);
  return (
    <div className="space-y-6">
      <Link href="/leads" className="inline-flex items-center gap-1.5 text-small-sb text-ink-muted hover:text-ink">← All leads</Link>
      {error ? <p role="alert" className="text-danger-ink">{error}</p> : null}
      {notice ? <p role="status" className="text-success-ink">{notice}</p> : null}

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-h2">{lead.name}</h1>
              <Pill label={STATUS_LABEL[lead.status]} tone={STATUS_TONE[lead.status]} />
              {lead.priority === 'high' ? <Pill label="High priority" tone="danger" /> : null}
            </div>
            <p className="text-body-md text-ink-muted">
              {ACTION_LABEL[lead.action]} · {lead.kind === 'location' ? 'Place' : 'Brand'}
              {lead.dueDate ? ` · Do by ${formatDay(istDayOf(lead.dueDate))}` : ''}
              {lead.status === 'follow_up' && lead.followUpAt ? ` · Follow up ${formatDay(istDayOf(lead.followUpAt))}` : ''}
            </p>
            <p className="flex flex-wrap gap-x-5 gap-y-1 text-small text-ink-muted">
              {lead.contactName ? <span className="inline-flex items-center gap-1.5"><Icon name="user" size={14} />{lead.contactName}</span> : null}
              {lead.phone ? <a href={telHref(lead.phone)} className="inline-flex items-center gap-1.5 hover:text-ink"><Icon name="call" size={14} />{lead.phone}</a> : null}
              {lead.email ? <span className="inline-flex items-center gap-1.5"><Icon name="mail" size={14} />{lead.email}</span> : null}
              {[lead.address, lead.area, lead.city].some(Boolean) ? (
                <span className="inline-flex items-center gap-1.5"><Icon name="mapPin" size={14} />{[lead.address, lead.area, lead.city].filter(Boolean).join(', ')}</span>
              ) : null}
            </p>
            {maps ? <a href={maps} target="_blank" rel="noopener noreferrer" className="inline-block text-small-sb text-violet-pressed hover:underline">{lead.lat != null ? 'Open pin in Google Maps' : 'Search the address in Google Maps'}</a> : null}
            {lead.notes ? <p className="whitespace-pre-line rounded-md bg-cloud px-3 py-2 text-body">{lead.notes}</p> : null}
            {lead.convertedAt ? (
              <p data-testid="converted" className="text-small text-success-ink">
                Converted {formatIstDateTime(lead.convertedAt)}{lead.convertedBy ? `, ${CONVERTED_BY[lead.convertedBy]}` : ''}
              </p>
            ) : null}
            <p className="text-caption text-ink-muted">Added {formatIstDateTime(lead.createdAt)}{lead.source === 'import' ? ' from a file' : lead.source === 'scout' ? ` by ${lead.addedBy?.name ?? 'a scout'} (scout)` : ''}</p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="secondary" size="sm" onClick={() => { setNotice(''); setEditing(true); }}>Edit</Button>
            {lead.activityCount === 0 ? <Button variant="danger" size="sm" onClick={() => setConfirmDelete(true)}>Delete</Button> : null}
          </div>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <AssignCard key={lead.assignedTo?._id ?? 'none'} lead={lead} scouts={scouts} busy={busy} onAssign={assign} />
        <StatusCard key={`${lead.status}-${lead.followUpAt}`} lead={lead} busy={busy} onSave={patch} />
      </div>

      <BrandCard brand={data.brand ?? null} busy={busy}
        onLink={(brandId) => run(() => api<{ msg: string }>(`/admin/scout-leads/${id}/brand`, { method: 'POST', body: { brandId } }))} />

      <Card>
        <h2 className="font-display text-h4">Visits and calls ({activities.length})</h2>
        <LeadActivityList activities={activities} />
      </Card>

      <ConfirmDialog open={confirmDelete} title="Delete this lead?" confirmLabel="Delete" danger loading={busy}
        onClose={() => setConfirmDelete(false)} onConfirm={remove}>
        <p className="text-ink-muted">Nobody has visited or called {lead.name} yet, so nothing is lost. This can&apos;t be undone.</p>
      </ConfirmDialog>
    </div>
  );
}

const CONVERTED_BY: Record<NonNullable<Lead['convertedBy']>, string> = {
  scout: 'logged by the scout',
  admin: 'marked by an admin',
  auto: 'automatically: the brand signed up with the scout\'s code',
};

/** The Tazmify brand account this lead became. Linking marks the lead converted. */
function BrandCard({ brand, busy, onLink }: { brand: NonNullable<LeadDetail['brand']> | null; busy: boolean; onLink: (brandId: string | null) => void }) {
  return (
    <Card>
      <h2 className="font-display text-h4">Brand account</h2>
      {brand ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p>
            Signed up as <Link href={`/brands/${brand._id}`} className="text-body-sb text-violet-pressed hover:underline">{brand.name ?? 'an unnamed brand'}</Link>
            {brand.username ? <span className="text-ink-muted"> @{brand.username}</span> : null}
          </p>
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => onLink(null)}>Unlink</Button>
        </div>
      ) : (
        <div className="mt-1 space-y-3">
          <p className="text-small text-ink-muted">
            Linked on its own when the brand signs up with the scout&apos;s code and its phone, email or name matches. If it didn&apos;t, find the brand here.
          </p>
          <VenueSearch label="Find the brand" placeholder="Brand name (2+ characters)" onPick={(b) => onLink(b._id)} />
        </div>
      )}
    </Card>
  );
}

function AssignCard({ lead, scouts, busy, onAssign }: { lead: Lead; scouts: ReturnType<typeof useActiveScouts>; busy: boolean; onAssign: (id: string | null) => void }) {
  const [pick, setPick] = useState(lead.assignedTo?._id ?? '');
  return (
    <Card>
      <h2 className="font-display text-h4">Scout</h2>
      <p className="mt-1 text-small text-ink-muted">
        {lead.assignedTo
          ? <>With <Link href={`/scouts/${lead.assignedTo._id}`} className="text-ink hover:text-violet-pressed">{lead.assignedTo.name}</Link>{lead.assignedAt ? ` since ${formatIstDateTime(lead.assignedAt)}` : ''}.</>
          : 'Not assigned. Only the assigned scout sees it.'}
      </p>
      <div className="mt-4 flex flex-wrap items-end gap-2.5">
        <div className="min-w-0 flex-1">
          <label htmlFor="lead-assign" className="mb-1.5 block text-small-sb text-ink">Assign to</label>
          <select id="lead-assign" value={pick} onChange={(e) => setPick(e.target.value)} className={SELECT}>
            <option value="">Pick a scout</option>
            {(scouts ?? []).map((s) => <option key={s._id} value={s._id}>{s.name} ({s.code})</option>)}
          </select>
        </div>
        <Button loading={busy} disabled={!pick || pick === lead.assignedTo?._id} onClick={() => onAssign(pick)}>Assign</Button>
        {lead.assignedTo ? <Button variant="secondary" disabled={busy} onClick={() => onAssign(null)}>Unassign</Button> : null}
      </div>
    </Card>
  );
}

/** Set the status by hand: mark it converted, put it back, or drop it. */
function StatusCard({ lead, busy, onSave }: { lead: Lead; busy: boolean; onSave: (body: LeadInput) => void }) {
  const [status, setStatus] = useState<LeadStatus>(lead.status);
  const [followUp, setFollowUp] = useState(lead.followUpAt ? istDayOf(lead.followUpAt) : '');
  const needsDate = status === 'follow_up';
  const unchanged = status === lead.status && (!needsDate || followUp === (lead.followUpAt ? istDayOf(lead.followUpAt) : ''));
  return (
    <Card>
      <h2 className="font-display text-h4">Status</h2>
      <p className="mt-1 text-small text-ink-muted">Each visit or call sets it. Change it here to mark a sign-up by hand, or Drop a lead to take it off the scout&apos;s list.</p>
      <div className="mt-4 flex flex-wrap items-end gap-2.5">
        <div className="min-w-0 flex-1">
          <label htmlFor="lead-status" className="mb-1.5 block text-small-sb text-ink">Status</label>
          <select id="lead-status" value={status} onChange={(e) => setStatus(e.target.value as LeadStatus)} className={SELECT}>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </div>
        {needsDate ? <Field label="Follow up on" type="date" min={istToday()} value={followUp} onChange={(e) => setFollowUp(e.target.value)} /> : null}
        <Button loading={busy} disabled={unchanged || (needsDate && !followUp)}
          onClick={() => onSave({ status, ...(needsDate && { followUpAt: istMorning(followUp) }) })}>Save</Button>
      </div>
    </Card>
  );
}
