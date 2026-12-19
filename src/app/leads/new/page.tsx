'use client';

import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { LeadForm, useActiveScouts } from '@/components/LeadForm';
import { api } from '@/lib/api';
import type { LeadDetail } from '@/lib/types';

export default function NewLeadPage() {
  return (
    <AppShell title="Add lead" description="A brand or place for the field team to visit or call.">
      <NewLead />
    </AppShell>
  );
}

function NewLead() {
  const router = useRouter();
  const scouts = useActiveScouts();
  return (
    <LeadForm
      scouts={scouts}
      submitLabel="Add lead"
      onCancel={() => router.push('/leads')}
      onSubmit={async (body) => {
        const { lead } = await api<Pick<LeadDetail, 'lead'>>('/admin/scout-leads', { method: 'POST', body });
        router.push(`/leads/${lead._id}`);
      }}
    />
  );
}
