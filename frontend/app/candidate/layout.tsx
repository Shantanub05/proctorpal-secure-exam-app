'use client';

import React, { useEffect } from 'react';
import { useAuth } from '../AuthContext';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, Loader2, User } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';

export default function CandidateLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isLoading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const isActiveExamRoute =
    Boolean(pathname) &&
    pathname.startsWith('/candidate/exam/') &&
    !pathname.startsWith('/candidate/exam/setup') &&
    !pathname.startsWith('/candidate/exam/disqualified');

  useEffect(() => {
    if (!isLoading && (!user || user.role !== 'CANDIDATE')) {
      router.push('/login');
    }
  }, [user, isLoading, router]);

  if (isLoading || !user || user.role !== 'CANDIDATE') {
    return (
      <div className="flex-grow flex flex-col justify-center items-center min-h-screen bg-background text-foreground">
        <Loader2 className="w-7 h-7 text-primary animate-spin" />
        <span className="text-muted text-sm font-medium mt-3">
          Authorizing candidate session...
        </span>
      </div>
    );
  }

  return (
    <div className="flex-grow flex flex-col min-h-screen bg-background text-foreground font-sans">
      <header className="w-full border-b border-border bg-surface/95 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4 min-w-0">
          <div className="min-w-0 shrink-0">
            <span className="sm:hidden inline-flex">
              <BrandMark
                href={isActiveExamRoute ? null : '/candidate/dashboard'}
                size="sm"
              />
            </span>
            <span className="hidden sm:inline-flex">
              <BrandMark
                href={isActiveExamRoute ? null : '/candidate/dashboard'}
                size="md"
                badge="Candidate"
              />
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            <div className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-full bg-surface-subtle border border-border text-xs sm:text-sm min-w-0">
              <User className="w-3.5 h-3.5 text-primary shrink-0" />
              <span className="text-foreground font-medium truncate max-w-[100px] sm:max-w-[220px]">
                {user.fullName}
              </span>
            </div>

            {!isActiveExamRoute && (
              <button
                type="button"
                onClick={logout}
                aria-label="Logout"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-sm font-medium text-muted hover:text-danger hover:bg-danger-tint transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col">{children}</main>
    </div>
  );
}
