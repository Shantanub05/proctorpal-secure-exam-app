'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import Webcam from 'react-webcam';
import { io, type Socket } from 'socket.io-client';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  Maximize2,
  Save,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '@/app/AuthContext';
import {
  EDITORIAL_EASE,
  StatusIndicator,
  SurfaceCard,
  TactileButton,
} from '@/app/components/MotionPrimitives';

interface Question {
  id: string;
  questionText: string;
  options: string[];
}

interface ExamSessionData {
  id: string;
  examId: string;
  startedAt: string;
  submittedAt: string | null;
  isDisqualified: boolean;
  disqualifyReason: string | null;
  exam: {
    title: string;
    duration: number;
  };
  answers: {
    questionId: string;
    selectedOption: number;
  }[];
}

interface ExamResponseData {
  id: string;
  title: string;
  duration: number;
  questions: Question[];
}

export default function CandidateExamPage() {
  const { token } = useAuth();
  const params = useParams<{ sessionId: string }>();
  const router = useRouter();
  const sessionId = params.sessionId;
  const shouldReduceMotion = useReducedMotion();

  const [session, setSession] = useState<ExamSessionData | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [activeQIndex, setActiveQIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<
    Record<string, number>
  >({});
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [tabWarnings, setTabWarnings] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(true);
  const [showWarningModal, setShowWarningModal] = useState(false);
  const [warningMessage, setWarningMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [proctorStatus, setProctorStatus] = useState({ live: false, message: 'Connecting to live proctoring…' });

  const webcamRef = useRef<Webcam>(null);
  const socketRef = useRef<Socket | null>(null);
  const isSubmittingRef = useRef(false);
  const warningAutoSubmitFiredRef = useRef(false);
  const timerAutoSubmitFiredRef = useRef(false);
  const handleAutoSubmitRef = useRef<
    ((reason?: string) => Promise<void>) | null
  >(null);

  const stopCameraStream = useCallback(() => {
    webcamRef.current?.stream?.getTracks().forEach((track) => track.stop());
    const videoEl = webcamRef.current?.video;
    if (videoEl && videoEl.srcObject instanceof MediaStream) {
      videoEl.srcObject.getTracks().forEach((track) => track.stop());
      videoEl.srcObject = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, [stopCameraStream]);

  const submitExam = useCallback(async () => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setError('');

    try {
      const apiUrl =
        process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const response = await fetch(`${apiUrl}/api/sessions/${sessionId}/submit`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to submit exam session');
      }

      stopCameraStream();
      setIsSubmitted(true);

      if (document.fullscreenElement) {
        document.exitFullscreen().catch((err) => console.warn(err));
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Error submitting exam.';
      setError(message);
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  }, [sessionId, token, stopCameraStream]);

  const handleAutoSubmit = useCallback(
    async (reason?: string) => {
      if (isSubmittingRef.current) return;
      console.warn('Auto submitting exam...', reason);
      await submitExam();
      stopCameraStream();
    },
    [submitExam, stopCameraStream]
  );

  // Keep auto submit ref updated cleanly
  useEffect(() => {
    handleAutoSubmitRef.current = handleAutoSubmit;
  }, [handleAutoSubmit]);

  // 1. Fetch Exam Session status & Questions
  useEffect(() => {
    if (!token || !sessionId) return;

    let cancelled = false;
    const fetchSession = async () => {
      try {
        const apiUrl =
          process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
        const response = await fetch(
          `${apiUrl}/api/sessions/${sessionId}/status`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );
        if (!response.ok) {
          throw new Error('Failed to load exam session');
        }
        const sessionData = (await response.json()) as ExamSessionData;

        if (cancelled) return;

        if (sessionData.submittedAt) {
          setIsSubmitted(true);
          setSession(sessionData);
          return;
        }

        if (sessionData.isDisqualified) {
          const reasonQuery = sessionData.disqualifyReason
            ? `?reason=${encodeURIComponent(sessionData.disqualifyReason)}`
            : '';
          router.push(`/candidate/exam/disqualified${reasonQuery}`);
          return;
        }

        const examResponse = await fetch(
          `${apiUrl}/api/exams/${sessionData.examId}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );
        if (!examResponse.ok) {
          throw new Error('Failed to load exam questions');
        }
        const examData = (await examResponse.json()) as ExamResponseData;

        if (cancelled) return;

        setSession(sessionData);
        setQuestions(examData.questions || []);

        const saved: Record<string, number> = {};
        sessionData.answers.forEach((ans) => {
          saved[ans.questionId] = ans.selectedOption;
        });
        setSelectedAnswers(saved);

        const start = new Date(sessionData.startedAt).getTime();
        const durationMs = sessionData.exam.duration * 60 * 1000;
        const elapsed = Date.now() - start;
        const remaining = Math.max(0, Math.floor((durationMs - elapsed) / 1000));

        setTimeLeft(remaining);
      } catch (err: unknown) {
        if (!cancelled) {
          const message =
            err instanceof Error ? err.message : 'Error loading examination.';
          setError(message);
        }
      }
    };

    fetchSession();
    return () => {
      cancelled = true;
    };
  }, [token, sessionId, router]);

  // 1b. Real-Time WebSockets Integration
  useEffect(() => {
    if (!token || !sessionId || isSubmitted || isSubmitting) return;

    const socketUrl =
      process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    const socket = io(socketUrl, {
      auth: {
        token,
      },
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('joinSession', { sessionId });
    });

    socket.on('disqualified', (data: { reason?: string }) => {
      const reasonText = data?.reason || 'Proctor integrity violation';
      console.warn('Disqualified via websocket:', reasonText);
      stopCameraStream();
      if (handleAutoSubmitRef.current) {
        void handleAutoSubmitRef.current(`Disqualified: ${reasonText}`);
      }
      router.push(
        `/candidate/exam/disqualified?reason=${encodeURIComponent(reasonText)}`
      );
    });

    socket.on('connect_error', (err) => {
      console.warn('Socket connection error:', err);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, sessionId, isSubmitted, isSubmitting, router, stopCameraStream]);

  // 1c. Background Webcam Frame Upload Loop (every 6 seconds)
  useEffect(() => {
    if (!token || !sessionId || !session || isSubmitted || isSubmitting) return;

    const controller = new AbortController();
    let paused = false;
    let scanning = false;
    const interval = setInterval(async () => {
      if (paused || scanning || !webcamRef.current) return;

      try {
        const imageSrc = webcamRef.current.getScreenshot();
        if (!imageSrc) return;
        scanning = true;

        const apiUrl =
          process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
        const response = await fetch(`${apiUrl}/api/proctor/frame`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            sessionId,
            image: imageSrc,
          }),
          signal: controller.signal,
        });

        if (response.ok) {
          const result = (await response.json()) as { status?: string; reason?: string; message?: string };
          if (controller.signal.aborted) return;
          if (result.status === 'INACTIVE') {
            stopCameraStream();
            router.push('/candidate/exam/disqualified');
          } else if (result.status === 'UNAVAILABLE') {
            paused = result.reason === 'disabled' || result.reason === 'limit';
            setProctorStatus({ live: false, message: result.message || 'Live proctoring is unavailable.' });
          } else if (result.status === 'OK' || result.status === 'FLAGGED') {
            setProctorStatus({ live: true, message: '' });
          }
        } else {
          setProctorStatus({ live: false, message: 'Live proctoring is temporarily unavailable.' });
        }
      } catch {
        if (!controller.signal.aborted) {
          setProctorStatus({ live: false, message: 'Live proctoring is temporarily unavailable.' });
        }
      } finally {
        scanning = false;
      }
    }, 6000);

    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [
    token,
    sessionId,
    session,
    isSubmitted,
    isSubmitting,
    router,
    stopCameraStream,
  ]);

  // 2. Countdown Timer Loop
  const isTimerActive =
    timeLeft !== null && timeLeft > 0 && !isSubmitted && !isSubmitting;

  useEffect(() => {
    if (!isTimerActive) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev !== null && prev > 0 ? prev - 1 : prev));
    }, 1000);

    return () => clearInterval(timer);
  }, [isTimerActive]);

  useEffect(() => {
    if (
      timeLeft === 0 &&
      session &&
      !isSubmitted &&
      !isSubmitting &&
      !timerAutoSubmitFiredRef.current
    ) {
      timerAutoSubmitFiredRef.current = true;
      void handleAutoSubmit('Exam duration elapsed');
    }
  }, [timeLeft, session, isSubmitted, isSubmitting, handleAutoSubmit]);

  // 3. Security Warning Handler (pure state updates; auto-submit runs in effect below)
  const triggerSecurityWarning = useCallback((msg: string) => {
    setTabWarnings((prev) => prev + 1);
    setWarningMessage(msg);
    setShowWarningModal(true);
  }, []);

  // Auto-submit when warnings exceed 5 (outside state updater for React 19 StrictMode safety)
  useEffect(() => {
    if (
      tabWarnings > 5 &&
      !isSubmitted &&
      !isSubmitting &&
      !warningAutoSubmitFiredRef.current
    ) {
      warningAutoSubmitFiredRef.current = true;
      void handleAutoSubmit(
        'Disqualified: Exceeded maximum allowed window violation warnings.'
      );
    }
  }, [tabWarnings, isSubmitted, isSubmitting, handleAutoSubmit]);

  // 4. Security Listeners (Fullscreen, Tab switches, copy-paste blocks)
  useEffect(() => {
    if (!session || isSubmitted || isSubmitting) return;

    const handleFullscreenChange = () => {
      if (document.fullscreenElement === null) {
        setIsFullscreen(false);
        triggerSecurityWarning(
          'Fullscreen exit detected. You must remain in fullscreen mode during the exam.'
        );
      } else {
        setIsFullscreen(true);
      }
    };

    const handleWindowBlur = () => {
      triggerSecurityWarning(
        'Tab or window switch detected. Navigating away from the exam workspace is prohibited.'
      );
    };

    const handleContextMenu = (e: MouseEvent) => e.preventDefault();
    const handleCopyPaste = (e: ClipboardEvent) => e.preventDefault();

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleCopyPaste);
    document.addEventListener('paste', handleCopyPaste);
    document.addEventListener('cut', handleCopyPaste);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleCopyPaste);
      document.removeEventListener('paste', handleCopyPaste);
      document.removeEventListener('cut', handleCopyPaste);
    };
  }, [session, isSubmitted, isSubmitting, triggerSecurityWarning]);

  const requestFullscreen = async () => {
    try {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      }
    } catch (e) {
      console.warn('Could not re-enter fullscreen', e);
    }
  };

  // 5. Select & Auto-Save Answer
  const handleSelectOption = async (
    questionId: string,
    optionIndex: number
  ) => {
    if (isSubmitted || isSubmitting) return;

    setSelectedAnswers((prev) => ({ ...prev, [questionId]: optionIndex }));

    try {
      const apiUrl =
        process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      await fetch(`${apiUrl}/api/sessions/${sessionId}/answers`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          questionId,
          selectedOption: optionIndex,
        }),
      });
    } catch (e) {
      console.error('Failed to auto-save answer', e);
    }
  };

  // 6. Manual Submit
  const handleManualSubmit = async () => {
    if (isSubmitting) return;
    const confirmed = window.confirm(
      'Are you sure you want to submit your exam? You cannot change answers after submission.'
    );
    if (!confirmed) return;

    await submitExam();
    stopCameraStream();
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs
      .toString()
      .padStart(2, '0')}`;
  };

  // Loading State (prevents "Question 1 of 0" flash)
  if (!session && !error && !isSubmitted) {
    return (
      <div className="flex-1 flex flex-col justify-center items-center px-6 py-16 bg-background">
        <SurfaceCard className="p-8 max-w-sm w-full text-center space-y-4">
          <Loader2 className="w-8 h-8 text-primary animate-spin mx-auto" />
          <div className="space-y-1">
            <h2 className="text-base font-bold text-foreground">
              Preparing Exam Workspace
            </h2>
            <p className="text-xs text-muted">
              Loading your exam session...
            </p>
          </div>
        </SurfaceCard>
      </div>
    );
  }

  // Error Recovery State when session failed to load
  if (!session && error && !isSubmitted) {
    return (
      <div className="flex-1 flex flex-col justify-center items-center px-6 py-16 bg-background">
        <SurfaceCard className="p-8 max-w-md w-full text-center space-y-5">
          <div className="w-12 h-12 rounded-xl bg-danger-tint border border-danger-border flex items-center justify-center text-danger mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-foreground">
              Unable to Load Session
            </h2>
            <p className="text-sm text-muted">{error}</p>
          </div>
          <TactileButton
            type="button"
            variant="primary"
            size="md"
            onClick={() => router.push('/candidate/dashboard')}
            className="w-full"
          >
            Return to Candidate Dashboard
          </TactileButton>
        </SurfaceCard>
      </div>
    );
  }

  // 7. Success Submission Screen
  if (isSubmitted) {
    return (
      <div className="flex-1 flex flex-col justify-center items-center px-6 py-16 bg-background text-center">
        <SurfaceCard className="max-w-md w-full p-8 space-y-6">
          <div className="w-14 h-14 rounded-2xl bg-success-tint border border-success-border flex items-center justify-center text-success mx-auto">
            <Award className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <StatusIndicator label="Submission Recorded" tone="ok" />
            <h2 className="text-2xl font-bold text-foreground pt-1">
              Exam Submitted
            </h2>
            <p className="text-muted text-sm leading-relaxed">
              Your responses for{' '}
              <strong className="text-foreground">
                {session?.exam.title || 'this assessment'}
              </strong>{' '}
              have been securely saved and submitted.
            </p>
          </div>
          <TactileButton
            type="button"
            variant="primary"
            size="lg"
            onClick={() => router.push('/candidate/dashboard')}
            className="w-full"
          >
            Return to Dashboard
          </TactileButton>
        </SurfaceCard>
      </div>
    );
  }

  const activeQuestion = questions[activeQIndex];
  const isLastQuestion =
    questions.length > 0 && activeQIndex === questions.length - 1;
  const answeredCount = Object.keys(selectedAnswers).length;
  const isLowTime = timeLeft !== null && timeLeft < 300;

  return (
    <div className="flex-1 flex flex-col lg:flex-row max-w-7xl mx-auto w-full px-4 sm:px-6 py-6 sm:py-8 gap-6 items-stretch select-none">
      {/* Main Question Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <SurfaceCard className="flex-1 flex flex-col justify-between p-5 sm:p-8 space-y-6">
          <div className="space-y-6">
            {/* Assessment Header */}
            <div className="flex flex-wrap justify-between items-center gap-4 border-b border-border pb-5">
              <div className="min-w-0 space-y-1">
                <span className="text-xs font-mono uppercase tracking-wider text-muted-subtle">
                  Proctored Assessment
                </span>
                <h1 className="text-xl sm:text-2xl font-bold text-foreground truncate">
                  {session?.exam.title}
                </h1>
                <p className="text-xs font-mono text-muted">
                  Question {questions.length > 0 ? activeQIndex + 1 : 0} of{' '}
                  {questions.length} · {answeredCount} answered
                </p>
              </div>

              {timeLeft !== null && (
                <div
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border text-sm font-mono font-semibold tabular-nums ${
                    isLowTime
                      ? 'bg-danger-tint border-danger-border text-danger'
                      : 'bg-surface-subtle border-border text-foreground'
                  }`}
                >
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>{formatTime(timeLeft)}</span>
                </div>
              )}
            </div>

            {error && (
              <div
                role="alert"
                className="p-4 rounded-xl bg-danger-tint border border-danger-border text-danger text-sm flex items-center gap-2.5"
              >
                <AlertCircle className="w-5 h-5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Active Question Display */}
            <AnimatePresence mode="wait">
              {activeQuestion ? (
                <motion.div
                  key={activeQuestion.id}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
                  className="space-y-6"
                >
                  <div className="space-y-2">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-surface-subtle border border-border text-xs font-mono font-semibold text-muted">
                      Q{activeQIndex + 1}
                    </span>
                    <h2 className="text-base sm:text-lg font-semibold text-foreground leading-relaxed">
                      {activeQuestion.questionText}
                    </h2>
                  </div>

                  <div className="space-y-3">
                    {activeQuestion.options.map((option, optIdx) => {
                      const isSelected =
                        selectedAnswers[activeQuestion.id] === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() =>
                            handleSelectOption(activeQuestion.id, optIdx)
                          }
                          className={`w-full p-4 rounded-xl border text-left text-sm font-medium transition-colors flex items-center gap-3.5 cursor-pointer ${
                            isSelected
                              ? 'bg-primary-tint border-primary text-foreground'
                              : 'bg-surface border-border text-muted hover:border-border-strong hover:text-foreground hover:bg-surface-subtle/60'
                          }`}
                        >
                          <span
                            className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 text-xs font-mono font-semibold ${
                              isSelected
                                ? 'bg-primary border-primary text-white'
                                : 'bg-surface-subtle border-border text-muted'
                            }`}
                          >
                            {String.fromCharCode(65 + optIdx)}
                          </span>
                          <span className="flex-1 leading-relaxed">
                            {option}
                          </span>
                          {isSelected && (
                            <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              ) : (
                <div className="p-6 rounded-xl bg-surface-subtle border border-border text-sm text-muted">
                  No questions found for this assessment.
                </div>
              )}
            </AnimatePresence>
          </div>

          {/* Navigation & Submission Controls */}
          <div className="flex justify-between items-center border-t border-border pt-5 gap-4">
            <TactileButton
              type="button"
              variant="secondary"
              size="md"
              disabled={activeQIndex === 0}
              onClick={() => setActiveQIndex((p) => p - 1)}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Previous</span>
            </TactileButton>

            {isLastQuestion ? (
              <TactileButton
                type="button"
                variant="primary"
                size="md"
                onClick={handleManualSubmit}
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>Submit Exam</span>
                  </>
                )}
              </TactileButton>
            ) : (
              <TactileButton
                type="button"
                variant="primary"
                size="md"
                disabled={questions.length === 0}
                onClick={() => setActiveQIndex((p) => p + 1)}
              >
                <span>Next</span>
                <ArrowRight className="w-4 h-4" />
              </TactileButton>
            )}
          </div>
        </SurfaceCard>
      </div>

      {/* Sidebar: Live Webcam, Integrity Telemetry & Question Navigator */}
      <aside className="w-full lg:w-80 flex flex-col gap-5 shrink-0">
        {/* Live Webcam Viewport (Telemetry dark frame exception) */}
        <SurfaceCard className="p-4 bg-surface-subtle space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              Proctoring Feed
            </span>
            <StatusIndicator
              label={proctorStatus.live ? 'AI Live' : 'Camera Preview'}
              tone={proctorStatus.live ? 'ok' : 'warning'}
              pulse={proctorStatus.live}
            />
          </div>
          {proctorStatus.message && <p role="status" className="text-xs text-muted">{proctorStatus.message}</p>}

          <div className="rounded-xl overflow-hidden border border-border-strong bg-telemetry-bg relative aspect-[4/3]">
            <Webcam
              ref={webcamRef}
              audio={false}
              screenshotFormat="image/jpeg"
              screenshotQuality={0.7}
              className="w-full h-full object-cover absolute inset-0"
              videoConstraints={{ width: 480, height: 360, facingMode: 'user' }}
            />
            <div className="scan-line" aria-hidden="true" />
            <div className="absolute inset-x-2.5 top-2.5 flex items-center justify-between pointer-events-none">
              <span className="text-[10px] uppercase font-mono font-bold tracking-wider bg-danger text-white px-2 py-0.5 rounded-full flex items-center gap-1">
                <Camera className="w-3 h-3" />
                Camera On
              </span>
              {proctorStatus.live && (
                <span className="text-[10px] uppercase font-mono font-semibold tracking-wider bg-telemetry-bg/85 text-telemetry-text px-2 py-0.5 rounded-full border border-white/15 flex items-center gap-1">
                  <Eye className="w-3 h-3" />
                  6s Sync
                </span>
              )}
            </div>
          </div>
        </SurfaceCard>

        {/* Integrity Telemetry Panel */}
        <SurfaceCard className="p-5 bg-surface-subtle space-y-4">
          <h3 className="font-bold text-xs uppercase text-muted tracking-wider flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-primary" />
            <span>Integrity Panel</span>
          </h3>

          <div className="space-y-3">
            <div className="flex justify-between items-center text-sm">
              <span className="text-muted">Violation Warnings</span>
              <span
                className={`font-mono font-bold px-2.5 py-0.5 rounded-lg border text-xs tabular-nums ${
                  tabWarnings > 3
                    ? 'bg-danger-tint border-danger-border text-danger'
                    : tabWarnings > 0
                      ? 'bg-warning-tint border-warning-border text-warning'
                      : 'bg-surface border-border text-foreground'
                }`}
              >
                {tabWarnings} / 5
              </span>
            </div>

            <div className="flex justify-between items-center text-sm">
              <span className="text-muted">Screen Status</span>
              <StatusIndicator
                label={isFullscreen ? 'Fullscreen' : 'Windowed'}
                tone={isFullscreen ? 'ok' : 'danger'}
                pulse={!isFullscreen}
              />
            </div>
          </div>
        </SurfaceCard>

        {/* Question Navigator */}
        <SurfaceCard className="p-5 bg-surface-subtle space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-xs uppercase text-muted tracking-wider">
              Exam Overview
            </h3>
            <span className="text-xs font-mono text-muted-subtle tabular-nums">
              {answeredCount}/{questions.length}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {questions.map((q, idx) => {
              const isActive = activeQIndex === idx;
              const isAnswered = selectedAnswers[q.id] !== undefined;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setActiveQIndex(idx)}
                  className={`relative w-9 h-9 rounded-lg flex items-center justify-center text-xs font-mono font-semibold border transition-colors cursor-pointer ${
                    isActive
                      ? 'border-primary text-white'
                      : isAnswered
                        ? 'bg-success-tint border-success-border text-success'
                        : 'bg-surface border-border text-muted hover:border-border-strong hover:text-foreground'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="exam-q-active"
                      transition={
                        shouldReduceMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 450, damping: 34 }
                      }
                      className="absolute inset-0 rounded-[7px] bg-primary"
                    />
                  )}
                  <span className="relative z-10">{idx + 1}</span>
                </button>
              );
            })}
          </div>
        </SurfaceCard>
      </aside>

      {/* Integrity Violation Modal Dialog */}
      <AnimatePresence>
        {showWarningModal && (
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={shouldReduceMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-foreground/45 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="security-alert-title"
          >
            <motion.div
              initial={
                shouldReduceMotion ? false : { opacity: 0, scale: 0.96, y: 8 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                shouldReduceMotion ? undefined : { opacity: 0, scale: 0.96, y: 8 }
              }
              transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
              className="w-full max-w-md"
            >
              <SurfaceCard className="p-6 sm:p-7 border-danger-border text-center space-y-5 shadow-lg">
                <div className="w-12 h-12 rounded-2xl bg-danger-tint border border-danger-border flex items-center justify-center text-danger mx-auto">
                  <ShieldAlert className="w-6 h-6" />
                </div>

                <div className="space-y-2.5">
                  <h3
                    id="security-alert-title"
                    className="text-lg font-bold text-foreground"
                  >
                    Security Integrity Alert
                  </h3>
                  <p className="text-muted text-sm leading-relaxed">
                    {warningMessage}
                  </p>
                  <div className="inline-block text-danger text-xs font-mono font-semibold bg-danger-tint py-1.5 px-3 rounded-lg border border-danger-border">
                    Warnings: {tabWarnings} of 5 (auto-submit at 6)
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 pt-1">
                  {!isFullscreen && (
                    <TactileButton
                      type="button"
                      variant="danger"
                      size="md"
                      onClick={requestFullscreen}
                      className="w-full"
                    >
                      <Maximize2 className="w-4 h-4" />
                      <span>Re-enter Fullscreen</span>
                    </TactileButton>
                  )}
                  <TactileButton
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={() => setShowWarningModal(false)}
                    disabled={!isFullscreen}
                    className="w-full"
                  >
                    I Understand and Will Comply
                  </TactileButton>
                </div>
              </SurfaceCard>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
