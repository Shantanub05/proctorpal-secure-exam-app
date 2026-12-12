'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  FileWarning,
  Loader2,
  LogIn,
  ShieldAlert,
} from 'lucide-react';
import {
  Reveal,
  StatusIndicator,
  SurfaceCard,
} from '@/app/components/MotionPrimitives';

function DisqualifiedFallback() {
  return (
    <div className="flex-1 flex flex-col justify-center items-center px-6 py-16 bg-background gap-3">
      <Loader2 className="w-7 h-7 text-primary animate-spin" />
      <span className="text-sm text-muted">Loading session notice...</span>
    </div>
  );
}

function DisqualifiedContent() {
  const searchParams = useSearchParams();
  const reason = searchParams.get('reason');

  return (
    <div className="flex-1 flex flex-col justify-center items-center px-4 sm:px-6 py-12 sm:py-16 bg-background">
      <Reveal immediate className="w-full max-w-lg">
        <SurfaceCard className="p-6 sm:p-8 border-danger-border space-y-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-danger-tint border border-danger-border flex items-center justify-center text-danger">
              <ShieldAlert className="w-7 h-7" />
            </div>

            <StatusIndicator label="Session Terminated" tone="danger" />

            <h1 className="text-2xl font-bold text-foreground tracking-tight">
              Exam Session Disqualified
            </h1>

            <p className="text-sm text-muted leading-relaxed">
              Your assessment session has been terminated due to an academic
              integrity policy violation detected during proctored monitoring.
            </p>
          </div>

          {reason && (
            <div className="p-4 rounded-xl bg-danger-tint border border-danger-border space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-danger">
                <FileWarning className="w-3.5 h-3.5 shrink-0" />
                <span>Recorded Reason</span>
              </div>
              <p className="text-sm text-foreground font-medium leading-relaxed">
                {reason}
              </p>
            </div>
          )}

          <div className="p-4 rounded-xl bg-surface-subtle border border-border text-xs text-muted leading-relaxed">
            If you believe this termination occurred in error or due to a
            hardware interruption, please contact your exam administrator or
            course instructor with your account email for review.
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <Link
              href="/candidate/dashboard"
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-white border border-primary hover:bg-primary-hover text-sm font-semibold transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to Dashboard</span>
            </Link>

            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-surface text-foreground border border-border hover:border-border-strong hover:bg-surface-subtle text-sm font-semibold transition-colors"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In</span>
            </Link>
          </div>
        </SurfaceCard>
      </Reveal>
    </div>
  );
}

export default function DisqualifiedPage() {
  return (
    <Suspense fallback={<DisqualifiedFallback />}>
      <DisqualifiedContent />
    </Suspense>
  );
}
