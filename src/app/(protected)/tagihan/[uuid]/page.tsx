'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { BillingDetailPanel } from '@/components/billing/BillingDetailPanel';

function TagihanDetailContent() {
  const params = useParams<{ uuid: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();

  const uuid = decodeURIComponent(params.uuid || '');
  const type = searchParams.get('type') === 'qris' ? 'qris' : 'va';

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link
        href="/tagihan"
        className="no-print inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Kembali ke Daftar Tagihan</span>
      </Link>

      <BillingDetailPanel
        uuid={uuid}
        type={type}
        onSwitchUuid={(newUuid) =>
          router.replace(`/tagihan/${encodeURIComponent(newUuid)}?type=${type}`)
        }
      />
    </div>
  );
}

export default function TagihanDetailPage() {
  return (
    <Suspense>
      <TagihanDetailContent />
    </Suspense>
  );
}
