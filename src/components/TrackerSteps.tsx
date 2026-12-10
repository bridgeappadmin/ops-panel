import { Pill } from '@/components/ui';
import { formatDay, formatIstDateTime } from '@/lib/format';
import { daysLeftText, stepPill } from '@/lib/tracker';
import type { TrackerView } from '@/lib/types';

const DOT = { done: 'bg-success', late: 'bg-danger', live: 'bg-violet', idle: 'bg-line-strong' } as const;

/** A tracker's steps, read-only: due date, status, delivery, the brand's comment and any request for a new date. */
export function TrackerSteps({ tracker }: { tracker: TrackerView }) {
  const agreed = tracker.approvedAt !== null;
  return (
    <ol>
      {tracker.milestones.map((m, i) => {
        const dot = m.status === 'approved' ? 'done' : agreed && tracker.status === 'active' && m.health === 'overdue' ? 'late' : m.status === 'upcoming' ? 'idle' : 'live';
        const pill = stepPill(m.status);
        const ext = m.extensionRequest;
        return (
          <li key={m._id} className="flex gap-3.5 pb-6 last:pb-0">
            <span aria-hidden className="flex flex-col items-center">
              <span className={`mt-1.5 size-2.5 rounded-pill ${DOT[dot]}`} />
              {i < tracker.milestones.length - 1 ? <span className="mt-1 w-0.5 flex-1 bg-line" /> : null}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <p className="text-body-sb">{m.title}</p>
                <p className="text-small tabular-nums">
                  Due {formatDay(m.dueDay)}
                  {m.originalDueDay !== m.dueDay ? <span className="text-ink-muted"> (agreed {formatDay(m.originalDueDay)})</span> : null}
                </p>
              </div>
              {m.description ? <p className="mt-0.5 text-small text-ink-muted">{m.description}</p> : null}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {agreed ? <Pill label={pill.label} tone={pill.tone} /> : null}
                {agreed && dot === 'late' ? <Pill label={daysLeftText(m.daysLeft)} tone="danger" /> : null}
                {m.beyondCampaignEnd ? <Pill label="After campaign end" tone="warning" /> : null}
                {ext?.status === 'pending' ? <Pill label={`Asked to move to ${formatDay(ext.proposedDay)}`} tone="warning" /> : null}
              </div>
              {ext && ext.status !== 'withdrawn' ? (
                <p className="mt-2 text-small break-words text-ink-muted">
                  New date {ext.status === 'pending' ? 'requested' : ext.status}: {formatDay(ext.previousDueDay)} → {formatDay(ext.proposedDay)}. “{ext.reason}”
                  {ext.responseNote ? ` Brand: “${ext.responseNote}”` : ''}
                </p>
              ) : null}
              {m.brandComment && m.status === 'changes_requested' ? (
                <p className="mt-2 text-small break-words">Brand asked for changes: “{m.brandComment}”</p>
              ) : null}
              {m.submission ? (
                <div className="mt-2 rounded-md bg-field px-3 py-2 text-small">
                  <p className="text-ink-muted">Delivered {formatIstDateTime(m.submission.submittedAt)}</p>
                  {m.submission.note ? <p className="mt-1 break-words whitespace-pre-wrap">{m.submission.note}</p> : null}
                  {m.submission.links.map((url) => (
                    <a key={url} href={url} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 block truncate font-medium text-violet-pressed hover:underline">{url}</a>
                  ))}
                </div>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
