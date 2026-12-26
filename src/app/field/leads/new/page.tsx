'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FieldShell } from '@/components/FieldShell';
import { LeadForm } from '@/components/LeadForm';
import { api } from '@/lib/api';
import type { AddedLead } from '@/lib/types';

export default function NewFieldLeadPage() {
  return <FieldShell title="Add lead"><NewLead /></FieldShell>;
}

/** A place the scout found, added to their own list. One already on the list is pointed at instead. */
function NewLead() {
  const router = useRouter();
  const [duplicate, setDuplicate] = useState<AddedLead['duplicate']>(null);
  return (
    <div className="space-y-4">
      <LeadForm
        field
        submitLabel="Add lead"
        onCancel={() => router.push('/field/leads')}
        onSubmit={async (body) => {
          setDuplicate(null);
          const r = await api<AddedLead>('/scout/leads', { method: 'POST', body });
          if (r.lead) router.push(`/field/leads/${r.lead._id}`);
          else setDuplicate(r.duplicate);
        }}
      />
      {duplicate ? (
        <p role="alert" className="rounded-md bg-warning/14 px-3 py-2.5 text-body">
          This is already on your list: <Link href={`/field/leads/${duplicate._id}`} className="text-body-sb text-violet-pressed hover:underline">{duplicate.name}</Link>
        </p>
      ) : null}
    </div>
  );
}
