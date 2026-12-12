'use client';

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import Image from 'next/image';
import Link from 'next/link';
import Webcam from 'react-webcam';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Camera,
  CameraOff,
  CheckCircle2,
  CheckSquare,
  Download,
  Loader2,
  Maximize,
  Play,
  RotateCcw,
  ShieldCheck,
  Square,
  Terminal,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { AppHeader } from '../components/AppHeader';
import { BrandMark } from '../components/BrandMark';
import {
  EDITORIAL_EASE,
  StatusIndicator,
  SurfaceCard,
  TactileButton,
} from '../components/MotionPrimitives';

const MAX_DEMO_SCANS = 15;
const TRIAL_DURATION_MS = 60_000;
const SCAN_INTERVAL_MS = 3_150;
const CAMERA_CHECK_MS = 250;
const TRIAL_START_TIMEOUT_MS = 15_000;
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
const MAX_DEMO_SECONDS = 120;

interface DemoProctorDetails {
  faceCount: number;
  yaw: number;
  pitch: number;
  detectedLabels: string[];
  warning?: string;
}

interface DemoProctorResult {
  mode: 'live' | 'simulation';
  reason?: string;
  status: 'OK' | 'FLAGGED';
  violations: string[];
  details: DemoProctorDetails;
}

type TrialStatus = 'idle' | 'starting' | 'live' | 'ended';

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element;
  webkitExitFullscreen?: () => void;
};

function fullscreenElement() {
  return document.fullscreenElement || (document as FullscreenDocument).webkitFullscreenElement;
}

function exitDemoFullscreen() {
  const browserDocument = document as FullscreenDocument;
  if (browserDocument.fullscreenElement) {
    void browserDocument.exitFullscreen().catch(() => {});
  } else if (browserDocument.webkitFullscreenElement) {
    browserDocument.webkitExitFullscreen?.();
  }
}

interface LogEntry {
  id: number;
  text: string;
  type: 'info' | 'warn' | 'alert';
  time: string;
}

interface JournalEntry {
  time: string;
  type: string;
  details: string;
}

interface FlaggedFrame {
  scan: number;
  time: string;
  image: string;
  violations: string[];
}

interface MockQuestion {
  id: number;
  question: string;
  options: string[];
  correct: string;
}

const MOCK_QUESTIONS: MockQuestion[] = [
  {
    id: 1,
    question:
      'Which of the following describes the key purpose of identity verification in proctoring?',
    options: [
      'A) To measure candidate typing speed and keystroke patterns.',
      'B) To verify that the person taking the test matches the authorized registered student.',
      "C) To evaluate the system specifications of the candidate's browser.",
      'D) To store copy-paste actions inside a secure cloud server database.',
    ],
    correct: 'B',
  },
  {
    id: 2,
    question:
      'What is the recommended fallback behavior if internet speed drops during a remote exam session?',
    options: [
      'A) Automatically terminate the session and flag the student as disqualified.',
      'B) Upload continuous heavy video feeds at lower resolution to save bandwidth.',
      'C) Process lightweight periodic snapshots instead of heavy continuous video feeds.',
      'D) Allow the student to use external mobile devices to upload answers.',
    ],
    correct: 'C',
  },
  {
    id: 3,
    question:
      "In computer vision, what does analyzing 'Yaw' and 'Pitch' angles of a candidate's face indicate?",
    options: [
      "A) The candidate's typing dynamics and mouse movement speed.",
      'B) Whether the candidate is looking away from the viewport to read side sheets.',
      'C) The volume of external background conversations in the testing room.',
      "D) The security level of the browser's fullscreen window focus.",
    ],
    correct: 'B',
  },
];

const emptySubscribe = () => () => {};
function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

function formatTimeNow(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function DemoPage() {
  const isClient = useIsClient();

  // Step: 1 (Consent), 2 (Baseline Capture), 3 (Active Exam Sandbox), 4 (Summary Report)
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const logIdRef = useRef(1);

  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  const [demoConsented, setDemoConsented] = useState(false);
  const [showCameraStep, setShowCameraStep] = useState(false);
  const [error, setError] = useState('');

  const webcamRef = useRef<Webcam>(null);

  const [registeredFace, setRegisteredFace] =
    useState<DemoProctorDetails | null>(null);

  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<
    Record<number, string>
  >({});
  const [showFocusWarning, setShowFocusWarning] = useState(false);
  const [examFinished, setExamFinished] = useState(false);

  const [logs, setLogs] = useState<LogEntry[]>(() => [
    {
      id: 1,
      text: 'System initialized. Ready for camera consent check.',
      type: 'info',
      time: '--:--:--',
    },
  ]);
  const [liveResults, setLiveResults] = useState<DemoProctorResult | null>(
    null,
  );
  const [sessionDuration, setSessionDuration] = useState(0);
  const [scanCount, setScanCount] = useState(0);
  const [journal, setJournal] = useState<JournalEntry[]>([]);
  const [flaggedFrames, setFlaggedFrames] = useState<FlaggedFrame[]>([]);
  const [reportMessage, setReportMessage] = useState('');

  const [trialStatus, setTrialStatus] = useState<TrialStatus>('idle');
  const [trialMessage, setTrialMessage] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenMessage, setFullscreenMessage] = useState('');
  const trialRequested = trialStatus === 'starting' || trialStatus === 'live';
  const finishedRef = useRef(false);
  const consoleContainerRef = useRef<HTMLDivElement>(null);

  const addLog = useCallback(
    (text: string, type: 'info' | 'warn' | 'alert' = 'info') => {
      logIdRef.current += 1;
      const entry: LogEntry = {
        id: logIdRef.current,
        text,
        type,
        time: formatTimeNow(),
      };
      setLogs((prev) => [...prev, entry]);
    },
    [],
  );

  const stopCameraStream = useCallback(() => {
    const webcam = webcamRef.current;
    if (!webcam) return;
    const stream = webcam.stream;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
    }
    const video = webcam.video;
    if (video && video.srcObject instanceof MediaStream) {
      video.srcObject.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
    }
  }, []);

  const handleFinishExam = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    stopCameraStream();
    exitDemoFullscreen();
    setExamFinished(true);
    addLog('Mock exam sheet submitted. Summarizing journal logs...', 'info');
    setStep(4);
  }, [addLog, stopCameraStream]);

  useEffect(() => {
    const onFullscreenChange = () => setIsFullscreen(Boolean(fullscreenElement()));
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
      stopCameraStream();
      exitDemoFullscreen();
    };
  }, [stopCameraStream]);

  const enterFullscreen = async () => {
    if (fullscreenElement()) return;
    setFullscreenMessage('');
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => void;
    };
    try {
      if (root.requestFullscreen && document.fullscreenEnabled) {
        await root.requestFullscreen();
      } else if (root.webkitRequestFullscreen) {
        root.webkitRequestFullscreen();
      } else {
        setFullscreenMessage('Fullscreen is unavailable in this browser. You can continue here.');
      }
    } catch {
      setFullscreenMessage('The browser blocked fullscreen. You can continue here or try again.');
    }
  };

  // Check existing camera permission state asynchronously (never auto-advances to Step 2)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.permissions) return;

    let active = true;
    let permissionStatus: PermissionStatus | null = null;

    navigator.permissions
      .query({ name: 'camera' as PermissionName })
      .then((result) => {
        if (!active) return;
        permissionStatus = result;
        if (result.state === 'granted') {
          setHasPermission(true);
          addLog(
            'Browser camera permission already granted. Camera remains off until Start Camera is clicked.',
            'info',
          );
        } else if (result.state === 'denied') {
          setHasPermission(false);
          setError(
            'Camera access is blocked in your browser. Click the lock icon in the address bar to reset permissions, then reload.',
          );
          addLog(
            'Camera access is blocked. User must reset browser permissions.',
            'alert',
          );
        }

        result.onchange = () => {
          if (!active) return;
          if (result.state === 'granted') {
            setHasPermission(true);
            setError('');
          } else if (result.state === 'denied') {
            setHasPermission(false);
            setError(
              'Camera access is blocked in your browser. Reset permissions and reload.',
            );
          }
        };
      })
      .catch(() => {
        // Permissions API unavailable — fall back to explicit button
      });

    return () => {
      active = false;
      if (permissionStatus) {
        permissionStatus.onchange = null;
      }
    };
  }, [addLog]);

  // Session duration timer in Step 3
  useEffect(() => {
    if (step !== 3 || examFinished) return;
    const timerId = setInterval(() => {
      setSessionDuration((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timerId);
  }, [step, examFinished]);

  // Scroll diagnostics console container internally
  useEffect(() => {
    if (consoleContainerRef.current) {
      consoleContainerRef.current.scrollTop =
        consoleContainerRef.current.scrollHeight;
    }
  }, [logs]);

  // Window Focus (Blur) monitor in Step 3
  useEffect(() => {
    if (step !== 3 || examFinished) return;

    const handleBlur = () => {
      setShowFocusWarning(true);
      const timeStr = formatTimeNow();
      addLog('Focus Violation: Exit from exam viewport detected.', 'alert');
      setJournal((prev) => [
        ...prev,
        {
          time: timeStr,
          type: 'Window Focus Lost',
          details: 'Candidate switched tabs or clicked outside the exam sheet.',
        },
      ]);
    };

    window.addEventListener('blur', handleBlur);
    return () => window.removeEventListener('blur', handleBlur);
  }, [step, examFinished, addLog]);

  // 2-minute hard timeout: auto-submit the exam
  useEffect(() => {
    if (step !== 3 || examFinished) return;
    if (sessionDuration >= MAX_DEMO_SECONDS) {
      const timeoutId = setTimeout(() => {
        addLog(
          'Demo session time limit reached (2 min). Auto-submitting...',
          'warn',
        );
        handleFinishExam();
      }, 0);
      return () => clearTimeout(timeoutId);
    }
  }, [sessionDuration, step, examFinished, addLog, handleFinishExam]);

  useEffect(() => {
    if (step !== 3 || examFinished || !trialRequested) return;

    const controller = new AbortController();
    let token: string | undefined;
    let scans = 0;
    let nextScan: ReturnType<typeof setTimeout>;
    let expiry: ReturnType<typeof setTimeout>;

    const endTrial = (message: string, showReport = false) => {
      controller.abort();
      clearTimeout(nextScan);
      clearTimeout(expiry);
      setTrialStatus(token ? 'ended' : 'idle');
      setLiveResults(null);
      setTrialMessage(message);
      addLog(message, 'info');
      if (showReport) {
        setReportMessage(message);
        handleFinishExam();
      }
    };

    const scan = async () => {
      if (controller.signal.aborted || finishedRef.current) return;
      const webcam = webcamRef.current;
      const image = webcam?.video && webcam.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
        ? webcam.getScreenshot()
        : null;
      if (!image) {
        setTrialMessage('Waiting for the camera to produce a frame…');
        nextScan = setTimeout(scan, CAMERA_CHECK_MS);
        return;
      }

      try {
        if (!token) {
          setTrialMessage('Connecting to live Rekognition…');
          const response = await fetch(`${API_URL}/api/proctor/demo/trial`, {
            method: 'POST',
            signal: controller.signal,
          });
          if (!response.ok) throw new Error('Trial could not start');
          const trial = (await response.json()) as { token?: string; warning?: string };
          if (controller.signal.aborted) return;
          if (!trial.token) {
            endTrial(trial.warning || 'Live scanning is unavailable. Simulation is active.');
            return;
          }

          token = trial.token;
          clearTimeout(expiry);
          expiry = setTimeout(() => endTrial(
            'The live trial reached its time limit.',
            true,
          ), TRIAL_DURATION_MS);
          setTrialStatus('live');
          setTrialMessage('Sending the first live scan…');
          addLog('Live AWS Rekognition trial started.', 'info');
        }

        const startedAt = performance.now();
        const response = await fetch(`${API_URL}/api/proctor/demo`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image, trialToken: token }),
          signal: controller.signal,
        });
        if (!response.ok) throw new Error('Live scan failed');
        const result = (await response.json()) as DemoProctorResult;
        if (controller.signal.aborted) return;
        if (result.mode !== 'live') {
          if (result.reason === 'interval') {
            nextScan = setTimeout(scan, CAMERA_CHECK_MS);
          } else if (result.reason === 'limit' || result.reason === 'expired') {
            endTrial(result.details.warning || 'The live trial ended.', true);
          } else {
            endTrial(`${result.details.warning || 'Live scanning is unavailable.'} Simulation resumed.`);
          }
          return;
        }

        scans += 1;
        setScanCount(scans);
        setLiveResults(result);
        setTrialMessage(`Live scan ${scans} of ${MAX_DEMO_SCANS} completed.`);
        addLog(`Live scan #${scans}: ${result.details.faceCount} face(s) detected.`, 'info');
        const time = formatTimeNow();
        if (result.status === 'FLAGGED') {
          const frame = { scan: scans, time, image, violations: result.violations };
          setFlaggedFrames((prev) => [...prev, frame]);
        }
        for (const violation of result.violations) {
          addLog(`Flagged violation: ${violation}`, 'warn');
          setJournal((prev) =>
            prev.at(-1)?.type === violation ? prev : [
              ...prev,
              { time, type: violation, details: 'Flagged by a live Rekognition scan.' },
            ],
          );
        }

        if (scans >= MAX_DEMO_SCANS) {
          endTrial(`Live trial complete. ${scans} scans finished.`, true);
        } else {
          nextScan = setTimeout(scan, Math.max(0, SCAN_INTERVAL_MS - (performance.now() - startedAt)));
        }
      } catch {
        if (!controller.signal.aborted) {
          endTrial(token
            ? 'The live scan failed. Simulation resumed.'
            : 'Could not reach live proctoring. Check your connection and try again.');
        }
      }
    };

    expiry = setTimeout(() => endTrial('Could not start the live trial. Check the camera preview and try again.'), TRIAL_START_TIMEOUT_MS);
    nextScan = setTimeout(scan, 0);
    return () => {
      controller.abort();
      clearTimeout(nextScan);
      clearTimeout(expiry);
    };
  }, [step, examFinished, trialRequested, addLog, handleFinishExam]);

  const handleRequestCamera = async () => {
    setIsRequestingPermission(true);
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((track) => track.stop());
      setHasPermission(true);
      addLog('Camera access granted by user.', 'info');
      setStep(2);
    } catch (err) {
      console.error('Camera permission denied:', err);
      setHasPermission(false);
      setError(
        'Webcam access was denied. Please grant camera permission to run the demo.',
      );
      addLog('Camera access denied or hardware not found.', 'alert');
    } finally {
      setIsRequestingPermission(false);
    }
  };

  const startDemo = (live: boolean) => {
    if (!webcamRef.current?.getScreenshot()) {
      setError('Wait for the camera preview before continuing.');
      return;
    }

    setError('');
    setRegisteredFace({ faceCount: 1, yaw: 0, pitch: 0, detectedLabels: [] });
    void enterFullscreen();
    if (live) {
      setTrialStatus('starting');
      setTrialMessage('Waiting for the camera to produce a frame…');
    } else {
      addLog('Camera preview checked locally. Simulation started.', 'info');
    }
    setStep(3);
  };

  const handleAnswer = (optionLetter: string) => {
    setSelectedAnswers((prev) => ({
      ...prev,
      [currentQuestion]: optionLetter,
    }));
    addLog(
      `Mock Question ${currentQuestion + 1} answered: ${optionLetter}`,
      'info',
    );
  };

  const calculateIntegrityScore = () => {
    const penaltyPerViolation = 15;
    return Math.max(0, 100 - journal.length * penaltyPerViolation);
  };

  const handleTurnOffCamera = useCallback(() => {
    stopCameraStream();
    finishedRef.current = false;
    exitDemoFullscreen();
    setFullscreenMessage('');
    setTrialStatus('idle');
    setTrialMessage('');
    setExamFinished(false);
    setShowFocusWarning(false);
    setShowCameraStep(false);
    setRegisteredFace(null);
    setSessionDuration(0);
    setScanCount(0);
    setJournal([]);
    setFlaggedFrames([]);
    setReportMessage('');
    setLiveResults(null);
    setError('');
    setStep(1);
    addLog('Camera turned off by user. Returned to consent step.', 'info');
  }, [addLog, stopCameraStream]);

  const handleResetDemo = () => {
    stopCameraStream();
    finishedRef.current = false;
    exitDemoFullscreen();
    setFullscreenMessage('');
    setTrialStatus('idle');
    setTrialMessage('');
    logIdRef.current = 1;
    setStep(1);
    setShowCameraStep(false);
    setDemoConsented(false);
    setError('');
    setRegisteredFace(null);
    setSelectedAnswers({});
    setCurrentQuestion(0);
    setLogs([
      {
        id: 1,
        text: 'System initialized. Ready for camera consent check.',
        type: 'info',
        time: formatTimeNow(),
      },
    ]);
    setJournal([]);
    setFlaggedFrames([]);
    setReportMessage('');
    setSessionDuration(0);
    setScanCount(0);
    setLiveResults(null);
    setExamFinished(false);
  };

  const handleExportReport = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      integrityScore: calculateIntegrityScore(),
      durationSeconds: sessionDuration,
      scansRun: scanCount,
      flaggedFrameCount: flaggedFrames.length,
      questionsAnswered: Object.keys(selectedAnswers).length,
      totalQuestions: MOCK_QUESTIONS.length,
      baselineMode: 'simulation',
      registeredBaseline: registeredFace,
      violationsJournal: journal,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'proctorpal-demo-report.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  if (!isClient) {
    return (
      <div className="min-h-screen flex flex-col bg-background text-foreground">
        <AppHeader currentPath="/demo" />
        <main className="flex-1 flex items-center justify-center px-6">
          <div className="inline-flex items-center gap-3 px-5 py-3 rounded-xl bg-surface border border-border text-sm text-muted">
            <Loader2 className="w-4 h-4 text-primary animate-spin" />
            <span>Preparing Proctoring Demo...</span>
          </div>
        </main>
      </div>
    );
  }

  const isFlagged = liveResults?.status === 'FLAGGED';
  const violationsList = liveResults?.violations || [];
  const faceMissingAlert = violationsList.some((v) =>
    v.includes('Not Detected'),
  );
  const timeRemaining = Math.max(0, MAX_DEMO_SECONDS - sessionDuration);
  const integrityScore = calculateIntegrityScore();

  const stepLabels = [
    { num: 1, label: 'Consent' },
    { num: 2, label: 'Baseline' },
    { num: 3, label: 'Live Sandbox' },
    { num: 4, label: 'Report' },
  ] as const;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <AppHeader currentPath="/demo" />

      {/* Sub-header Stepper Bar */}
      <div className="border-b border-border bg-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <StatusIndicator label="Interactive AI Sandbox" tone="live" pulse />
            <span className="hidden sm:inline text-xs text-muted">
              Transient frame analysis · No imagery persisted
            </span>
          </div>

          <div
            aria-label="Demo steps"
            className="flex items-center gap-1.5 sm:gap-2"
          >
            {stepLabels.map((item) => {
              const isCurrent = step === item.num;
              const isDone = step > item.num;
              return (
                <div
                  key={item.num}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border ${
                    isCurrent
                      ? 'bg-primary-tint border-primary/30 text-primary font-semibold'
                      : isDone
                      ? 'bg-success-tint border-success-border text-success'
                      : 'bg-surface-subtle border-border text-muted-subtle'
                  }`}
                >
                  <span className="font-mono text-[11px]">0{item.num}</span>
                  <span className="hidden sm:inline">{item.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col justify-center items-center">
        {/* ══════════ STEP 1: CONSENT & PERMISSION ══════════ */}
        {step === 1 && (
          <motion.div
            key="step-1"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: EDITORIAL_EASE }}
            className="w-full max-w-lg"
          >
            <SurfaceCard className="p-6 sm:p-8">
              {!showCameraStep ? (
                <>
                  <div className="w-11 h-11 rounded-xl bg-primary-tint border border-primary/20 flex items-center justify-center text-primary mb-5">
                    <Camera className="w-5 h-5" />
                  </div>
                  <h1 className="text-2xl font-bold tracking-tight text-foreground mb-2">
                    Camera Consent Check
                  </h1>
                  <p className="text-sm text-muted leading-relaxed mb-5">
                    Try a simulated proctoring session with your camera preview
                    and optional live webcam analysis.
                  </p>

                  <div className="rounded-xl bg-surface-subtle border border-border p-4 mb-5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-foreground mb-1">
                      Camera privacy
                    </div>
                    <p className="text-xs text-muted leading-relaxed">
                      Simulation keeps webcam frames in your browser. If you start
                      a live trial, ProctorPal sends up to {MAX_DEMO_SCANS} frames
                      to AWS Rekognition. Flagged frames stay in this browser
                      for the session report.
                    </p>
                  </div>

                  {hasPermission === true && (
                    <div className="mb-5 p-3.5 rounded-xl bg-success-tint border border-success-border text-success text-xs flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        Browser camera permission is already granted. Your
                        camera hardware remains <strong>OFF</strong> until you
                        tick consent and click <strong>Start Camera</strong>.
                      </span>
                    </div>
                  )}

                  {hasPermission === false && error && (
                    <div className="mb-5 p-3.5 rounded-xl bg-danger-tint border border-danger-border text-danger text-xs flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setDemoConsented((v) => !v)}
                    className="flex items-start gap-3 text-left w-full mb-6 p-3 rounded-xl border border-border hover:border-border-strong bg-surface transition-colors cursor-pointer"
                  >
                    <span
                      className={`mt-0.5 shrink-0 ${
                        demoConsented ? 'text-primary' : 'text-muted-subtle'
                      }`}
                    >
                      {demoConsented ? (
                        <CheckSquare className="w-5 h-5" />
                      ) : (
                        <Square className="w-5 h-5" />
                      )}
                    </span>
                    <span className="text-xs text-muted leading-relaxed">
                      I understand my camera will be used transiently for this
                      demo session and agree to the privacy terms above.
                    </span>
                  </button>

                  {hasPermission === true ? (
                    <TactileButton
                      variant="primary"
                      size="lg"
                      disabled={!demoConsented}
                      onClick={() => {
                        setError('');
                        addLog('User consented and started camera for baseline setup.', 'info');
                        setStep(2);
                      }}
                      className="w-full"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Start Camera</span>
                      <ArrowRight className="w-4 h-4" />
                    </TactileButton>
                  ) : (
                    <TactileButton
                      variant="primary"
                      size="lg"
                      disabled={!demoConsented}
                      onClick={() => setShowCameraStep(true)}
                      className="w-full"
                    >
                      <span>Continue</span>
                      <ArrowRight className="w-4 h-4" />
                    </TactileButton>
                  )}
                </>
              ) : (
                <>
                  <div className="w-11 h-11 rounded-xl bg-primary-tint border border-primary/20 flex items-center justify-center text-primary mb-5">
                    <Camera className="w-5 h-5" />
                  </div>
                  <h1 className="text-2xl font-bold tracking-tight text-foreground mb-2">
                    Allow Camera Access
                  </h1>
                  <p className="text-sm text-muted leading-relaxed mb-6">
                    Click the button below to trigger your browser&apos;s camera
                    permission prompt, then select{' '}
                    <strong className="text-foreground">Allow</strong>.
                  </p>

                  {error && (
                    <div className="mb-5 p-3.5 rounded-xl bg-danger-tint border border-danger-border text-danger text-xs flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <TactileButton
                    variant="primary"
                    size="lg"
                    disabled={isRequestingPermission}
                    onClick={handleRequestCamera}
                    className="w-full"
                  >
                    {isRequestingPermission ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Checking Camera...</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" />
                        <span>Grant Camera Permission</span>
                      </>
                    )}
                  </TactileButton>

                  <button
                    type="button"
                    onClick={() => setShowCameraStep(false)}
                    className="mt-4 w-full text-center text-xs font-medium text-muted hover:text-foreground transition-colors cursor-pointer"
                  >
                    Back to consent
                  </button>
                </>
              )}
            </SurfaceCard>
          </motion.div>
        )}

        {/* ══════════ STEP 2: FACIAL BASELINE REGISTRATION ══════════ */}
        {step === 2 && (
          <motion.div
            key="step-2"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: EDITORIAL_EASE }}
            className="w-full max-w-lg"
          >
            <SurfaceCard className="p-6 sm:p-8 flex flex-col items-center">
              <h1 className="text-2xl font-bold tracking-tight text-foreground mb-2 text-center">
                Align Face Reference
              </h1>
              <p className="text-xs sm:text-sm text-muted text-center max-w-sm leading-relaxed mb-6">
                Center your face in the camera preview, then choose how to
                start the demo.
              </p>

              <div className="w-full aspect-[4/3] rounded-xl border border-border-strong bg-telemetry-bg overflow-hidden relative flex items-center justify-center mb-6">
                <Webcam
                  audio={false}
                  ref={webcamRef}
                  screenshotFormat="image/jpeg"
                  screenshotQuality={0.7}
                  onUserMediaError={() => setError('Unable to start the camera. Check your camera permissions.')}
                  className="w-full h-full object-cover"
                  videoConstraints={{
                    width: 480,
                    height: 360,
                    facingMode: 'user',
                  }}
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none flex items-center justify-center"
                >
                  <div className="w-44 h-56 border-2 border-dashed border-blue-400 rounded-[50%] shadow-[0_0_0_100vw_rgba(15,23,42,0.55)]" />
                </div>
              </div>

              {error && (
                <div className="w-full mb-5 p-3.5 rounded-xl bg-danger-tint border border-danger-border text-danger text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <TactileButton
                variant="primary"
                size="lg"
                onClick={() => startDemo(true)}
                className="w-full"
              >
                <Camera className="w-4 h-4" />
                <span>Start Live Demo</span>
              </TactileButton>
              <p className="mt-2 text-center text-xs text-muted">
                Opens fullscreen and scans about every three seconds. The report opens after {MAX_DEMO_SCANS} scans.
              </p>
              <TactileButton
                variant="secondary"
                size="md"
                onClick={() => startDemo(false)}
                className="w-full mt-3"
              >
                <span>Start Simulation</span>
              </TactileButton>

              <TactileButton
                variant="secondary"
                size="md"
                onClick={handleTurnOffCamera}
                className="w-full mt-3"
              >
                <CameraOff className="w-4 h-4" />
                <span>Turn Off Camera</span>
              </TactileButton>
            </SurfaceCard>
          </motion.div>
        )}

        {/* ══════════ STEP 3: ACTIVE PROCTORING SANDBOX ══════════ */}
        {step === 3 && (
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left Column: Camera Viewport + Diagnostics Log */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              <SurfaceCard className="p-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-danger animate-pulse" />
                    <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                      Proctor Active
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {trialStatus === 'live' ? (
                      <StatusIndicator label="Live Rekognition" tone={isFlagged ? 'danger' : 'ok'} />
                    ) : (
                      <StatusIndicator label={trialStatus === 'starting' ? 'Starting live demo' : 'Simulation'} tone="warning" />
                    )}
                    <button
                      type="button"
                      onClick={handleTurnOffCamera}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-surface-subtle hover:border-border-strong hover:text-danger text-xs font-semibold text-muted transition-colors cursor-pointer"
                    >
                      <CameraOff className="w-3.5 h-3.5" />
                      <span>Turn Off Camera</span>
                    </button>
                  </div>
                </div>

                <div className="mb-3 flex flex-wrap gap-2">
                  {trialStatus === 'idle' && !examFinished && (
                    <TactileButton variant="secondary" size="md" onClick={() => startDemo(true)}>
                      Start Live Demo
                    </TactileButton>
                  )}
                  {!isFullscreen && (
                    <TactileButton variant="secondary" size="md" onClick={enterFullscreen}>
                      <Maximize className="w-4 h-4" />
                      Enter Fullscreen
                    </TactileButton>
                  )}
                </div>
                {trialStatus === 'idle' && (
                  <p className="mb-3 text-xs text-muted">The live demo sends up to {MAX_DEMO_SCANS} webcam frames to AWS Rekognition.</p>
                )}
                {trialMessage && <p role="status" className="mb-3 text-xs text-muted">{trialMessage}</p>}
                {fullscreenMessage && <p role="status" className="mb-3 text-xs text-muted">{fullscreenMessage}</p>}
                {error && <p role="alert" className="mb-3 text-xs text-danger">{error}</p>}

                <div className="grid grid-cols-2 gap-3 mb-3 p-2.5 rounded-lg bg-surface-subtle border border-border">
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-medium text-muted mb-1">
                      <span>Live Scans</span>
                      <span className="font-mono font-bold text-foreground tabular-nums">
                        {Math.min(scanCount, MAX_DEMO_SCANS)}/{MAX_DEMO_SCANS}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-border rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          scanCount >= MAX_DEMO_SCANS ? 'bg-warning' : 'bg-success'
                        }`}
                        style={{
                          width: `${Math.min(
                            (scanCount / MAX_DEMO_SCANS) * 100,
                            100,
                          )}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-[11px] font-medium text-muted">
                      Time Remaining
                    </div>
                    <div
                      className={`font-mono text-xs font-bold tabular-nums mt-0.5 ${
                        timeRemaining <= 30 ? 'text-danger' : 'text-foreground'
                      }`}
                    >
                      {Math.floor(timeRemaining / 60)
                        .toString()
                        .padStart(2, '0')}
                      :{(timeRemaining % 60).toString().padStart(2, '0')}
                    </div>
                  </div>
                </div>

                {/* Dark Telemetry Webcam Frame */}
                <div className="relative w-full aspect-[4/3] bg-telemetry-bg rounded-xl overflow-hidden border border-border-strong flex items-center justify-center">
                  <Webcam
                    audio={false}
                    ref={webcamRef}
                    screenshotFormat="image/jpeg"
                    screenshotQuality={0.7}
                  onUserMediaError={() => setError('Unable to start the camera. Check your camera permissions.')}
                    className={`w-full h-full object-cover transition-opacity duration-300 ${
                      faceMissingAlert ? 'opacity-40' : 'opacity-90'
                    }`}
                    videoConstraints={{
                      width: 480,
                      height: 360,
                      facingMode: 'user',
                    }}
                  />

                  <div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none z-10"
                  >
                    <div className="scan-line" />
                  </div>

                  <AnimatePresence>
                    {!faceMissingAlert ? (
                      <motion.div
                        key="face-box"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="absolute inset-0 flex items-center justify-center pointer-events-none z-20"
                      >
                        <div
                          className={`w-40 h-44 border-2 rounded-xl flex items-start p-1.5 ${
                            isFlagged
                              ? 'border-red-500 bg-red-950/10'
                              : 'border-emerald-400 bg-emerald-950/5'
                          }`}
                        >
                          <span
                            className={`text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded border ${
                              isFlagged
                                ? 'bg-slate-950/85 text-red-300 border-red-500/40'
                                : 'bg-slate-950/85 text-emerald-300 border-emerald-500/40'
                            }`}
                          >
                            {isFlagged ? 'FLAGGED' : liveResults ? 'NO VIOLATION' : trialRequested ? 'AWAITING SCAN' : 'SIMULATION'}
                          </span>
                        </div>
                      </motion.div>
                    ) : (
                      <motion.div
                        key="face-missing"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="absolute inset-0 flex flex-col items-center justify-center bg-red-950/40 border-2 border-red-500 pointer-events-none p-4 z-20"
                      >
                        <AlertTriangle className="w-7 h-7 text-red-400 mb-1.5" />
                        <span className="text-[10px] text-red-200 font-mono font-bold bg-slate-950/85 px-2.5 py-1 rounded border border-red-500/40 uppercase tracking-wider">
                          Candidate Missing
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </SurfaceCard>

              {/* Diagnostics Terminal */}
              <SurfaceCard className="p-4 flex flex-col">
                <div className="flex items-center justify-between mb-2.5">
                  <div className="flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-primary" />
                    <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                      Diagnostics Console
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-subtle tabular-nums">
                    {logs.length} events
                  </span>
                </div>

                <div
                  ref={consoleContainerRef}
                  className="bg-telemetry-bg text-telemetry-text border border-border-strong rounded-xl p-3 font-mono text-[11px] h-48 overflow-y-auto space-y-1"
                >
                  {logs.map((log) => (
                    <div
                      key={log.id}
                      className={`leading-relaxed ${
                        log.type === 'warn'
                          ? 'text-amber-300'
                          : log.type === 'alert'
                          ? 'text-red-300'
                          : 'text-emerald-300'
                      }`}
                    >
                      <span className="text-slate-500 mr-1.5">
                        [{log.time}]
                      </span>
                      <span>{log.text}</span>
                    </div>
                  ))}
                </div>
              </SurfaceCard>
            </div>

            {/* Right Column: Mock Exam Workspace */}
            <div className="lg:col-span-7 flex flex-col">
              <SurfaceCard className="p-5 sm:p-6 flex flex-col flex-1 justify-between">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4 mb-5">
                    <div>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-primary-tint text-primary text-[11px] font-semibold">
                        Section 1 · Proctoring Integration Basics
                      </span>
                      <h2 className="text-lg font-bold text-foreground mt-1.5">
                        Mock Assessment Session
                      </h2>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-subtle block">
                        Elapsed Time
                      </span>
                      <span className="font-mono text-base font-bold text-primary tabular-nums">
                        {Math.floor(sessionDuration / 60)
                          .toString()
                          .padStart(2, '0')}
                        :{(sessionDuration % 60).toString().padStart(2, '0')}
                      </span>
                    </div>
                  </div>

                  {/* Question Progress Indicators */}
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-bold uppercase tracking-wider text-primary">
                      Question {currentQuestion + 1} of{' '}
                      {MOCK_QUESTIONS.length}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {MOCK_QUESTIONS.map((q, idx) => {
                        const answered = Boolean(selectedAnswers[idx]);
                        const active = currentQuestion === idx;
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => setCurrentQuestion(idx)}
                            className={`w-7 h-7 rounded-lg font-mono text-xs font-semibold border transition-colors cursor-pointer ${
                              active
                                ? 'bg-primary text-white border-primary'
                                : answered
                                ? 'bg-success-tint text-success border-success-border'
                                : 'bg-surface-subtle text-muted border-border hover:border-border-strong'
                            }`}
                          >
                            {idx + 1}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <p className="text-base font-semibold text-foreground leading-relaxed mb-5">
                    {MOCK_QUESTIONS[currentQuestion].question}
                  </p>

                  <div className="space-y-2.5">
                    {MOCK_QUESTIONS[currentQuestion].options.map((option) => {
                      const letter = option.charAt(0);
                      const isSelected =
                        selectedAnswers[currentQuestion] === letter;
                      return (
                        <button
                          key={option}
                          type="button"
                          onClick={() => handleAnswer(letter)}
                          className={`w-full text-left p-3.5 rounded-xl border text-sm font-medium transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-primary-tint border-primary text-primary font-semibold'
                              : 'bg-surface border-border text-foreground hover:bg-surface-subtle hover:border-border-strong'
                          }`}
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Navigation Footer */}
                <div className="flex items-center justify-between pt-5 mt-6 border-t border-border">
                  <TactileButton
                    variant="secondary"
                    size="md"
                    disabled={currentQuestion === 0}
                    onClick={() =>
                      setCurrentQuestion((prev) => Math.max(0, prev - 1))
                    }
                  >
                    Previous
                  </TactileButton>

                  {currentQuestion < MOCK_QUESTIONS.length - 1 ? (
                    <TactileButton
                      variant="secondary"
                      size="md"
                      onClick={() =>
                        setCurrentQuestion((prev) =>
                          Math.min(MOCK_QUESTIONS.length - 1, prev + 1),
                        )
                      }
                    >
                      <span>Next Question</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </TactileButton>
                  ) : (
                    <TactileButton
                      variant="primary"
                      size="md"
                      onClick={handleFinishExam}
                    >
                      <span>Finish &amp; View Report</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </TactileButton>
                  )}
                </div>
              </SurfaceCard>
            </div>

            {/* Focus Loss Warning Modal */}
            <AnimatePresence>
              {showFocusWarning && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-6"
                >
                  <motion.div
                    initial={{ scale: 0.96, y: 10 }}
                    animate={{ scale: 1, y: 0 }}
                    exit={{ scale: 0.96, y: 10 }}
                    transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
                    className="bg-surface border-2 border-danger rounded-2xl p-6 sm:p-8 max-w-md w-full text-center shadow-lg"
                  >
                    <div className="w-12 h-12 rounded-full bg-danger-tint border border-danger-border flex items-center justify-center text-danger mx-auto mb-4">
                      <AlertTriangle className="w-6 h-6" />
                    </div>
                    <h3 className="text-lg font-bold text-danger mb-2">
                      Focus Lost Warning
                    </h3>
                    <p className="text-sm text-muted leading-relaxed mb-6">
                      Exiting the exam tab or clicking outside the assessment
                      window is logged as a violation in the proctoring journal.
                    </p>
                    <TactileButton
                      variant="danger"
                      size="md"
                      onClick={() => {
                        setShowFocusWarning(false);
                        addLog('Focus returned to exam sheet.', 'info');
                      }}
                      className="w-full"
                    >
                      Return to Exam
                    </TactileButton>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* ══════════ STEP 4: SUMMARY REPORT ══════════ */}
        {step === 4 && (
          <motion.div
            key="step-4"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: EDITORIAL_EASE }}
            className="w-full max-w-2xl"
          >
            <SurfaceCard className="p-6 sm:p-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5 mb-6">
                <div>
                  <StatusIndicator
                    label="Demo Session Complete"
                    tone="ok"
                    className="mb-2"
                  />
                  <h1 className="text-2xl font-bold tracking-tight text-foreground">
                    Proctor Session Journal
                  </h1>
                </div>

                <div className="bg-surface-subtle border border-border rounded-xl px-5 py-3 flex items-center gap-6">
                  <div className="text-center">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-subtle block">
                      Integrity
                    </span>
                    <span
                      className={`font-mono text-xl font-bold tabular-nums ${
                        integrityScore > 60 ? 'text-success' : 'text-danger'
                      }`}
                    >
                      {integrityScore}%
                    </span>
                  </div>
                  <div className="w-px h-8 bg-border" />
                  <div className="text-center">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-subtle block">
                      Duration
                    </span>
                    <span className="font-mono text-xl font-bold text-primary tabular-nums">
                      {sessionDuration}s
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-6">
                {reportMessage && <p role="status" className="text-sm text-muted">{reportMessage}</p>}
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-muted-subtle mb-2.5">
                    Metrics Summary
                  </h2>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-xl bg-surface-subtle border border-border">
                      <span className="text-[11px] text-muted block">
                        Live Scans Run
                      </span>
                      <span className="font-mono text-base font-bold text-foreground tabular-nums mt-0.5 block">
                        {scanCount}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-surface-subtle border border-border">
                      <span className="text-[11px] text-muted block">
                        Answered
                      </span>
                      <span className="font-mono text-base font-bold text-foreground tabular-nums mt-0.5 block">
                        {Object.keys(selectedAnswers).length} /{' '}
                        {MOCK_QUESTIONS.length}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-surface-subtle border border-border">
                      <span className="text-[11px] text-muted block">
                        Violations
                      </span>
                      <span
                        className={`font-mono text-base font-bold tabular-nums mt-0.5 block ${
                          journal.length > 0 ? 'text-warning' : 'text-success'
                        }`}
                      >
                        {journal.length}
                      </span>
                    </div>
                  </div>
                </div>

                {flaggedFrames.length > 0 && (
                  <section aria-labelledby="flagged-frames-heading">
                    <h2 id="flagged-frames-heading" className="mb-2.5 text-xs font-bold uppercase tracking-wider text-muted-subtle">
                      Flagged Webcam Frames ({flaggedFrames.length})
                    </h2>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {flaggedFrames.map((frame) => (
                        <figure key={frame.scan} className="overflow-hidden rounded-xl border border-border bg-surface-subtle">
                          <Image
                            src={frame.image}
                            alt={`Flagged webcam frame from scan ${frame.scan}`}
                            width={480}
                            height={360}
                            unoptimized
                            className="h-auto w-full"
                          />
                          <figcaption className="p-3 text-xs">
                            <p className="font-semibold text-foreground">Scan {frame.scan} · {frame.time}</p>
                            <p className="mt-1 text-warning">{frame.violations.join(', ')}</p>
                          </figcaption>
                        </figure>
                      ))}
                    </div>
                  </section>
                )}

                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-muted-subtle">
                      Chronological Alerts Journal
                    </h2>
                    <button
                      type="button"
                      onClick={handleExportReport}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export JSON</span>
                    </button>
                  </div>

                  {journal.length === 0 ? (
                    <div className="bg-success-tint border border-success-border rounded-xl p-6 text-center text-success flex flex-col items-center gap-1.5">
                      <ShieldCheck className="w-7 h-7" />
                      <span className="text-sm font-bold">
                        Perfect session · Zero violations logged
                      </span>
                      <span className="text-xs opacity-90">
                        Candidate maintained steady focus and a secure browser
                        viewport.
                      </span>
                    </div>
                  ) : (
                    <div className="border border-border rounded-xl overflow-hidden divide-y divide-border max-h-52 overflow-y-auto">
                      {journal.map((item, idx) => (
                        <div
                          key={`${item.time}-${idx}`}
                          className="p-3.5 bg-surface flex items-start justify-between gap-4 text-xs"
                        >
                          <div>
                            <div className="flex items-center gap-2 mb-1">
                              <span className="font-mono text-[11px] font-semibold text-muted-subtle">
                                {item.time}
                              </span>
                              <span className="font-bold text-warning">
                                {item.type}
                              </span>
                            </div>
                            <p className="text-muted leading-relaxed">
                              {item.details}
                            </p>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-danger-tint text-danger border border-danger-border shrink-0">
                            FLAGGED
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 mt-8 pt-6 border-t border-border">
                <TactileButton
                  variant="secondary"
                  size="lg"
                  onClick={handleResetDemo}
                  className="flex-1"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Retry Live Sandbox</span>
                </TactileButton>

                <Link
                  href="/register"
                  className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-primary text-white border border-primary hover:bg-primary-hover text-sm font-semibold transition-colors"
                >
                  <span>Register as Educator</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </SurfaceCard>
          </motion.div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-surface py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted">
          <BrandMark href="/" size="sm" />
          <div className="flex items-center gap-5">
            <Link href="/" className="hover:text-foreground transition-colors">
              Homepage
            </Link>
            <Link
              href="/login"
              className="hover:text-foreground transition-colors"
            >
              Sign In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
