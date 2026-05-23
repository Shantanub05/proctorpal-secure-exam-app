import React from 'react';
import Link from 'next/link';
import { Shield, Eye, Smartphone, LogOut, ArrowRight } from 'lucide-react';

export default function Home() {
  return (
    <div className="flex-1 flex flex-col relative overflow-hidden bg-neutral-950">
      {/* Background blurs */}
      <div className="absolute top-10 left-1/2 -translate-x-1/2 w-96 h-96 rounded-full bg-indigo-600/10 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-20 left-10 w-80 h-80 rounded-full bg-emerald-600/5 blur-[100px] pointer-events-none" />

      {/* Header */}
      <header className="w-full max-w-7xl mx-auto px-6 py-6 flex items-center justify-between z-10">
        <div className="flex items-center gap-2">
          <Shield className="w-7 h-7 text-indigo-500" />
          <span className="font-bold text-xl tracking-tight text-neutral-100">ProctorPal</span>
        </div>
        <div className="flex items-center gap-4">
          <Link href="/login" className="text-sm font-medium text-neutral-400 hover:text-neutral-100 transition-colors">
            Sign In
          </Link>
          <Link
            href="/register"
            className="text-sm font-medium bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl transition-all shadow-md shadow-indigo-500/10 active:scale-95"
          >
            Get Started
          </Link>
        </div>
      </header>

      {/* Hero section */}
      <main className="flex-1 max-w-7xl mx-auto px-6 flex flex-col justify-center items-center text-center z-10 py-16 md:py-24">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs text-indigo-300 font-medium mb-6">
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
          Introducing ProctorPal v2.0
        </div>

        <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight max-w-3xl mb-6 bg-gradient-to-b from-neutral-50 via-neutral-200 to-neutral-500 bg-clip-text text-transparent leading-tight">
          AI-Powered Remote Exam Proctoring
        </h1>

        <p className="text-neutral-400 text-lg sm:text-xl max-w-2xl mb-10 leading-relaxed">
          Ensure absolute integrity for your online examinations using advanced, real-time computer vision analysis, without sacrificing student ease of use.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 mb-20">
          <Link
            href="/register"
            className="h-12 px-8 rounded-xl bg-gradient-to-r from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 text-white font-medium text-sm flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 active:scale-[0.98] transition-all cursor-pointer"
          >
            Create Free Account
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/login"
            className="h-12 px-8 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-neutral-200 font-medium text-sm flex items-center justify-center transition-all active:scale-[0.98] cursor-pointer"
          >
            Sign In
          </Link>
        </div>

        {/* Feature Highlights */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 w-full max-w-5xl mt-8">
          <div className="glass-interactive rounded-2xl p-6 text-left border border-white/5">
            <div className="w-10 h-10 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 mb-4">
              <Eye className="w-5 h-5" />
            </div>
            <h4 className="font-semibold text-neutral-200 mb-2">Face Recognition</h4>
            <p className="text-sm text-neutral-400 leading-relaxed">
              Verifies the identity of the student taking the exam and flags impersonations.
            </p>
          </div>

          <div className="glass-interactive rounded-2xl p-6 text-left border border-white/5">
            <div className="w-10 h-10 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 mb-4">
              <Smartphone className="w-5 h-5" />
            </div>
            <h4 className="font-semibold text-neutral-200 mb-2">Device Detection</h4>
            <p className="text-sm text-neutral-400 leading-relaxed">
              Detects prohibited physical objects like cell phones and headphones instantly.
            </p>
          </div>

          <div className="glass-interactive rounded-2xl p-6 text-left border border-white/5">
            <div className="w-10 h-10 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 mb-4">
              <Shield className="w-5 h-5" />
            </div>
            <h4 className="font-semibold text-neutral-200 mb-2">Browsers Lockdown</h4>
            <p className="text-sm text-neutral-400 leading-relaxed">
              Restricts copy-paste actions and issues instant flags if candidates switch tabs.
            </p>
          </div>

          <div className="glass-interactive rounded-2xl p-6 text-left border border-white/5">
            <div className="w-10 h-10 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 mb-4">
              <LogOut className="w-5 h-5" />
            </div>
            <h4 className="font-semibold text-neutral-200 mb-2">Remote Terminate</h4>
            <p className="text-sm text-neutral-400 leading-relaxed">
              Allows administrators to instantly disqualify cheating candidates directly from the dashboard.
            </p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full border-t border-white/5 py-8 mt-auto z-10 bg-neutral-950/60">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-neutral-500">
          <span>&copy; {new Date().getFullYear()} ProctorPal. All rights reserved.</span>
          <div className="flex gap-6">
            <span className="hover:text-neutral-400 transition-colors">Privacy Policy</span>
            <span className="hover:text-neutral-400 transition-colors">Terms of Service</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
