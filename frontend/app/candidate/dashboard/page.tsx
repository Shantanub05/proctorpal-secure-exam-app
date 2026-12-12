'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  KeyRound,
  Loader2,
  Monitor,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../AuthContext';
import {
  EDITORIAL_EASE,
  Reveal,
  StatusIndicator,
  SurfaceCard,
  TactileButton,
} from '../../components/MotionPrimitives';

interface ExamDetails {
  id: string;
  title: string;
  description: string | null;
  duration: number;
  questions?: { id: string }[];
  _count?: {
    questions: number;
  };
}

const CHECKLIST_ITEMS = [
  {
    icon: Camera,
    title: 'Front-facing webcam ready',
    description:
      'Ensure your camera is uncovered, centered at eye level, and in a well-lit environment.',
  },
  {
    icon: Monitor,
    title: 'Single-window focus required',
    description:
      'Fullscreen mode is enforced during the assessment. Switching tabs logs an integrity warning.',
  },
  {
    icon: ShieldCheck,
    title: 'Solo workspace verification',
    description:
      'Keep phones, external notes, and unauthorized individuals outside your camera view.',
  },
] as const;

export default function CandidateDashboard() {
  const { token, user } = useAuth();
  const router = useRouter();
  const shouldReduceMotion = useReducedMotion();

  const [examId, setExamId] = useState('');
  const [exam, setExam] = useState<ExamDetails | null>(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleVerifyExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setExam(null);

    const trimmedId = examId.trim();
    if (!trimmedId) {
      setError('Please enter a valid Exam ID before continuing.');
      return;
    }

    setIsLoading(true);

    try {
      const apiUrl =
        process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const response = await fetch(`${apiUrl}/api/exams/${trimmedId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = (await response.json()) as ExamDetails & {
        message?: string;
      };
      if (!response.ok) {
        throw new Error(
          data.message || 'Exam not found. Check the ID and try again.'
        );
      }
      setExam(data);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Connection error. Please try again.';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleProceed = () => {
    if (exam) {
      router.push(`/candidate/exam/setup?examId=${encodeURIComponent(exam.id)}`);
    }
  };

  const questionCount =
    exam?._count?.questions ?? exam?.questions?.length ?? null;

  return (
    <div className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 py-10 sm:py-14">
      <Reveal immediate className="mb-8 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-muted-subtle">
              Assessment Portal
            </span>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground mt-1">
              Welcome{user?.fullName ? `, ${user.fullName.split(' ')[0]}` : ''}
            </h1>
          </div>
          <StatusIndicator label="Proctoring Ready" tone="ok" />
        </div>
        <p className="text-muted text-sm sm:text-base max-w-2xl">
          Enter the exam code provided by your instructor to verify assessment
          details and launch pre-exam environment checks.
        </p>
      </Reveal>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left column: Exam Lookup or Verified Exam Preview */}
        <div className="lg:col-span-7 space-y-4">
          <AnimatePresence mode="wait">
            {error && (
              <motion.div
                key="lookup-error"
                initial={shouldReduceMotion ? false : { opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
                role="alert"
                className="p-4 rounded-xl bg-danger-tint border border-danger-border text-danger text-sm flex items-start gap-2.5"
              >
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <span>{error}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            {!exam ? (
              <motion.div
                key="lookup-form"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={shouldReduceMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.28, ease: EDITORIAL_EASE }}
              >
                <SurfaceCard className="p-6 sm:p-8">
                  <div className="flex items-start gap-3 mb-6">
                    <div className="w-10 h-10 rounded-xl bg-primary-tint border border-primary/20 flex items-center justify-center text-primary shrink-0">
                      <KeyRound className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-foreground">
                        Exam Session Lookup
                      </h2>
                      <p className="text-sm text-muted mt-0.5">
                        Paste the exam code from your instructor below.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleVerifyExam} className="space-y-5">
                    <div>
                      <label
                        htmlFor="exam-code-input"
                        className="block text-xs font-semibold text-muted uppercase tracking-wider mb-2"
                      >
                        Exam Code / ID
                      </label>
                      <input
                        id="exam-code-input"
                        type="text"
                        required
                        value={examId}
                        onChange={(e) => setExamId(e.target.value)}
                        placeholder="e.g. 8f6d7c8b-5a6b-4c9e-8b12..."
                        className="w-full px-4 py-3 bg-surface border border-border rounded-xl text-foreground placeholder:text-muted-subtle focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all text-sm font-mono"
                      />
                    </div>

                    <TactileButton
                      type="submit"
                      variant="primary"
                      size="lg"
                      disabled={isLoading}
                      className="w-full"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Verifying Exam Code...</span>
                        </>
                      ) : (
                        <>
                          <span>Verify Exam Code</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </TactileButton>
                  </form>
                </SurfaceCard>
              </motion.div>
            ) : (
              <motion.div
                key="exam-preview"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={shouldReduceMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.28, ease: EDITORIAL_EASE }}
              >
                <SurfaceCard className="p-6 sm:p-8 space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-5">
                    <div className="space-y-2">
                      <StatusIndicator label="Exam Verified" tone="ok" />
                      <h2 className="text-2xl font-bold text-foreground tracking-tight">
                        {exam.title}
                      </h2>
                      {exam.description && (
                        <p className="text-muted text-sm leading-relaxed">
                          {exam.description}
                        </p>
                      )}
                    </div>
                    <span className="font-mono text-xs text-muted-subtle bg-surface-subtle border border-border px-2.5 py-1 rounded-md">
                      ID: {exam.id.slice(0, 8)}...
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-xl bg-surface-subtle border border-border space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
                        <Clock className="w-3.5 h-3.5 text-primary" />
                        <span>Duration</span>
                      </div>
                      <p className="text-base font-bold font-mono tabular-nums text-foreground">
                        {exam.duration} min
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-surface-subtle border border-border space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
                        <FileText className="w-3.5 h-3.5 text-primary" />
                        <span>Questions</span>
                      </div>
                      <p className="text-base font-bold font-mono tabular-nums text-foreground">
                        {questionCount !== null
                          ? `${questionCount} items`
                          : 'Multiple Choice'}
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-surface-subtle border border-border space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
                        <ShieldCheck className="w-3.5 h-3.5 text-primary" />
                        <span>Integrity</span>
                      </div>
                      <p className="text-base font-bold text-foreground">
                        AI + Fullscreen
                      </p>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-primary-tint border border-primary/20 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                      Integrity Requirements
                    </p>
                    <ul className="text-xs sm:text-sm text-foreground space-y-1.5">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                        <span>
                          Periodic webcam &amp; focus checks
                        </span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                        <span>
                          Fullscreen enforcement &amp; tab-switch monitoring (max 5
                          warnings)
                        </span>
                      </li>
                    </ul>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 pt-1">
                    <TactileButton
                      type="button"
                      variant="secondary"
                      size="lg"
                      onClick={() => {
                        setExam(null);
                        setError('');
                      }}
                      className="sm:w-auto"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Change Exam</span>
                    </TactileButton>

                    <TactileButton
                      type="button"
                      variant="primary"
                      size="lg"
                      onClick={handleProceed}
                      className="flex-1"
                    >
                      <span>Launch Environment Setup</span>
                      <ArrowRight className="w-4 h-4" />
                    </TactileButton>
                  </div>
                </SurfaceCard>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right column: Readiness Checklist */}
        <div className="lg:col-span-5">
          <Reveal immediate delay={0.08}>
            <SurfaceCard className="p-6 bg-surface space-y-5">
              <div className="border-b border-border pb-4">
                <span className="text-xs font-mono uppercase tracking-wider text-muted-subtle">
                  Before You Begin
                </span>
                <h3 className="text-base font-bold text-foreground mt-1">
                  Exam Readiness Checklist
                </h3>
              </div>

              <div className="space-y-4">
                {CHECKLIST_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.title} className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-surface-subtle border border-border flex items-center justify-center text-primary shrink-0 mt-0.5">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-sm font-semibold text-foreground">
                          {item.title}
                        </p>
                        <p className="text-xs text-muted leading-relaxed">
                          {item.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="p-3.5 rounded-xl bg-surface-subtle border border-border text-xs text-muted leading-relaxed">
                Your session timer begins only after you complete the environment
                setup and click <strong className="text-foreground">Enter Fullscreen &amp; Start Exam</strong>.
              </div>
            </SurfaceCard>
          </Reveal>
        </div>
      </div>
    </div>
  );
}
