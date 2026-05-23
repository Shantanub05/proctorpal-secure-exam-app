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
      <div className="flex-grow flex flex-col justify-center items-center bg-neutral-950">
        <Loader className="w-8 h-8 text-indigo-500 animate-spin" />
        <span className="text-neutral-400 text-sm mt-3">Authorizing...</span>
      </div>
    );
  }

  return (
    <div className="flex-grow flex flex-col min-h-screen bg-neutral-950 text-neutral-100 font-sans">
      {/* Candidate Navigation Header */}
      <header className="w-full border-b border-white/5 bg-neutral-900/40 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-6 h-6 text-indigo-500" />
            <span className="font-bold text-lg tracking-tight text-neutral-100">ProctorPal</span>
            <span className="text-xs bg-indigo-500/10 text-indigo-400 px-2.5 py-0.5 rounded-full font-medium border border-indigo-500/20">
              Candidate
            </span>
          </div>

          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2 text-sm text-neutral-300">
              <User className="w-4 h-4 text-neutral-500" />
              <span>{user.fullName}</span>
            </div>

            <button
              onClick={logout}
              className="text-sm text-neutral-400 hover:text-red-400 transition-colors flex items-center gap-1.5 cursor-pointer"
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
