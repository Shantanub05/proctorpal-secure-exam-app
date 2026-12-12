'use client';

import React from 'react';
import { MotionConfig } from 'framer-motion';
import { AuthProvider } from '../AuthContext';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>{children}</AuthProvider>
    </MotionConfig>
  );
}
