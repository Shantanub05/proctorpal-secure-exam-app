'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FileCheck2,
  Loader2,
  Lock,
  Mail,
  ScanFace,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../AuthContext';
import { AppHeader } from '../components/AppHeader';
import { BrandMark } from '../components/BrandMark';
import {
  EDITORIAL_EASE,
  Reveal,
  StaggerGroup,
  StaggerItem,
  SurfaceCard,
  TactileButton,
} from '../components/MotionPrimitives';

const SECURITY_CHECKLIST = [
  {
    icon: ScanFace,
    title: 'Periodic Webcam Checks',
    description:
      'Detects missing faces, multiple people, head turns, and prohibited devices during exams.',
  },
  {
    icon: Lock,
    title: 'Fullscreen & Focus Guard',
    description:
      'Monitors fullscreen exits, tab switches, and clipboard shortcuts during active sessions.',
  },
  {
    icon: FileCheck2,
    title: 'Flagged Violation History',
    description:
      'Timestamped alerts and captured snapshots organized for educator review.',
  },
] as const;

function RegisteredNotice() {
  const searchParams = useSearchParams();
  const registered = searchParams.get('registered') === 'true';

  if (!registered) {
    return null;
  }

  return (
    <div
      role="status"
      className="mb-5 p-3.5 rounded-xl bg-success-tint border border-success-border text-success text-xs font-medium flex items-start gap-2.5"
    >
      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
      <span>
        Account created successfully. Sign in with your credentials to continue.
      </span>
    </div>
  );
}

export default function LoginPage() {
  const { login } = useAuth();
  const shouldReduceMotion = useReducedMotion();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setIsLoading(true);

    try {
      const apiUrl =
        process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const response = await fetch(`${apiUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, password }),
      });

      const data: unknown = await response.json().catch(() => ({}));
      const payload =
        typeof data === 'object' && data !== null
          ? (data as {
              message?: string | string[];
              accessToken?: string;
              user?: {
                id: string;
                email: string;
                fullName: string;
                role: 'CANDIDATE' | 'EDUCATOR';
              };
            })
          : {};

      if (!response.ok) {
        const msg = Array.isArray(payload.message)
          ? payload.message.join(', ')
          : payload.message;
        throw new Error(msg || 'Invalid email or password.');
      }

      if (!payload.accessToken || !payload.user) {
        throw new Error('Unexpected authentication response from server.');
      }

      login(payload.accessToken, payload.user);
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Connection error. Please verify your network and try again.';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  const inputCls =
    'w-full py-2.5 bg-surface border border-border rounded-xl text-foreground placeholder:text-muted-subtle focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-colors text-sm';

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <AppHeader currentPath="/login" />

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          {/* Left Editorial Column */}
          <Reveal
            immediate
            className="lg:col-span-6 order-2 lg:order-1 flex flex-col"
          >
            <div className="flex-1 rounded-2xl bg-surface-subtle editorial-grid border border-border p-6 sm:p-8 flex flex-col justify-between gap-8">
              <div>
                <div className="mb-6">
                  <BrandMark href={null} size="md" badge="Sign In" />
                </div>

                <h1 className="font-display text-3xl sm:text-4xl tracking-tight text-foreground leading-[1.12] mb-3">
                  Access your{' '}
                  <span className="italic text-primary">
                    exam workspace.
                  </span>
                </h1>
                <p className="text-sm text-muted leading-relaxed max-w-md">
                  Sign in to take an assigned exam or monitor active student
                  sessions in real time.
                </p>
              </div>

              <StaggerGroup
                immediate
                className="space-y-3"
                staggerDelay={0.07}
              >
                {SECURITY_CHECKLIST.map(({ icon: Icon, title, description }) => (
                  <StaggerItem key={title}>
                    <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-surface border border-border">
                      <div className="w-8 h-8 rounded-lg bg-primary-tint border border-primary/15 text-primary flex items-center justify-center shrink-0 mt-0.5">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground">
                          {title}
                        </p>
                        <p className="text-xs text-muted mt-0.5 leading-relaxed">
                          {description}
                        </p>
                      </div>
                    </div>
                  </StaggerItem>
                ))}
              </StaggerGroup>

              <div className="pt-4 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs text-muted-subtle">
                <span className="inline-flex items-center gap-1.5 font-medium text-muted">
                  <ShieldCheck className="w-3.5 h-3.5 text-success" />
                  Educator &amp; candidate accounts
                </span>
                <Link
                  href="/demo"
                  className="font-semibold text-primary hover:underline"
                >
                  Try live demo →
                </Link>
              </div>
            </div>
          </Reveal>

          {/* Right Form Column */}
          <Reveal
            immediate
            delay={0.06}
            className="lg:col-span-6 order-1 lg:order-2 flex flex-col justify-center"
          >
            <SurfaceCard className="p-6 sm:p-8 shadow-xs">
              <div className="mb-6">
                <p className="text-[11px] font-mono font-semibold uppercase tracking-widest text-primary mb-1.5">
                  Account Sign In
                </p>
                <h2 className="text-2xl font-bold tracking-tight text-foreground">
                  Welcome back
                </h2>
                <p className="text-sm text-muted mt-1">
                  Enter your credentials to access your ProctorPal workspace.
                </p>
              </div>

              <Suspense fallback={null}>
                <RegisteredNotice />
              </Suspense>

              <AnimatePresence mode="wait">
                {error && (
                  <motion.div
                    key="login-error"
                    role="alert"
                    initial={
                      shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -6 }
                    }
                    animate={{ opacity: 1, y: 0 }}
                    exit={
                      shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }
                    }
                    transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
                    className="mb-5 p-3.5 rounded-xl bg-danger-tint border border-danger-border text-danger text-xs font-medium flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-semibold text-foreground mb-1.5"
                  >
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-subtle pointer-events-none" />
                    <input
                      id="login-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@institution.edu"
                      className={`${inputCls} pl-10 pr-4`}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-foreground mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-subtle pointer-events-none" />
                    <input
                      id="login-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className={`${inputCls} pl-10 pr-11`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="eye-toggle absolute right-3 top-1/2 -translate-y-1/2"
                      aria-label={
                        showPassword ? 'Hide password' : 'Show password'
                      }
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <TactileButton
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={isLoading}
                  className="w-full mt-2"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Verifying credentials…</span>
                    </>
                  ) : (
                    <>
                      <span>Sign In</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </TactileButton>
              </form>

              <div className="mt-6 pt-5 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted">
                <span>New to ProctorPal?</span>
                <Link
                  href="/register"
                  className="font-semibold text-primary hover:underline inline-flex items-center gap-1"
                >
                  Create an account
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </SurfaceCard>
          </Reveal>
        </div>
      </main>
    </div>
  );
}
