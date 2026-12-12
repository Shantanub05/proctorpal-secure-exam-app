'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Check,
  Clock,
  Copy,
  FileQuestion,
  Layers,
  Loader2,
  Monitor,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../AuthContext';
import {
  EDITORIAL_EASE,
  Reveal,
  StaggerGroup,
  StaggerItem,
  StatusIndicator,
  SurfaceCard,
} from '../../components/MotionPrimitives';

interface Exam {
  id: string;
  title: string;
  description: string | null;
  duration: number;
  createdAt: string;
  _count: {
    questions: number;
  };
}

export default function ExamsListPage() {
  const { token } = useAuth();
  const [exams, setExams] = useState<Exam[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;

    const fetchExams = async () => {
      try {
        setError('');
        const response = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/exams`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (!response.ok) {
          throw new Error('Failed to fetch exams');
        }
        const data = (await response.json()) as Exam[];
        if (active) {
          setExams(data);
        }
      } catch (err: unknown) {
        console.error('Error fetching exams', err);
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load exams right now.'
          );
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    if (token) {
      fetchExams();
    }

    return () => {
      active = false;
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, [token]);

  const copyLink = async (examId: string) => {
    const link = `${window.location.origin}/candidate/exam/setup?examId=${examId}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedId(examId);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        setCopiedId(null);
      }, 2200);
    } catch (err: unknown) {
      console.error('Failed to copy invite link', err);
    }
  };

  const totalExams = exams.length;
  const totalQuestions = exams.reduce(
    (sum, exam) => sum + (exam._count?.questions || 0),
    0
  );
  const activeReadyCount = exams.filter(
    (exam) => (exam._count?.questions || 0) > 0 && exam.duration > 0
  ).length;

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <Loader2 className="w-6 h-6 text-primary animate-spin" />
        <span className="text-sm font-medium text-muted">
          Loading assessments...
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <Reveal immediate>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary mb-1">
              Assessment Registry
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Exams Dashboard
            </h1>
            <p className="text-sm text-muted mt-1">
              Manage assessments, distribute candidate invite links, and launch live
              AI proctoring.
            </p>
          </div>

          <Link
            href="/educator/create-exam"
            className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-primary hover:bg-primary-hover text-white font-semibold text-sm border border-primary transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Exam</span>
          </Link>
        </div>
      </Reveal>

      {error && (
        <div className="p-4 rounded-xl bg-danger-tint border border-danger-border text-danger text-sm flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Summary Metrics Bar */}
      <StaggerGroup immediate className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StaggerItem>
          <SurfaceCard className="p-4 sm:p-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-subtle">
                Total Exams
              </p>
              <p className="text-2xl font-bold text-foreground font-mono tabular-nums mt-1">
                {totalExams}
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-primary-tint border border-primary/20 flex items-center justify-center text-primary shrink-0">
              <Layers className="w-5 h-5" />
            </div>
          </SurfaceCard>
        </StaggerItem>

        <StaggerItem>
          <SurfaceCard className="p-4 sm:p-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-subtle">
                Total Questions
              </p>
              <p className="text-2xl font-bold text-foreground font-mono tabular-nums mt-1">
                {totalQuestions}
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-surface-subtle border border-border flex items-center justify-center text-foreground shrink-0">
              <FileQuestion className="w-5 h-5" />
            </div>
          </SurfaceCard>
        </StaggerItem>

        <StaggerItem>
          <SurfaceCard className="p-4 sm:p-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-subtle">
                Active Ready
              </p>
              <p className="text-2xl font-bold text-foreground font-mono tabular-nums mt-1">
                {activeReadyCount}
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-success-tint border border-success-border flex items-center justify-center text-success shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
          </SurfaceCard>
        </StaggerItem>
      </StaggerGroup>

      {/* Exams List or Empty State */}
      {exams.length === 0 ? (
        <Reveal immediate delay={0.08}>
          <SurfaceCard className="p-10 sm:p-12 text-center flex flex-col items-center max-w-lg mx-auto mt-6">
            <div className="w-12 h-12 rounded-xl bg-primary-tint border border-primary/20 flex items-center justify-center text-primary mb-4">
              <BookOpen className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-foreground">
              No exams created yet
            </h2>
            <p className="text-sm text-muted mt-2 max-w-sm">
              Create your first proctored assessment to generate a candidate
              invite link and monitor live sessions.
            </p>
            <Link
              href="/educator/create-exam"
              className="mt-6 inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-primary hover:bg-primary-hover text-white font-semibold text-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Create New Exam</span>
            </Link>
          </SurfaceCard>
        </Reveal>
      ) : (
        <StaggerGroup immediate className="space-y-3.5">
          {exams.map((exam) => {
            const isCopied = copiedId === exam.id;
            const questionCount = exam._count?.questions || 0;
            const isReady = questionCount > 0 && exam.duration > 0;

            return (
              <StaggerItem key={exam.id}>
                <SurfaceCard
                  hoverable
                  className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                >
                  <div className="space-y-2.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-lg font-bold text-foreground truncate">
                        {exam.title}
                      </h2>
                      <StatusIndicator
                        label={isReady ? 'Active Ready' : 'Draft'}
                        tone={isReady ? 'ok' : 'neutral'}
                      />
                    </div>

                    {exam.description && (
                      <p className="text-sm text-muted line-clamp-2 max-w-2xl">
                        {exam.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-muted pt-0.5">
                      <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-muted-subtle" />
                        {exam.duration} min
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                        <FileQuestion className="w-3.5 h-3.5 text-muted-subtle" />
                        {questionCount}{' '}
                        {questionCount === 1 ? 'Question' : 'Questions'}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                        <Calendar className="w-3.5 h-3.5 text-muted-subtle" />
                        Created{' '}
                        {new Date(exam.createdAt).toLocaleDateString(undefined, {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-subtle">
                        ID: {exam.id.slice(0, 8)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 w-full lg:w-auto shrink-0">
                    <button
                      type="button"
                      onClick={() => copyLink(exam.id)}
                      title="Copy Candidate Invite Link"
                      className={`flex-1 sm:flex-initial h-10 px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer min-w-[144px] ${
                        isCopied
                          ? 'bg-success-tint border-success-border text-success'
                          : 'bg-surface border-border hover:border-border-strong hover:bg-surface-subtle text-foreground'
                      }`}
                    >
                      <AnimatePresence mode="wait" initial={false}>
                        {isCopied ? (
                          <motion.span
                            key="copied"
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.16, ease: EDITORIAL_EASE }}
                            className="inline-flex items-center gap-1.5"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Copied</span>
                          </motion.span>
                        ) : (
                          <motion.span
                            key="copy"
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.16, ease: EDITORIAL_EASE }}
                            className="inline-flex items-center gap-1.5"
                          >
                            <Copy className="w-3.5 h-3.5 text-muted" />
                            <span>Copy Invite Link</span>
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </button>

                    <Link
                      href={`/educator/proctor/${exam.id}`}
                      className="flex-1 sm:flex-initial h-10 px-4 rounded-lg bg-primary hover:bg-primary-hover text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 border border-primary transition-colors whitespace-nowrap"
                    >
                      <Monitor className="w-3.5 h-3.5" />
                      <span>Monitor Live</span>
                    </Link>
                  </div>
                </SurfaceCard>
              </StaggerItem>
            );
          })}
        </StaggerGroup>
      )}
    </div>
  );
}
