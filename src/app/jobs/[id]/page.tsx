'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { CampaignStatusPill } from '@/components/CampaignStatusPill';
import { DeliveryCard } from '@/components/DeliveryCard';
import { TrackerSteps } from '@/components/TrackerSteps';
import { Card, Pill, Skeleton, Stats } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDay, formatIstDateTime } from '@/lib/format';
import { activityLabel, healthPill, planPill } from '@/lib/tracker';
import type { JobDetail } from '@/lib/types';

export default function JobPage() {
  return <AppShell title="Job" hideTitle><Job /></AppShell>;
}

const HISTORY_PREVIEW = 12;

/** One job and its work tracker, read-only: for disputes and support tickets about missed dates. */
function Job() {
  const { id } = useParams<{ id: string }>();
  const [detail, setDetail] = useState<JobDetail | null>(null);
  const [error, setError] = useState('');
  const [allHistory, setAllHistory] = useState(false);

  useEffect(() => {
    api<JobDetail>(`/admin/jobs/${id}`).then((d) => { setDetail(d); setError(''); }, (e: Error) => setError(e.message));
  }, [id]);

  if (error && !detail) return <p role="alert" className="text-danger-ink">{error}</p>;
  if (!detail) return <Skeleton className="h-40 w-full" />;
  const { job, tracker, creatorDelivery } = detail;
  const agreed = tracker?.status === 'active' || tracker?.status === 'completed';
  const pill = tracker ? ((agreed ? healthPill(tracker.health) : null) ?? planPill(tracker.status)) : null;
  const steps = tracker?.milestones ?? [];
  const history = tracker ? (allHistory ? tracker.activity : tracker.activity.slice(0, HISTORY_PREVIEW)) : [];

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="font-display text-h1">{job.campaign?.title ?? 'Deleted campaign'}</h1>
          <CampaignStatusPill status={job.status} />
        </div>
        <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-small text-ink-muted">
          {job.creator ? <Link href={`/creators/${job.creator._id}`} className="font-semibold text-violet-pressed hover:underline">{job.creator.name}</Link> : <span>Deleted creator</span>}
          <span>for</span>
          {job.brand ? <Link href={`/brands/${job.brand._id}`} className="font-semibold text-violet-pressed hover:underline">{job.brand.name}</Link> : <span>Deleted brand</span>}
          {job.campaign ? <Link href={`/campaigns/${job.campaign._id}`} className="hover:underline">View campaign</Link> : null}
          <span>Hired {formatIstDateTime(job.createdAt)}</span>
          {job.completedAt ? <span>Completed {formatIstDateTime(job.completedAt)}</span> : null}
          {job.cancelledAt ? <span>Cancelled by the {job.cancelledBy ?? 'unknown'} {formatIstDateTime(job.cancelledAt)}</span> : null}
        </p>
        {job.cancellationReason ? <p className="mt-3 break-words">Reason: {job.cancellationReason}</p> : null}
      </Card>

      {tracker ? (
        <Stats items={[
          { label: 'Progress', value: `${tracker.progressPct}%`, testId: 'progress' },
          { label: 'Steps approved', value: `${steps.filter((m) => m.status === 'approved').length} of ${steps.length}` },
          { label: 'Late now', value: agreed ? steps.filter((m) => m.health === 'overdue').length : '–' },
          { label: 'Dates moved', value: steps.filter((m) => m.originalDueDay !== m.dueDay).length },
        ]} />
      ) : null}

      <div className="grid items-start gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-h4">Work tracker</h2>
              {pill ? <Pill label={pill.label} tone={pill.tone} /> : null}
            </div>
            {!tracker ? (
              <p className="mt-3 text-ink-muted">The creator hasn&apos;t made a work plan for this job.</p>
            ) : (
              <>
                <p className="text-small text-ink-muted">
                  {tracker.approvedAt ? `Agreed ${formatIstDateTime(tracker.approvedAt)}` : 'Not agreed by the brand yet'}
                  {tracker.campaignEndDay ? ` · Campaign ends ${formatDay(tracker.campaignEndDay)}` : ''}
                </p>
                {tracker.brandFeedback && tracker.status === 'changes_requested' ? (
                  <p className="mt-3 rounded-md bg-warning-tint px-3 py-2 text-small break-words text-warning-ink">Brand asked for plan changes: “{tracker.brandFeedback}”</p>
                ) : null}
                <div className="mt-5"><TrackerSteps tracker={tracker} /></div>
              </>
            )}
          </Card>
        </div>
        <div className="space-y-6">
          <DeliveryCard stats={creatorDelivery} title="Creator's delivery record" />
          {tracker ? (
            <Card>
              <h2 className="font-display text-h4">Tracker history</h2>
              <p className="text-small text-ink-muted">What the creator and brand did, newest first</p>
              {history.length === 0 ? <p className="mt-4 text-ink-muted">Nothing yet.</p> : (
                <ol className="mt-4 space-y-3">
                  {history.map((a, i) => (
                    <li key={`${a.at}-${i}`}>
                      <p className="text-body-sb">{activityLabel(a)}</p>
                      {a.note ? <p className="text-small break-words text-ink-muted">“{a.note}”</p> : null}
                      <p className="text-caption text-ink-muted">{formatIstDateTime(a.at)}</p>
                    </li>
                  ))}
                </ol>
              )}
              {tracker.activity.length > HISTORY_PREVIEW ? (
                <button type="button" className="mt-4 text-small font-medium text-violet-pressed hover:underline" onClick={() => setAllHistory((v) => !v)}>
                  {allHistory ? 'Show less' : `Show all ${tracker.activity.length}`}
                </button>
              ) : null}
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
