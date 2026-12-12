'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import Webcam from 'react-webcam';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  CheckSquare,
  Eye,
  Loader2,
  Lock,
  Monitor,
  Play,
  Square,
} from 'lucide-react';
import { useAuth } from '@/app/AuthContext';
import {
  EDITORIAL_EASE,
  StatusIndicator,
  SurfaceCard,
  TactileButton,
} from '@/app/components/MotionPrimitives';

type SetupPhase = 'consent' | 'camera-check' | 'ready';

const SETUP_STEPS: { id: SetupPhase; stepNum: string; label: string }[] = [
  { id: 'consent', stepNum: '01', label: 'Consent' },
  { id: 'camera-check', stepNum: '02', label: 'Camera Check' },
  { id: 'ready', stepNum: '03', label: 'System Ready' },
];

const MONITORING_TERMS = [
  {
    icon: Camera,
    label: 'Webcam video',
    desc: 'Your front-facing camera will stream live throughout the exam.',
  },
  {
    icon: Eye,
    label: 'Face & gaze',
    desc: 'AI will track face position, gaze direction, and detect multiple people.',
  },
  {
    icon: Monitor,
    label: 'Screen focus',
    desc: 'Tab switches and window blur events are logged as violations.',
  },
  {
    icon: Lock,
    label: 'Fullscreen',
    desc: 'Fullscreen mode is enforced. Exiting will trigger a flag.',
  },
] as const;

function SetupLoadingFallback() {
  return (
    <div className="flex-grow flex flex-col justify-center items-center bg-background py-16 px-4 gap-3">
      <Loader2 className="w-7 h-7 text-primary animate-spin" />
      <span className="text-muted text-sm font-medium">
        Loading environment setup...
      </span>
    </div>
  );
}

function ExamSetupContent() {
  const { token } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const examId = searchParams.get('examId');
  const shouldReduceMotion = useReducedMotion();

  const [uiPhase, setUiPhase] = useState<SetupPhase>('consent');
  const [consentChecked, setConsentChecked] = useState(false);

  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [examTitle, setExamTitle] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState('');
  const webcamRef = useRef<Webcam>(null);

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

  useEffect(() => {
    if (!examId) {
      router.push('/candidate/dashboard');
      return;
    }
    if (!token) return;

    let cancelled = false;
    const fetchExam = async () => {
      try {
        const apiUrl =
          process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
        const res = await fetch(`${apiUrl}/api/exams/${examId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Failed to load exam details');
        const data = (await res.json()) as { title?: string };
        if (!cancelled) {
          setExamTitle(data.title || 'Proctored Exam');
        }
      } catch {
        if (!cancelled) {
          setError('Error loading exam information.');
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    fetchExam();
    return () => {
      cancelled = true;
    };
  }, [examId, token, router]);

  const requestCameraPermission = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false,
      });
      stream.getTracks().forEach((t) => t.stop());
      setHasPermission(true);
      setUiPhase('ready');
    } catch {
      setHasPermission(false);
      setError(
        'Camera access was denied. Please click the lock icon in your browser address bar, set Camera to "Allow", then try again.'
      );
    }
  };

  const handleStartExam = async () => {
    if (!hasPermission) {
      setError('Camera access is required to start.');
      return;
    }
    setIsStarting(true);
    setError('');

    try {
      const apiUrl =
        process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const res = await fetch(`${apiUrl}/api/sessions/start`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ examId }),
      });

      const data = (await res.json()) as { id?: string; message?: string };
      if (!res.ok || !data.id) {
        throw new Error(data.message || 'Failed to start exam session.');
      }

      try {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } catch {
        /* Fullscreen request may be declined or unsupported in some environments */
      }

      stopCameraStream();
      router.push(`/candidate/exam/${data.id}`);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Error starting session.';
      setError(message);
      setIsStarting(false);
    }
  };

  if (isLoading) {
    return <SetupLoadingFallback />;
  }

  const activeStepIndex = SETUP_STEPS.findIndex((s) => s.id === uiPhase);

  return (
    <div className="flex-grow flex flex-col bg-background px-4 sm:px-6 py-8 sm:py-12">
      <div className="max-w-4xl mx-auto w-full space-y-8">
        {/* Step Progress Indicator */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-muted-subtle">
              Pre-Exam Environment Setup
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-foreground mt-0.5">
              {examTitle || 'Proctored Exam'}
            </h1>
          </div>

          <div
            aria-label="Setup Progress"
            className="inline-flex items-center p-1 rounded-xl bg-surface-subtle border border-border self-start sm:self-auto"
          >
            {SETUP_STEPS.map((step, index) => {
              const isActive = step.id === uiPhase;
              const isCompleted = index < activeStepIndex;
              return (
                <div
                  key={step.id}
                  className="relative px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5"
                >
                  {isActive && (
                    <motion.span
                      layoutId="setup-step-pill"
                      transition={
                        shouldReduceMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 420, damping: 34 }
                      }
                      className="absolute inset-0 rounded-lg bg-surface border border-border"
                    />
                  )}
                  <span
                    className={`relative z-10 font-mono text-[11px] ${
                      isActive
                        ? 'text-primary'
                        : isCompleted
                          ? 'text-success'
                          : 'text-muted-subtle'
                    }`}
                  >
                    {isCompleted ? (
                      <CheckCircle2 className="w-3.5 h-3.5 inline" />
                    ) : (
                      step.stepNum
                    )}
                  </span>
                  <span
                    className={`relative z-10 ${
                      isActive
                        ? 'text-foreground'
                        : isCompleted
                          ? 'text-foreground'
                          : 'text-muted-subtle'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Phase Content */}
        <AnimatePresence mode="wait">
          {uiPhase === 'consent' && (
            <motion.div
              key="phase-consent"
              initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? undefined : { opacity: 0, y: -10 }}
              transition={{ duration: 0.28, ease: EDITORIAL_EASE }}
              className="max-w-xl mx-auto w-full"
            >
              <SurfaceCard className="overflow-hidden">
                <div className="px-6 pt-6 pb-5 border-b border-border space-y-2">
                  <StatusIndicator label="Proctoring Consent" tone="live" />
                  <h2 className="text-xl font-bold text-foreground">
                    Review Monitoring Terms
                  </h2>
                  <p className="text-muted text-sm">
                    Before proceeding, you must review and accept the following
                    assessment integrity rules.
                  </p>
                </div>

                <div className="px-6 py-5 space-y-3.5">
                  {MONITORING_TERMS.map(({ icon: Icon, label, desc }) => (
                    <div key={label} className="flex items-start gap-3 text-sm">
                      <div className="mt-0.5 w-8 h-8 rounded-lg bg-primary-tint border border-primary/20 flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4 text-primary" />
                      </div>
                      <div>
                        <span className="font-semibold text-foreground">
                          {label}:
                        </span>{' '}
                        <span className="text-muted">{desc}</span>
                      </div>
                    </div>
                  ))}

                  <div className="mt-2 p-3.5 rounded-xl bg-warning-tint border border-warning-border text-warning text-xs leading-relaxed">
                    Captured frames are processed transiently for integrity
                    checks only and are never shared with any third party.
                  </div>
                </div>

                <div className="px-6 pb-5">
                  <button
                    type="button"
                    onClick={() => setConsentChecked((v) => !v)}
                    aria-pressed={consentChecked}
                    className="flex items-start gap-3 text-sm text-foreground cursor-pointer w-full text-left p-3.5 rounded-xl bg-surface-subtle border border-border hover:border-border-strong transition-colors"
                  >
                    <span
                      className={`mt-0.5 shrink-0 transition-colors ${
                        consentChecked ? 'text-primary' : 'text-muted-subtle'
                      }`}
                    >
                      {consentChecked ? (
                        <CheckSquare className="w-5 h-5" />
                      ) : (
                        <Square className="w-5 h-5" />
                      )}
                    </span>
                    <span className="leading-relaxed">
                      I understand and agree that my webcam, screen activity,
                      and environment will be monitored during this exam for
                      academic integrity purposes.
                    </span>
                  </button>
                </div>

                <div className="px-6 pb-6">
                  <TactileButton
                    type="button"
                    variant="primary"
                    size="lg"
                    disabled={!consentChecked}
                    onClick={() => {
                      setError('');
                      setUiPhase('camera-check');
                    }}
                    className="w-full"
                  >
                    <span>Continue to Camera Check</span>
                    <ArrowRight className="w-4 h-4" />
                  </TactileButton>
                </div>
              </SurfaceCard>
            </motion.div>
          )}

          {uiPhase === 'camera-check' && (
            <motion.div
              key="phase-camera-check"
              initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? undefined : { opacity: 0, y: -10 }}
              transition={{ duration: 0.28, ease: EDITORIAL_EASE }}
              className="max-w-md mx-auto w-full"
            >
              <SurfaceCard className="p-6 sm:p-8 text-center space-y-6">
                <div className="w-14 h-14 rounded-2xl bg-primary-tint border border-primary/20 flex items-center justify-center mx-auto">
                  <Camera className="w-7 h-7 text-primary" />
                </div>

                <div className="space-y-2">
                  <h2 className="text-xl font-bold text-foreground">
                    Grant Camera Access
                  </h2>
                  <p className="text-muted text-sm leading-relaxed">
                    Click the button below. Your browser will display a
                    permission prompt — select{' '}
                    <strong className="text-foreground">Allow</strong> to verify
                    your webcam stream.
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="p-4 rounded-xl bg-danger-tint border border-danger-border text-danger text-xs text-left flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-semibold flex items-center gap-1">
                        <Lock className="w-3.5 h-3.5" /> Permission Required
                      </p>
                      <p className="leading-relaxed">{error}</p>
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  <TactileButton
                    type="button"
                    variant="primary"
                    size="lg"
                    onClick={requestCameraPermission}
                    className="w-full"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Allow Camera Access</span>
                  </TactileButton>

                  <button
                    type="button"
                    onClick={() => {
                      stopCameraStream();
                      setError('');
                      setUiPhase('consent');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-foreground transition-colors cursor-pointer py-1"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to consent terms</span>
                  </button>
                </div>
              </SurfaceCard>
            </motion.div>
          )}

          {uiPhase === 'ready' && (
            <motion.div
              key="phase-ready"
              initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? undefined : { opacity: 0, y: -10 }}
              transition={{ duration: 0.28, ease: EDITORIAL_EASE }}
              className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch"
            >
              {/* Left: Rules & Start CTA */}
              <div className="md:col-span-7 flex flex-col justify-between space-y-5">
                <SurfaceCard className="p-6 space-y-5 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
                    <div className="space-y-1">
                      <span className="text-xs font-mono uppercase tracking-wider text-muted-subtle">
                        Hardware &amp; Policy Check
                      </span>
                      <h2 className="text-lg font-bold text-foreground">
                        Proctoring Integrity Rules
                      </h2>
                    </div>
                    <StatusIndicator label="Camera Verified" tone="ok" pulse />
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-xl bg-danger-tint border border-danger-border text-danger text-sm flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <ul className="text-sm text-muted space-y-3 leading-relaxed">
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-foreground">
                          Webcam stream:
                        </strong>{' '}
                        Your camera must remain active. AI monitors for phones,
                        prohibited objects, and additional faces.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-foreground">
                          Tab lockdown:
                        </strong>{' '}
                        Navigating away logs a warning. Exceeding 5 warnings
                        triggers automatic submission.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-foreground">
                          Fullscreen enforcement:
                        </strong>{' '}
                        Exiting fullscreen triggers an integrity alert modal.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-foreground">
                          Environment:
                        </strong>{' '}
                        Well-lit, quiet room with only you visible in frame.
                      </span>
                    </li>
                  </ul>

                  <div className="pt-2 flex flex-wrap gap-2">
                    <StatusIndicator label="Webcam Ready" tone="ok" />
                    <StatusIndicator label="Browser Focus Ready" tone="live" />
                    <StatusIndicator label="Fullscreen Prepared" tone="neutral" />
                  </div>
                </SurfaceCard>

                <TactileButton
                  type="button"
                  variant="primary"
                  size="lg"
                  onClick={handleStartExam}
                  disabled={isStarting}
                  className="w-full h-12"
                >
                  {isStarting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Initiating Secure Session...</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" />
                      <span>Enter Fullscreen &amp; Start Exam</span>
                    </>
                  )}
                </TactileButton>
              </div>

              {/* Right: Webcam Viewport */}
              <div className="md:col-span-5">
                <SurfaceCard className="p-4 space-y-3 h-full flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground">
                        Live Camera Preview
                      </span>
                      <StatusIndicator label="Live" tone="ok" pulse />
                    </div>

                    <div className="w-full aspect-[4/3] rounded-xl border border-border-strong bg-telemetry-bg overflow-hidden relative">
                      <Webcam
                        ref={webcamRef}
                        audio={false}
                        screenshotFormat="image/jpeg"
                        screenshotQuality={0.7}
                        className="w-full h-full object-cover"
                        videoConstraints={{
                          width: 480,
                          height: 360,
                          facingMode: 'user',
                        }}
                      />
                      <div className="scan-line" aria-hidden="true" />
                      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
                        <span className="px-2 py-0.5 rounded-md bg-telemetry-bg/85 text-telemetry-text text-[11px] font-mono border border-white/10">
                          480x360 · FRONT CAM
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-muted text-center pt-1">
                    Ensure your face is centered and clearly illuminated before
                    entering the exam.
                  </p>
                </SurfaceCard>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

export default function ExamSetupPage() {
  return (
    <Suspense fallback={<SetupLoadingFallback />}>
      <ExamSetupContent />
    </Suspense>
  );
}
