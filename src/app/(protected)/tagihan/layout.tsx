import React from 'react';
import { PinStepUpGuard } from '@/components/security/PinStepUpGuard';

export default function TagihanLayout({ children }: { children: React.ReactNode }) {
  return <PinStepUpGuard sectionLabel="tagihan dan pembayaran">{children}</PinStepUpGuard>;
}
