import { Icon, Pill } from '@/components/ui';
import { formatDay, formatIstDateTime } from '@/lib/format';
import { FAR_M, formatDistance, istDayOf, OUTCOME_LABEL, pointMapsUrl } from '@/lib/leads';
import type { LeadActivity } from '@/lib/types';

/** Visits and calls on a lead, newest first: who, how it went, the note, and for a visit where it was logged. */
export function LeadActivityList({ activities, showScout = true }: { activities: LeadActivity[]; showScout?: boolean }) {
  if (!activities.length) return <p className="py-6 text-center text-ink-muted">No visits or calls yet.</p>;
  return (
    <ol className="divide-y divide-line">
      {activities.map((a) => {
        const far = a.distanceM != null && a.distanceM > FAR_M;
        return (
          <li key={a._id} className="flex gap-3 py-4">
            <span aria-hidden className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-pill bg-violet-tint text-violet-pressed">
              <Icon name={a.kind === 'visit' ? 'mapPin' : 'call'} size={16} />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-body-sb">{a.kind === 'visit' ? 'Visit' : 'Call'}: {OUTCOME_LABEL[a.outcome]}</span>
                {a.followUpAt ? <Pill label={`Follow up ${formatDay(istDayOf(a.followUpAt))}`} tone="warning" /> : null}
              </p>
              <p className="text-small text-ink-muted">{[showScout ? a.scout?.name : null, formatIstDateTime(a.createdAt)].filter(Boolean).join(' · ')}</p>
              {a.note ? <p className="whitespace-pre-line text-body">{a.note}</p> : null}
              {a.lat != null && a.lng != null ? (
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small">
                  {a.distanceM != null ? (
                    <span className={far ? 'text-danger-ink' : 'text-ink-muted'}>
                      {far ? 'Logged ' : ''}{formatDistance(a.distanceM)} from the pin{far ? ', check this visit' : ''}
                    </span>
                  ) : <span className="text-ink-muted">Location saved</span>}
                  {a.accuracyM != null ? <span className="text-ink-muted">GPS ±{formatDistance(a.accuracyM)}</span> : null}
                  <a href={pointMapsUrl(a.lat, a.lng)} target="_blank" rel="noopener noreferrer" className="text-small-sb text-violet-pressed hover:underline">See where</a>
                </p>
              ) : null}
              {a.photoUrl ? (
                <a href={a.photoUrl} target="_blank" rel="noopener noreferrer" className="inline-block pt-1">
                  {/* eslint-disable-next-line @next/next/no-img-element -- an uploaded photo on the public bucket, shown as is */}
                  <img src={a.photoUrl} alt={`Photo from the visit, ${formatIstDateTime(a.createdAt)}`} className="h-24 w-32 rounded-md border border-line object-cover" />
                </a>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
