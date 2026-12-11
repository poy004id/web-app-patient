import React from 'react';
import { AuthSplitLayout } from '@/components/auth/AuthSplitLayout';

export default function AuthGroupLayout({ children }: { children: React.ReactNode }) {
  return <AuthSplitLayout>{children}</AuthSplitLayout>;
}
