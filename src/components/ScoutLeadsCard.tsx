'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Card, Field, Skeleton, Stats } from '@/components/ui';
import { api } from '@/lib/api';
import { formatMinutes } from '@/lib/attendance';
import { currentIstMonth } from '@/lib/format';
import { OUTCOMES } from '@/lib/leads';
import type { LeadStatus, ScoutPerformance } from '@/lib/types';

/** A scout's field work in a month, and their lead list now, with links to both in full. Admin only. */
export function ScoutLeadsCard({ scoutId }: { scoutId: string }) {
  const [month, setMonth] = useState(currentIstMonth);
  const [perf, setPerf] = useState<ScoutPerformance | null>(null);
  const [counts, setCounts] = useState<Partial<Record<LeadStatus, number>> | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    api<{ counts: Partial<Record<LeadStatus, number>> }>(`/admin/scouts/${scoutId}/lead-counts`)
      .then((r) => { if (current) setCounts(r.counts); }, (e: Error) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [scoutId]);

  useEffect(() => {
    let current = true;
    api<ScoutPerformance>(`/admin/scouts/${scoutId}/performance?month=${month}`)
      .then((r) => { if (current) setPerf(r); }, (e: Error) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [scoutId, month]);

  const n = (s: LeadStatus) => counts?.[s] ?? 0;
  const shown = perf?.month === month ? perf : null;
  const outcomes = shown ? OUTCOMES.filter((o) => shown.outcomes[o.value]) : [];
  return (
    <section className="space-y-3" aria-labelledby="scout-work">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="scout-work" className="font-display text-h4">Field work</h2>
        <Field label="Field work month" type="month" value={month} max={currentIstMonth()} className="w-full sm:w-52"
          onChange={(e) => { if (e.target.value) setMonth(e.target.value); }} />
      </div>
      {error ? <Card><p role="alert" className="text-danger-ink">{error}</p></Card> : null}
      {shown ? (
        <Stats items={[
          { label: 'Days worked', value: shown.daysWorked },
          { label: 'Hours', value: formatMinutes(shown.totalMinutes) },
          { label: 'Visits', value: shown.visits, testId: 'perf-visits' },
          { label: 'Calls', value: shown.calls },
          { label: 'Converted', value: shown.converted, testId: 'perf-converted' },
        ]} />
      ) : error ? null : <Skeleton className="h-24 w-full" />}
      {outcomes.length ? (
        <p className="text-small text-ink-muted">How visits and calls went: {outcomes.map((o) => `${o.label} ${shown?.outcomes[o.value]}`).join(' · ')}</p>
      ) : null}

      <div className="flex flex-wrap items-end justify-between gap-3 pt-2">
        <h3 className="text-body-sb">Their leads now</h3>
        <span className="flex gap-4">
          <Link href="/attendance" className="text-small-sb text-violet-pressed hover:underline">Today&apos;s activity</Link>
          <Link href={`/leads?scout=${scoutId}`} className="text-small-sb text-violet-pressed hover:underline">See their leads</Link>
        </span>
      </div>
      {counts === null || !shown ? (error ? null : <Skeleton className="h-24 w-full" />) : (
        <Stats items={[
          { label: 'To do', value: n('new') + n('in_progress') },
          { label: 'Follow-up', value: n('follow_up') },
          { label: 'Follow-ups overdue', value: shown.overdueFollowUps, testId: 'perf-overdue' },
          { label: 'Converted (all time)', value: n('converted') },
          { label: 'Not interested', value: n('not_interested') },
        ]} />
      )}
    </section>
  );
}
