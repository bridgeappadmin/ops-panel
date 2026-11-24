import { Pill, type PillTone } from '@/components/ui';
import type { CampaignStatus, JobStatus } from '@/lib/types';

const TONE: Record<CampaignStatus | JobStatus, PillTone> = {
  draft: 'neutral', active: 'success', closed: 'warning', completed: 'success',
  hired: 'neutral', in_progress: 'success', completion_pending: 'warning', cancelled: 'neutral',
};

/** "in_progress" shows as "In progress". `applicationsClosed`: still active, but hidden from creators. */
export function CampaignStatusPill({ status, applicationsClosed }: { status: CampaignStatus | JobStatus; applicationsClosed?: boolean }) {
  const text = status.replace(/_/g, ' ');
  const pill = <Pill label={text.charAt(0).toUpperCase() + text.slice(1)} tone={TONE[status]} />;
  if (!applicationsClosed) return pill;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5" title="Its applications-close date has passed, so creators no longer see it">
      {pill}
      <Pill label="Applications closed" tone="warning" />
    </span>
  );
}
