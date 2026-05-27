'use client';

import React, { useEffect } from 'react';
import { useAuth } from '../AuthContext';
import { useRouter } from 'next/navigation';
import { Shield, LogOut, Loader, User } from 'lucide-react';

export default function CandidateLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading, logout } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && (!user || user.role !== 'CANDIDATE')) {
      router.push('/login');
    }
  }, [user, isLoading, router]);

  if (isLoading || !user || user.role !== 'CANDIDATE') {
    return (
      <div className="flex-grow flex flex-col justify-center items-center bg-background">
        <Loader className="w-8 h-8 text-primary animate-spin" />
        <span className="text-muted text-sm mt-3">Authorizing...</span>
      </div>
    );
  }

  return (
    <div className="flex-grow flex flex-col min-h-screen bg-background text-foreground font-sans">
      {/* Candidate Navigation Header */}
      <header className="w-full border-b border-card-border nav-glass sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center shadow-md shadow-primary/20">
              <Shield className="w-3.5 h-3.5 text-white" />
            </div>
            <span className="font-black text-base tracking-tight text-foreground">ProctorPal</span>
            <span className="text-xs bg-indigo-500/10 text-primary px-2.5 py-0.5 rounded-full font-bold border border-indigo-500/20">
              Candidate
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

      {/* Page Content */}
      <div className="flex-1 flex flex-col">
        {children}
      </div>
    </div>
  );
}
