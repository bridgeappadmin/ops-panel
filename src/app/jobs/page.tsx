'use client';

import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { CampaignStatusPill } from '@/components/CampaignStatusPill';
import { ListPage } from '@/components/ListPage';
import { Pill } from '@/components/ui';
import { formatIstDateTime } from '@/lib/format';
import { healthPill, planPill, trackerNote } from '@/lib/tracker';
import type { JobRow, JobStatus } from '@/lib/types';

// 'delayed' isn't a job status: the server lists jobs whose work tracker has a step past due.
const FILTERS: { label: string; value: '' | JobStatus | 'delayed' }[] = [
  { label: 'All', value: '' }, { label: 'Hired', value: 'hired' }, { label: 'In progress', value: 'in_progress' },
  { label: 'Completion pending', value: 'completion_pending' }, { label: 'Completed', value: 'completed' }, { label: 'Cancelled', value: 'cancelled' },
  { label: 'Delayed', value: 'delayed' },
];
const link = (href: string, text: string) => <Link href={href} className="font-medium text-violet-pressed hover:underline">{text}</Link>;

/** The plan's state (or its health once agreed), its progress, and what's holding it up. */
function TrackerCell({ row }: { row: JobRow }) {
  const t = row.tracker;
  if (!t) return <span className="text-ink-muted">No plan</span>;
  const pill = (t.status === 'active' || t.status === 'completed' ? healthPill(t.health) : null) ?? planPill(t.status);
  return (
    <span className="flex flex-col gap-1">
      <span className="flex items-center gap-2">
        <Pill label={pill.label} tone={pill.tone} />
        {(t.status === 'active' || t.status === 'completed') ? <span className="text-small tabular-nums">{t.progressPct}%</span> : null}
      </span>
      <span className="text-caption text-ink-muted">{trackerNote(t)}</span>
    </span>
  );
}

function JobsTable() {
  return (
    <ListPage<JobRow>
      path="/admin/jobs"
      hideSearch
      filters={FILTERS}
      // The first column (the date) is the row's link, to the job and its work tracker.
      rowHref={(r) => `/jobs/${r._id}`}
      columns={[
        { header: 'Created', cell: (r) => <span className="whitespace-nowrap">{formatIstDateTime(r.createdAt)}</span> },
        { header: 'Campaign', cell: (r) => (r.campaign ? link(`/campaigns/${r.campaign._id}`, r.campaign.title) : 'Deleted campaign') },
        { header: 'Creator', cell: (r) => (r.creator ? link(`/creators/${r.creator._id}`, r.creator.name) : 'Deleted account') },
        { header: 'Brand', cell: (r) => (r.brand ? link(`/brands/${r.brand._id}`, r.brand.name) : 'Deleted account') },
        { header: 'Status', cell: (r) => <CampaignStatusPill status={r.status} /> },
        { header: 'Work tracker', cell: (r) => <TrackerCell row={r} /> },
      ]}
    />
  );
}

export default function JobsPage() {
  return <AppShell title="Jobs" description="Creators hired onto campaigns, where each job stands, and how its work plan is going."><JobsTable /></AppShell>;
}
