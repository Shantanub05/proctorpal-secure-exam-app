'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, LayoutDashboard, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../AuthContext';
import { BrandMark } from './BrandMark';
import { EDITORIAL_EASE } from './MotionPrimitives';

export interface AppHeaderProps {
  currentPath?: string;
  className?: string;
}

interface NavItem {
  label: string;
  href: string;
  matchPrefix?: string;
}

const PUBLIC_NAV_ITEMS: NavItem[] = [
  { label: 'Features', href: '/#features' },
  { label: 'How It Works', href: '/#how-it-works' },
  { label: 'Live Demo', href: '/demo', matchPrefix: '/demo' },
];

export function AppHeader({ currentPath, className = '' }: AppHeaderProps) {
  const pathname = usePathname();
  const activePath = currentPath ?? pathname ?? '/';
  const { user, isLoading, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const dashboardHref =
    user?.role === 'EDUCATOR' ? '/educator/exams' : '/candidate/dashboard';

  return (
    <header
      className={`sticky top-0 z-50 w-full bg-[#F9F8F4]/90 backdrop-blur-md border-b border-border ${className}`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between md:grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-4">
        <div className="md:justify-self-start shrink-0">
          <BrandMark href="/" size="md" />
        </div>

        {/* Desktop navigation */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex md:justify-self-center items-center gap-1 whitespace-nowrap"
        >
          {PUBLIC_NAV_ITEMS.map((item) => {
            const isActive = item.matchPrefix
              ? activePath.startsWith(item.matchPrefix)
              : false;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-primary-tint text-primary font-semibold'
                    : 'text-muted hover:text-foreground hover:bg-surface-subtle'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Desktop auth actions */}
        <div className="hidden md:flex md:justify-self-end items-center justify-end gap-3 h-9 min-w-[228px] whitespace-nowrap">
          {isLoading ? (
            <div aria-hidden="true" className="flex items-center gap-3 h-9">
              <span className="h-9 w-[74px] rounded-lg bg-surface-subtle/80" />
              <span className="h-9 w-[129px] rounded-lg bg-surface-subtle/80" />
            </div>
          ) : user ? (
            <>
              <Link
                href={dashboardHref}
                className="inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded-lg text-sm font-semibold text-foreground bg-surface-subtle border border-border hover:border-border-strong whitespace-nowrap transition-colors"
              >
                <LayoutDashboard className="w-4 h-4 text-primary" />
                <span>Dashboard</span>
              </Link>
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-transparent text-sm font-medium text-muted hover:text-danger hover:bg-danger-tint whitespace-nowrap transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className={`inline-flex items-center justify-center h-9 px-3.5 rounded-lg border border-transparent text-sm font-semibold whitespace-nowrap transition-colors ${
                  activePath === '/login'
                    ? 'text-primary bg-primary-tint'
                    : 'text-muted hover:text-foreground hover:bg-surface-subtle'
                }`}
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg text-sm font-semibold bg-primary text-white border border-primary hover:bg-primary-hover whitespace-nowrap transition-colors"
              >
                <span>Get Started</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu trigger */}
        <button
          type="button"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-border bg-surface text-foreground hover:bg-surface-subtle transition-colors cursor-pointer"
        >
          {mobileOpen ? (
            <X className="w-5 h-5" />
          ) : (
            <Menu className="w-5 h-5" />
          )}
        </button>
      </div>

      {/* Mobile navigation drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
            className="md:hidden border-t border-border bg-surface px-4 py-4 space-y-2"
          >
            <nav aria-label="Mobile Navigation" className="space-y-1">
              {PUBLIC_NAV_ITEMS.map((item) => {
                const isActive = item.matchPrefix
                  ? activePath.startsWith(item.matchPrefix)
                  : false;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`block px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-primary-tint text-primary font-semibold'
                        : 'text-muted hover:text-foreground hover:bg-surface-subtle'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="pt-3 border-t border-border flex flex-col gap-2">
              {user ? (
                <>
                  <Link
                    href={dashboardHref}
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-surface-subtle text-foreground border border-border"
                  >
                    <LayoutDashboard className="w-4 h-4 text-primary" />
                    <span>Dashboard ({user.fullName})</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      logout();
                    }}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-danger bg-danger-tint border border-danger-border cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Logout</span>
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex items-center justify-center px-4 py-2.5 rounded-lg text-sm font-semibold text-foreground bg-surface border border-border"
                  >
                    Sign In
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-semibold bg-primary text-white"
                  >
                    <span>Get Started</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
