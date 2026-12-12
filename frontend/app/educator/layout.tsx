'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  BookOpen,
  FilePlus2,
  Loader2,
  LogOut,
  Menu,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../AuthContext';
import { BrandMark } from '../components/BrandMark';
import { EDITORIAL_EASE } from '../components/MotionPrimitives';

interface EducatorNavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  isActive: (pathname: string) => boolean;
}

const EDUCATOR_NAV_ITEMS: EducatorNavItem[] = [
  {
    label: 'Manage Exams',
    href: '/educator/exams',
    icon: BookOpen,
    isActive: (pathname) =>
      pathname === '/educator/exams' ||
      pathname.startsWith('/educator/proctor/'),
  },
  {
    label: 'Create Exam',
    href: '/educator/create-exam',
    icon: FilePlus2,
    isActive: (pathname) => pathname.startsWith('/educator/create-exam'),
  },
];

export default function EducatorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isLoading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname() || '/educator/exams';
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (!isLoading && (!user || user.role !== 'EDUCATOR')) {
      router.push('/login');
    }
  }, [user, isLoading, router]);

  if (isLoading || !user || user.role !== 'EDUCATOR') {
    return (
      <div className="min-h-screen flex flex-col justify-center items-center bg-background px-4">
        <div className="bg-surface border border-border rounded-xl px-6 py-5 flex items-center gap-3">
          <Loader2 className="w-5 h-5 text-primary animate-spin shrink-0" />
          <span className="text-sm font-medium text-muted">
            Verifying educator session...
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground overflow-x-hidden">
      {/* Top Institutional Header */}
      <header className="sticky top-0 z-40 w-full bg-surface/95 backdrop-blur-sm border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label={
                mobileNavOpen ? 'Close educator menu' : 'Open educator menu'
              }
              aria-expanded={mobileNavOpen}
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-border bg-surface text-foreground hover:bg-surface-subtle transition-colors cursor-pointer shrink-0"
            >
              {mobileNavOpen ? (
                <X className="w-4 h-4" />
              ) : (
                <Menu className="w-4 h-4" />
              )}
            </button>
            <BrandMark href="/educator/exams" size="md" badge="Educator" />
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-subtle border border-border">
              <User className="w-3.5 h-3.5 text-muted-subtle shrink-0" />
              <span className="text-xs font-semibold text-foreground max-w-[160px] truncate">
                {user.fullName}
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-primary-tint text-primary border border-primary/20">
                Educator
              </span>
            </div>

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold text-muted hover:text-danger hover:bg-danger-tint border border-transparent hover:border-danger-border transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        <AnimatePresence>
          {mobileNavOpen && (
            <motion.div
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: EDITORIAL_EASE }}
              className="md:hidden border-t border-border bg-surface px-4 py-3 space-y-3"
            >
              <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-surface-subtle border border-border">
                <div className="flex items-center gap-2 min-w-0">
                  <User className="w-4 h-4 text-muted-subtle shrink-0" />
                  <span className="text-xs font-semibold text-foreground truncate">
                    {user.fullName}
                  </span>
                </div>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-primary-tint text-primary border border-primary/20 shrink-0">
                  Educator
                </span>
              </div>

              <nav aria-label="Educator Mobile Navigation" className="space-y-1">
                {EDUCATOR_NAV_ITEMS.map((item) => {
                  const active = item.isActive(pathname);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileNavOpen(false)}
                      className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                        active
                          ? 'bg-primary-tint text-primary border border-primary/20'
                          : 'text-muted hover:text-foreground hover:bg-surface-subtle border border-transparent'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Main Operations Shell */}
      <div className="flex-1 flex flex-col md:flex-row max-w-7xl w-full mx-auto">
        {/* Desktop Left Sidebar */}
        <aside className="hidden md:flex md:w-64 shrink-0 flex-col justify-between bg-surface border-r border-border px-4 py-6">
          <div className="space-y-6">
            <div>
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-subtle mb-2">
                Operations
              </p>
              <nav aria-label="Educator Sidebar Navigation" className="space-y-1">
                {EDUCATOR_NAV_ITEMS.map((item) => {
                  const active = item.isActive(pathname);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`relative flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                        active
                          ? 'text-primary'
                          : 'text-muted hover:text-foreground hover:bg-surface-subtle'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="educator-nav-active"
                          transition={{
                            type: 'spring',
                            stiffness: 420,
                            damping: 34,
                          }}
                          className="absolute inset-0 rounded-lg bg-primary-tint border border-primary/20"
                          aria-hidden="true"
                        />
                      )}
                      <Icon className="w-4 h-4 relative z-10 shrink-0" />
                      <span className="relative z-10">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
          </div>

          <div className="rounded-xl bg-surface-subtle border border-border p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <ShieldCheck className="w-4 h-4 text-success shrink-0" />
              <span>Live Proctoring</span>
            </div>
            <p className="text-[11px] leading-relaxed text-muted">
              Live webcam checks and violation alerts remain active during
              proctoring sessions.
            </p>
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
