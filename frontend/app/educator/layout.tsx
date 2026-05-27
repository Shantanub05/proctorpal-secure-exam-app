'use client';

import React, { useEffect } from 'react';
import { useAuth } from '../AuthContext';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Shield, BookOpen, LogOut, Loader, User } from 'lucide-react';

export default function EducatorLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading, logout } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && (!user || user.role !== 'EDUCATOR')) {
      router.push('/login');
    }
  }, [user, isLoading, router]);

  if (isLoading || !user || user.role !== 'EDUCATOR') {
    return (
      <div className="flex-1 flex flex-col justify-center items-center bg-background">
        <Loader className="w-8 h-8 text-primary animate-spin" />
        <span className="text-muted text-sm mt-3">Authorizing...</span>
      </div>
    );
  }

  return (
    <div className="flex-grow flex flex-col min-h-screen bg-background text-foreground">
      {/* Top navbar */}
      <header className="w-full border-b border-card-border nav-glass sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center shadow-md shadow-primary/20">
              <Shield className="w-3.5 h-3.5 text-white" />
            </div>
            <span className="font-black text-base tracking-tight text-foreground">ProctorPal</span>
            <span className="text-xs bg-indigo-500/10 text-primary px-2.5 py-0.5 rounded-full font-bold border border-indigo-500/20">
              Educator Portal
            </span>
          </div>

          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2 text-sm text-muted">
              <User className="w-4 h-4 text-muted" />
              <span className="text-foreground font-medium">{user.fullName}</span>
            </div>

            <button
              onClick={logout}
              className="text-sm text-muted hover:text-red-500 transition-colors flex items-center gap-1.5 cursor-pointer font-medium"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* Main content split */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 flex flex-col md:flex-row gap-8">
        {/* Navigation Sidebar */}
        <aside className="w-full md:w-64 shrink-0">
          <nav className="space-y-1.5">
            <Link
              href="/educator/exams"
              className="flex items-center gap-3 px-4 py-3 rounded-xl bg-primary/10 text-primary border border-primary/25 font-bold text-sm transition-all hover:bg-primary/15"
            >
              <BookOpen className="w-4 h-4" />
              Manage Exams
            </Link>
          </nav>
        </aside>

        {/* Dynamic page content */}
        <main className="flex-1 min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}
