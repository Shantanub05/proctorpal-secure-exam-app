'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Clock,
  Eye,
  Flame,
  ImageOff,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  User,
  Users,
  X,
} from 'lucide-react';
import { io, type Socket } from 'socket.io-client';
import { useAuth } from '@/app/AuthContext';
import {
  EDITORIAL_EASE,
  Reveal,
  StatusIndicator,
  SurfaceCard,
  TactileButton,
} from '@/app/components/MotionPrimitives';

interface Candidate {
  id: string;
  fullName: string;
  email: string;
}

interface ViolationDetails {
  faceCount?: number;
  yaw?: number;
  pitch?: number;
  detectedLabels?: string[];
  [key: string]: unknown;
}

interface ViolationLog {
  id: string;
  sessionId: string;
  timestamp: string;
  reason: string;
  imageUrl: string;
  details?: ViolationDetails;
  session?: {
    id: string;
    candidate: {
      fullName: string;
      email: string;
    };
  };
}

interface ExamSession {
  id: string;
  candidateId: string;
  startedAt: string;
  submittedAt: string | null;
  isDisqualified: boolean;
  disqualifyReason: string | null;
  candidate: Candidate;
  violationLogs: ViolationLog[];
}

interface ExamData {
  id: string;
  title: string;
  duration: number;
}

type SessionStatus = 'ACTIVE' | 'SUBMITTED' | 'DISQUALIFIED';

export default function ProctorMonitorPage() {
  const { token } = useAuth();
  const params = useParams<{ examId: string }>();
  const router = useRouter();
  const shouldReduceMotion = useReducedMotion();
  const examId = params?.examId ?? '';

  const [exam, setExam] = useState<ExamData | null>(null);
  const [sessions, setSessions] = useState<ExamSession[]>([]);
  const [violations, setViolations] = useState<ViolationLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [socketStatus, setSocketStatus] = useState<
    'connecting' | 'connected' | 'disconnected'
  >('connecting');

  // Snapshot fallback state (avoids external placeholder network requests)
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [lightboxImageError, setLightboxImageError] = useState(false);

  // Disqualification Modal State
  const [disqualifyTarget, setDisqualifyTarget] = useState<ExamSession | null>(
    null
  );
  const [disqualifyReason, setDisqualifyReason] = useState('');
  const [isSubmittingDisqualify, setIsSubmittingDisqualify] = useState(false);
  const [modalError, setModalError] = useState('');

  // Image Preview Lightbox State
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  const socketRef = useRef<Socket | null>(null);

  // 1. Fetch initial exam details & active sessions
  useEffect(() => {
    let active = true;

    const fetchData = async () => {
      try {
        setError('');
        const apiUrl =
          process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

        const examRes = await fetch(`${apiUrl}/api/exams/${examId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!examRes.ok) {
          throw new Error('Failed to fetch exam details');
        }
        const examData = (await examRes.json()) as ExamData;
        if (!active) return;
        setExam(examData);

        const sessionsRes = await fetch(
          `${apiUrl}/api/exams/${examId}/sessions`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (!sessionsRes.ok) {
          throw new Error('Failed to fetch candidate sessions');
        }
        const sessionsData = (await sessionsRes.json()) as ExamSession[];
        if (!active) return;
        setSessions(sessionsData);

        const historicalViolations: ViolationLog[] = [];
        sessionsData.forEach((s) => {
          s.violationLogs.forEach((v) => {
            historicalViolations.push({
              ...v,
              session: {
                id: s.id,
                candidate: {
                  fullName: s.candidate.fullName,
                  email: s.candidate.email,
                },
              },
            });
          });
        });

        historicalViolations.sort(
          (a, b) =>
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );
        setViolations(historicalViolations);
      } catch (err: unknown) {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : 'Error loading monitor data.'
        );
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    if (token && examId) {
      fetchData();
    }

    return () => {
      active = false;
    };
  }, [token, examId]);

  // 2. Setup WebSocket connection
  useEffect(() => {
    if (!token || !examId || isLoading) return;

    const socketUrl =
      process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    const socket = io(socketUrl, {
      auth: { token },
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketStatus('connected');
      socket.emit('joinExam', { examId });
    });

    socket.on('disconnect', () => {
      setSocketStatus('disconnected');
    });

    socket.on('connect_error', (err: Error) => {
      console.warn('Educator socket connection error:', err);
      setSocketStatus('disconnected');
    });

    socket.on('violation', (log: ViolationLog) => {
      setViolations((prev) => [log, ...prev]);

      setSessions((prevSessions) =>
        prevSessions.map((session) => {
          if (session.id === log.sessionId) {
            return {
              ...session,
              violationLogs: [log, ...session.violationLogs],
            };
          }
          return session;
        })
      );
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, examId, isLoading]);

  // 3. Handle candidate disqualification
  const submitDisqualification = async () => {
    if (!disqualifyTarget || !disqualifyReason.trim()) return;

    setIsSubmittingDisqualify(true);
    setModalError('');

    try {
      const apiUrl =
        process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const trimmedReason = disqualifyReason.trim();

      const res = await fetch(`${apiUrl}/api/proctor/disqualify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          sessionId: disqualifyTarget.id,
          reason: trimmedReason,
        }),
      });

      if (!res.ok) {
        throw new Error('Failed to disqualify candidate. Please try again.');
      }

      setSessions((prev) =>
        prev.map((s) =>
          s.id === disqualifyTarget.id
            ? {
                ...s,
                isDisqualified: true,
                disqualifyReason: trimmedReason,
              }
            : s
        )
      );

      setDisqualifyTarget(null);
      setDisqualifyReason('');
    } catch (err: unknown) {
      setModalError(
        err instanceof Error
          ? err.message
          : 'Error occurred during disqualification'
      );
    } finally {
      setIsSubmittingDisqualify(false);
    }
  };

  const getSessionStatus = (session: ExamSession): SessionStatus => {
    if (session.isDisqualified) return 'DISQUALIFIED';
    if (session.submittedAt) return 'SUBMITTED';
    return 'ACTIVE';
  };

  const openLightbox = (imageUrl: string) => {
    setLightboxImageError(
      !imageUrl || imageUrl.includes('via.placeholder.com')
    );
    setPreviewImage(imageUrl);
  };

  const markImageFailed = (violationId: string) => {
    setFailedImages((prev) =>
      prev[violationId] ? prev : { ...prev, [violationId]: true }
    );
  };

  const activeCount = sessions.filter(
    (s) => !s.isDisqualified && !s.submittedAt
  ).length;
  const submittedCount = sessions.filter(
    (s) => !s.isDisqualified && Boolean(s.submittedAt)
  ).length;
  const disqualifiedCount = sessions.filter((s) => s.isDisqualified).length;

  if (isLoading) {
    return (
      <div className="flex flex-col justify-center items-center py-24 min-h-[50vh] gap-3">
        <Loader2 className="w-7 h-7 text-primary animate-spin" />
        <span className="text-sm font-medium text-muted">
          Initializing Live Proctor Console...
        </span>
      </div>
    );
  }

  if (error) {
    return (
      <SurfaceCard className="p-6 max-w-xl mx-auto space-y-4 border-danger-border bg-danger-tint/40">
        <div className="flex items-center gap-3 text-danger">
          <ShieldAlert className="w-6 h-6 shrink-0" />
          <h1 className="font-bold text-lg">Error Loading Monitor</h1>
        </div>
        <p className="text-sm text-foreground">{error}</p>
        <TactileButton
          variant="secondary"
          size="sm"
          onClick={() => router.push('/educator/exams')}
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Dashboard</span>
        </TactileButton>
      </SurfaceCard>
    );
  }

  return (
    <div className="space-y-6">
      {/* Operations Console Header */}
      <Reveal immediate>
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-border pb-5">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => router.push('/educator/exams')}
                aria-label="Back to Exams Dashboard"
                className="w-9 h-9 rounded-lg bg-surface border border-border hover:border-border-strong hover:bg-surface-subtle text-muted hover:text-foreground inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                  Live Proctoring Operations
                </p>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground truncate">
                  {exam?.title}
                </h1>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted pl-12">
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                <Clock className="w-3.5 h-3.5 text-muted-subtle" />
                Duration: {exam?.duration} min
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono">
                Exam ID: {examId.slice(0, 8)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-center shrink-0">
            <span className="text-xs font-medium text-muted">Connection:</span>
            {socketStatus === 'connected' ? (
              <StatusIndicator label="Live connected" tone="ok" pulse />
            ) : socketStatus === 'connecting' ? (
              <StatusIndicator label="Reconnecting..." tone="warning" pulse />
            ) : (
              <StatusIndicator label="Disconnected" tone="danger" />
            )}
          </div>
        </div>
      </Reveal>

      {/* Situational Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <SurfaceCard className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-subtle">
              Active
            </p>
            <p className="text-xl font-bold font-mono tabular-nums text-foreground mt-0.5">
              {activeCount}
            </p>
          </div>
          <span className="w-8 h-8 rounded-lg bg-primary-tint border border-primary/20 flex items-center justify-center text-primary shrink-0">
            <Users className="w-4 h-4" />
          </span>
        </SurfaceCard>

        <SurfaceCard className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-subtle">
              Flagged Frames
            </p>
            <p className="text-xl font-bold font-mono tabular-nums text-foreground mt-0.5">
              {violations.length}
            </p>
          </div>
          <span className="w-8 h-8 rounded-lg bg-warning-tint border border-warning-border flex items-center justify-center text-warning shrink-0">
            <AlertTriangle className="w-4 h-4" />
          </span>
        </SurfaceCard>

        <SurfaceCard className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-subtle">
              Submitted
            </p>
            <p className="text-xl font-bold font-mono tabular-nums text-foreground mt-0.5">
              {submittedCount}
            </p>
          </div>
          <span className="w-8 h-8 rounded-lg bg-success-tint border border-success-border flex items-center justify-center text-success shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </span>
        </SurfaceCard>

        <SurfaceCard className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-subtle">
              Disqualified
            </p>
            <p className="text-xl font-bold font-mono tabular-nums text-foreground mt-0.5">
              {disqualifiedCount}
            </p>
          </div>
          <span className="w-8 h-8 rounded-lg bg-danger-tint border border-danger-border flex items-center justify-center text-danger shrink-0">
            <Ban className="w-4 h-4" />
          </span>
        </SurfaceCard>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Left 2 Columns: Live Violation Feed */}
        <section className="xl:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-foreground flex items-center gap-2">
              <Flame className="w-4 h-4 text-primary" />
              <span>Live Violation Feed</span>
            </h2>
            <span className="text-xs font-mono tabular-nums text-muted">
              Total Flagged Frames: {violations.length}
            </span>
          </div>

          {violations.length === 0 ? (
            <SurfaceCard className="p-10 sm:p-14 text-center flex flex-col items-center">
              <div className="w-12 h-12 rounded-xl bg-success-tint border border-success-border flex items-center justify-center text-success mb-4">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-foreground">
                No violations detected
              </h3>
              <p className="text-xs sm:text-sm text-muted mt-1.5 max-w-sm">
                All candidate streams are currently compliant. Real-time integrity
                alerts and captured frames will appear here immediately when
                flagged.
              </p>
            </SurfaceCard>
          ) : (
            <div className="space-y-3.5 max-h-[72vh] overflow-y-auto pr-1">
              <AnimatePresence initial={false}>
                {violations.map((violation) => {
                  const parentSession = sessions.find(
                    (s) => s.id === violation.sessionId
                  );
                  const isSnapshotFailed =
                    !violation.imageUrl ||
                    violation.imageUrl.includes('via.placeholder.com') ||
                    Boolean(failedImages[violation.id]);

                  return (
                    <motion.div
                      key={violation.id}
                      initial={
                        shouldReduceMotion
                          ? { opacity: 1 }
                          : { opacity: 0, y: -8 }
                      }
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
                    >
                      <SurfaceCard className="p-4 sm:p-5 flex flex-col sm:flex-row gap-4 sm:gap-5 items-start">
                        {/* Evidence Snapshot Thumbnail */}
                        {isSnapshotFailed ? (
                          <div className="w-full sm:w-44 aspect-[4/3] rounded-lg bg-surface-subtle border border-border flex flex-col items-center justify-center gap-1.5 text-muted-subtle shrink-0 px-3 text-center">
                            <ImageOff className="w-5 h-5" />
                            <span className="text-[11px] font-medium">
                              Snapshot unavailable
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openLightbox(violation.imageUrl)}
                            aria-label={`Inspect violation snapshot for ${violation.session?.candidate.fullName ?? 'candidate'}`}
                            className="w-full sm:w-44 aspect-[4/3] bg-telemetry-bg rounded-lg overflow-hidden border border-border shrink-0 relative cursor-zoom-in group"
                          >
                            <Image
                              src={violation.imageUrl}
                              alt="Flagged frame snapshot"
                              fill
                              unoptimized
                              sizes="(max-width: 640px) 100vw, 176px"
                              className="object-cover transition-transform duration-200 group-hover:scale-105"
                              onError={() => markImageFailed(violation.id)}
                            />
                            <span className="absolute inset-0 bg-foreground/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                              <span className="w-8 h-8 rounded-full bg-surface/95 text-foreground flex items-center justify-center border border-border">
                                <Eye className="w-4 h-4" />
                              </span>
                            </span>
                          </button>
                        )}

                        {/* Violation Details */}
                        <div className="flex-1 space-y-3 min-w-0 w-full">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="font-bold text-foreground truncate text-sm sm:text-base">
                                {violation.session?.candidate.fullName ||
                                  'Unknown Candidate'}
                              </h3>
                              <p className="text-xs text-muted truncate">
                                {violation.session?.candidate.email || '—'}
                              </p>
                            </div>

                            <span className="text-[11px] font-mono tabular-nums text-muted-subtle bg-surface-subtle border border-border px-2 py-0.5 rounded shrink-0">
                              {new Date(
                                violation.timestamp
                              ).toLocaleTimeString()}
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {violation.reason
                              .split('; ')
                              .filter(Boolean)
                              .map((reason, idx) => (
                                <span
                                  key={`${violation.id}-reason-${idx}`}
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold bg-danger-tint border border-danger-border text-danger px-2.5 py-0.5 rounded-md"
                                >
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  <span>{reason}</span>
                                </span>
                              ))}
                          </div>

                          <div className="pt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border">
                            <span className="text-[11px] text-muted">
                              Session ID:{' '}
                              <code className="font-mono text-foreground text-[11px] bg-surface-subtle border border-border px-1.5 py-0.5 rounded">
                                {violation.sessionId.slice(0, 8)}
                              </code>
                            </span>

                            {parentSession?.isDisqualified ? (
                              <StatusIndicator
                                label="DISQUALIFIED"
                                tone="danger"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  if (parentSession) {
                                    setDisqualifyTarget(parentSession);
                                    setDisqualifyReason(
                                      'Repeated AI-flagged integrity violations.'
                                    );
                                    setModalError('');
                                  }
                                }}
                                className="h-8 px-3 rounded-lg bg-danger-tint border border-danger-border hover:bg-danger hover:text-white hover:border-danger text-danger font-semibold text-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5" />
                                <span>Disqualify Candidate</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </SurfaceCard>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </section>

        {/* Right Column: Candidate Roster & Warning Tallies */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-foreground flex items-center gap-2">
              <User className="w-4 h-4 text-primary" />
              <span>Candidate Roster</span>
            </h2>
            <span className="text-xs font-mono tabular-nums text-muted">
              {sessions.length} total
            </span>
          </div>

          <SurfaceCard className="divide-y divide-border max-h-[72vh] overflow-y-auto">
            {sessions.length === 0 ? (
              <div className="p-8 text-center text-muted text-xs">
                No candidate exam sessions started yet.
              </div>
            ) : (
              sessions.map((s) => {
                const status = getSessionStatus(s);
                const warningCount = s.violationLogs.length;

                return (
                  <div key={s.id} className="p-4 space-y-3">
                    <div className="flex justify-between items-start gap-3">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-foreground truncate">
                          {s.candidate.fullName}
                        </h3>
                        <p className="text-xs text-muted truncate">
                          {s.candidate.email}
                        </p>
                      </div>

                      {status === 'DISQUALIFIED' ? (
                        <StatusIndicator label="DISQUALIFIED" tone="danger" />
                      ) : status === 'SUBMITTED' ? (
                        <StatusIndicator label="SUBMITTED" tone="ok" />
                      ) : (
                        <StatusIndicator label="ACTIVE" tone="live" pulse />
                      )}
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted font-medium">
                        Flagged Events
                      </span>
                      <span
                        className={`font-mono font-bold tabular-nums px-2 py-0.5 rounded-md border ${
                          warningCount >= 4
                            ? 'bg-danger-tint border-danger-border text-danger'
                            : warningCount > 0
                              ? 'bg-warning-tint border-warning-border text-warning'
                              : 'bg-surface-subtle border-border text-muted'
                        }`}
                      >
                        {warningCount}
                      </span>
                    </div>

                    {s.isDisqualified && s.disqualifyReason && (
                      <p className="text-[11px] text-danger bg-danger-tint border border-danger-border rounded-lg px-2.5 py-1.5">
                        {s.disqualifyReason}
                      </p>
                    )}

                    {!s.isDisqualified && !s.submittedAt && (
                      <button
                        type="button"
                        onClick={() => {
                          setDisqualifyTarget(s);
                          setDisqualifyReason(
                            'Manual educator disqualification.'
                          );
                          setModalError('');
                        }}
                        className="w-full h-8 rounded-lg bg-surface border border-border hover:border-danger-border hover:bg-danger-tint text-xs font-semibold text-muted hover:text-danger transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Disqualify</span>
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </SurfaceCard>
        </section>
      </div>

      {/* Disqualify Confirmation Modal */}
      <AnimatePresence>
        {disqualifyTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-foreground/45 backdrop-blur-xs"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="disqualify-modal-title"
              initial={
                shouldReduceMotion
                  ? { opacity: 1 }
                  : { opacity: 0, scale: 0.97, y: 8 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                shouldReduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.97, y: 8 }
              }
              transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
              className="bg-surface max-w-md w-full p-6 rounded-2xl border border-border shadow-xl space-y-5"
            >
              <div className="w-12 h-12 rounded-full bg-danger-tint border border-danger-border flex items-center justify-center text-danger mx-auto">
                <Ban className="w-6 h-6" />
              </div>

              <div className="text-center space-y-1.5">
                <h3
                  id="disqualify-modal-title"
                  className="text-lg font-bold text-foreground"
                >
                  Disqualify Candidate?
                </h3>
                <p className="text-muted text-xs sm:text-sm max-w-xs mx-auto">
                  This will immediately terminate the exam session for{' '}
                  <span className="text-foreground font-semibold">
                    {disqualifyTarget.candidate.fullName}
                  </span>
                  .
                </p>
              </div>

              {modalError && (
                <div className="p-3 rounded-lg bg-danger-tint border border-danger-border text-danger text-xs">
                  {modalError}
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="disqualify-reason"
                  className="block text-xs font-semibold text-foreground uppercase tracking-wider"
                >
                  Disqualification Reason
                </label>
                <textarea
                  id="disqualify-reason"
                  value={disqualifyReason}
                  onChange={(e) => setDisqualifyReason(e.target.value)}
                  placeholder="Specify the integrity violation or reason..."
                  className="w-full min-h-[84px] p-3 text-sm bg-surface border border-border rounded-lg text-foreground placeholder:text-muted-subtle focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
              </div>

              <div className="flex gap-3 pt-1">
                <TactileButton
                  type="button"
                  variant="secondary"
                  className="flex-1"
                  disabled={isSubmittingDisqualify}
                  onClick={() => {
                    setDisqualifyTarget(null);
                    setDisqualifyReason('');
                    setModalError('');
                  }}
                >
                  Cancel
                </TactileButton>
                <TactileButton
                  type="button"
                  variant="danger"
                  className="flex-1"
                  disabled={isSubmittingDisqualify || !disqualifyReason.trim()}
                  onClick={submitDisqualification}
                >
                  {isSubmittingDisqualify ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <Ban className="w-4 h-4" />
                      <span>Confirm Disqualify</span>
                    </>
                  )}
                </TactileButton>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Evidence Snapshot Lightbox Modal */}
      <AnimatePresence>
        {previewImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setPreviewImage(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-foreground/65 backdrop-blur-xs cursor-zoom-out"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Evidence Snapshot Preview"
              initial={
                shouldReduceMotion
                  ? { opacity: 1 }
                  : { opacity: 0, scale: 0.97 }
              }
              animate={{ opacity: 1, scale: 1 }}
              exit={
                shouldReduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.97 }
              }
              transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
              onClick={(e) => e.stopPropagation()}
              className="max-w-3xl w-full rounded-2xl border border-border bg-surface shadow-2xl overflow-hidden cursor-default"
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-surface">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Captured Violation Evidence
                </span>
                <button
                  type="button"
                  aria-label="Close snapshot preview"
                  onClick={() => setPreviewImage(null)}
                  className="p-1.5 rounded-lg border border-border bg-surface text-muted hover:text-foreground hover:bg-surface-subtle transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative w-full h-[65vh] bg-telemetry-bg flex items-center justify-center">
                {lightboxImageError ? (
                  <div className="flex flex-col items-center justify-center gap-2 text-telemetry-text/80 px-6 text-center">
                    <ImageOff className="w-8 h-8" />
                    <span className="text-sm font-medium">
                      Snapshot unavailable
                    </span>
                  </div>
                ) : (
                  <Image
                    src={previewImage}
                    alt="High-resolution proctor violation screen capture"
                    fill
                    unoptimized
                    sizes="(max-width: 768px) 100vw, 768px"
                    className="object-contain"
                    onError={() => setLightboxImageError(true)}
                  />
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
