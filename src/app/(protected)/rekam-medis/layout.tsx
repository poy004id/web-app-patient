import React from 'react';
import { PinStepUpGuard } from '@/components/security/PinStepUpGuard';

export default function RekamMedisLayout({ children }: { children: React.ReactNode }) {
  return <PinStepUpGuard sectionLabel="rekam medis">{children}</PinStepUpGuard>;
}
