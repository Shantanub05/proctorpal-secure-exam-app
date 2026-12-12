'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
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

type AccountRole = 'CANDIDATE' | 'EDUCATOR';

interface RoleOption {
  val: AccountRole;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  summary: string;
}

const ROLE_OPTIONS: RoleOption[] = [
  {
    val: 'CANDIDATE',
    label: 'Candidate',
    Icon: GraduationCap,
    summary:
      'Enter exam invite codes, complete baseline camera checks, and take monitored assessments.',
  },
  {
    val: 'EDUCATOR',
    label: 'Educator',
    Icon: Users,
    summary:
      'Create timed exams, share exam codes, and monitor live exam sessions.',
  },
];

const ONBOARDING_HIGHLIGHTS = [
  {
    icon: Camera,
    title: 'Runs in Your Browser',
    description:
      'No desktop software to install—works directly in modern browsers with clear camera prompts.',
  },
  {
    icon: ClipboardCheck,
    title: 'Educator & Candidate Roles',
    description:
      'Candidates join exams with a code; educators create exams and view live alerts.',
  },
  {
    icon: ShieldCheck,
    title: 'Clear Exam Rules',
    description:
      'Pre-exam checks and on-screen warnings help prevent accidental interruptions.',
  },
] as const;

export default function RegisterPage() {
  const router = useRouter();
  const shouldReduceMotion = useReducedMotion();
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<AccountRole>('CANDIDATE');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName || !trimmedEmail || !password) {
      setError('Please complete your full name, email address, and password.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setIsLoading(true);

    try {
      const apiUrl =
        process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const response = await fetch(`${apiUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmedEmail,
          password,
          fullName: trimmedName,
          role,
        }),
      });

      const data: unknown = await response.json().catch(() => ({}));
      const payload =
        typeof data === 'object' && data !== null
          ? (data as { message?: string | string[] })
          : {};

      if (!response.ok) {
        const msg = Array.isArray(payload.message)
          ? payload.message.join(', ')
          : payload.message;
        throw new Error(msg || 'Registration failed. Please check your details.');
      }

      setSuccess(true);
      redirectTimerRef.current = setTimeout(() => {
        router.push('/login?registered=true');
      }, 1200);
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
      <AppHeader currentPath="/register" />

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
                  <BrandMark href={null} size="md" badge="Onboarding" />
                </div>

                <h1 className="font-display text-3xl sm:text-4xl tracking-tight text-foreground leading-[1.12] mb-3">
                  Set up your{' '}
                  <span className="italic text-primary">
                    ProctorPal account.
                  </span>
                </h1>
                <p className="text-sm text-muted leading-relaxed max-w-md">
                  Select your role to open a candidate exam workspace or an
                  educator proctoring console.
                </p>
              </div>

              <StaggerGroup
                immediate
                className="space-y-3"
                staggerDelay={0.07}
              >
                {ONBOARDING_HIGHLIGHTS.map(({ icon: Icon, title, description }) => (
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
                  Zero client software installation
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

          {/* Right Registration Card */}
          <Reveal
            immediate
            delay={0.06}
            className="lg:col-span-6 order-1 lg:order-2 flex flex-col justify-center"
          >
            <SurfaceCard className="p-6 sm:p-8 shadow-xs">
              <div className="mb-6">
                <p className="text-[11px] font-mono font-semibold uppercase tracking-widest text-primary mb-1.5">
                  Account Registration
                </p>
                <h2 className="text-2xl font-bold tracking-tight text-foreground">
                  Create an account
                </h2>
                <p className="text-sm text-muted mt-1">
                  Get started as an assessment candidate or exam administrator.
                </p>
              </div>

              <AnimatePresence mode="wait">
                {error && (
                  <motion.div
                    key="register-error"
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

                {success && (
                  <motion.div
                    key="register-success"
                    role="status"
                    initial={
                      shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -6 }
                    }
                    animate={{ opacity: 1, y: 0 }}
                    exit={
                      shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }
                    }
                    transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
                    className="mb-5 p-3.5 rounded-xl bg-success-tint border border-success-border text-success text-xs font-medium flex items-start gap-2.5"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Account created! Redirecting you to sign in…
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                {/* Interactive Role Selector */}
                <div>
                  <span className="block text-xs font-semibold text-foreground mb-2">
                    Account Role
                  </span>
                  <div
                    role="radiogroup"
                    aria-label="Account Role"
                    className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-surface-subtle border border-border"
                  >
                    {ROLE_OPTIONS.map(({ val, label, Icon }) => {
                      const isSelected = role === val;
                      return (
                        <button
                          key={val}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => setRole(val)}
                          className={`relative flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                            isSelected
                              ? 'text-primary'
                              : 'text-muted hover:text-foreground'
                          }`}
                        >
                          {isSelected && (
                            <motion.span
                              layoutId="role-selector-pill"
                              transition={
                                shouldReduceMotion
                                  ? { duration: 0 }
                                  : {
                                      type: 'spring',
                                      stiffness: 420,
                                      damping: 34,
                                    }
                              }
                              className="absolute inset-0 rounded-lg bg-surface border border-border shadow-2xs"
                            />
                          )}
                          <span className="relative z-10 inline-flex items-center gap-2">
                            <Icon className="w-4 h-4" />
                            <span>{label}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2 grid">
                    {ROLE_OPTIONS.map((option) => {
                      const active = option.val === role;
                      return (
                        <p
                          key={option.val}
                          aria-hidden={!active}
                          className={`col-start-1 row-start-1 text-xs text-muted leading-relaxed transition-opacity duration-150 ${
                            active
                              ? 'opacity-100'
                              : 'opacity-0 pointer-events-none select-none'
                          }`}
                        >
                          {option.summary}
                        </p>
                      );
                    })}
                  </div>
                </div>

                {/* Full Name */}
                <div>
                  <label
                    htmlFor="register-fullname"
                    className="block text-xs font-semibold text-foreground mb-1.5"
                  >
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-subtle pointer-events-none" />
                    <input
                      id="register-fullname"
                      name="fullName"
                      type="text"
                      autoComplete="name"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Dr. Ada Lovelace"
                      className={`${inputCls} pl-10 pr-4`}
                    />
                  </div>
                </div>

                {/* Email */}
                <div>
                  <label
                    htmlFor="register-email"
                    className="block text-xs font-semibold text-foreground mb-1.5"
                  >
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-subtle pointer-events-none" />
                    <input
                      id="register-email"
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

                {/* Password */}
                <div>
                  <label
                    htmlFor="register-password"
                    className="block text-xs font-semibold text-foreground mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-subtle pointer-events-none" />
                    <input
                      id="register-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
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
                  disabled={isLoading || success}
                  className="w-full mt-2"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Creating account…</span>
                    </>
                  ) : (
                    <>
                      <span>Create Account</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </TactileButton>
              </form>

              <div className="mt-6 pt-5 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted">
                <span>Already have an account?</span>
                <Link
                  href="/login"
                  className="font-semibold text-primary hover:underline inline-flex items-center gap-1"
                >
                  Sign in instead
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
