import { Card, Pill } from '@/components/ui';
import { onTimeTone } from '@/lib/tracker';
import type { DeliveryStats } from '@/lib/types';

/**
 * A creator's on-time record from their work trackers. Internal: Tazmify uses it
 * to spot creators who need support; brands and creators never see it.
 */
export function DeliveryCard({ stats, title = 'Delivery record' }: { stats: DeliveryStats | null; title?: string }) {
  const rows: [string, string | number][] = stats ? [
    ['Agreed plans', stats.plans],
    ['Steps delivered', `${stats.delivered} of ${stats.steps}`],
    ['On time', stats.onTime],
    ['Late', stats.avgDaysLate === null ? stats.late : `${stats.late} (avg ${stats.avgDaysLate} days)`],
    ['Late and still owed', stats.overdueNow],
    ['New dates agreed', stats.moved],
  ] : [];
  return (
    <Card>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-h4">{title}</h2>
        {stats ? (
          <Pill label={stats.onTimePct === null ? 'No record yet' : `${stats.onTimePct}% on time`} tone={onTimeTone(stats)} />
        ) : null}
      </div>
      <p className="text-small text-ink-muted">From work trackers. Internal only.</p>
      {!stats ? <p className="mt-3 text-ink-muted">Loading…</p> : stats.plans === 0 ? (
        <p className="mt-3 text-ink-muted">No agreed work plans yet.</p>
      ) : (
        <dl className="mt-3 divide-y divide-line">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2.5">
              <dt className="text-ink-muted">{k}</dt>
              <dd className="tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
}
