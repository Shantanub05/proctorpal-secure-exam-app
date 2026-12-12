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
const GUIDE_DURATION_SECONDS = 180;
const EXPLORATION_DURATION_SECONDS = 60;
const MAX_GUIDED_SCAN_ATTEMPTS = 2;
const SCAN_INTERVAL_MS = 3_150;
const CAMERA_CHECK_MS = 250;
const TRIAL_START_TIMEOUT_MS = 15_000;
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

const DEMO_GUIDE = [
  {
    kind: 'scan',
    title: 'Cover the camera',
    instructions: 'Cover the lens and select Scan now. Keep it covered until the result appears, then uncover it.',
    detected: 'No face was detected. Uncover the camera before the next check.',
    missed: 'The scan still found a face. Try covering the entire lens.',
    matches: (result: DemoProctorResult) => result.details.faceCount === 0,
  },
  {
    kind: 'scan',
    title: 'Show a phone',
    instructions: 'Hold a phone beside your face and select Scan now. Keep it in view until the result appears, then put it down.',
    detected: 'A phone was detected. Put it down before the next check.',
    missed: 'The scan didn’t flag a phone. Try holding it closer to the camera in good light.',
    matches: (result: DemoProctorResult) => result.violations.some((violation) => /\bphone\b|\btelephone\b/i.test(violation)),
  },
  {
    kind: 'browser',
    title: 'Exit fullscreen',
    instructions: 'Press Esc or use your browser’s fullscreen control. Acknowledge the warning when it appears.',
    detected: 'Fullscreen exit was recorded.',
    event: 'Fullscreen Exited',
  },
  {
    kind: 'browser',
    title: 'Switch tabs',
    instructions: 'Switch to another tab and return to this one. Acknowledge the warning when it appears.',
    detected: 'The tab switch was recorded.',
    event: 'Exam Tab Hidden',
  },
] as const;

const INITIAL_LIVE_GUIDE = {
  index: 0,
  attempts: 0,
  status: 'ready',
} satisfies LiveGuideProgress;

interface LiveGuideProgress {
  index: number;
  attempts: number;
  status: 'ready' | 'checking' | 'detected' | 'missed';
}

const BROWSER_WARNINGS = {
  'Exam Tab Hidden': {
    title: 'Tab Switch Warning',
    message: 'The demo tab was hidden. This event was added to the report.',
  },
  'Fullscreen Exited': {
    title: 'Fullscreen Warning',
    message: 'You left fullscreen. This event was added to the report.',
  },
} as const;

type BrowserWarning = keyof typeof BROWSER_WARNINGS;

interface DemoProctorDetails {
  faceCount: number;
  yaw: number;
  pitch: number;
  detectedLabels: string[];
}

interface DemoProctorResult {
  mode: 'live';
  status: 'OK' | 'FLAGGED';
  violations: string[];
  details: DemoProctorDetails;
}

interface UnavailableDemoFrame {
  mode: 'unavailable';
  reason: string;
  details: { warning: string };
}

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

  // Step: 1 (Consent), 2 (Camera Preview and Guide), 3 (Live Demo), 4 (Report)
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const logIdRef = useRef(1);

  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  const [demoConsented, setDemoConsented] = useState(false);
  const [showCameraStep, setShowCameraStep] = useState(false);
  const [error, setError] = useState('');

  const webcamRef = useRef<Webcam>(null);
  const cameraPausedRef = useRef(false);
  const warningDialogRef = useRef<HTMLDialogElement>(null);
  const guidedScanRequested = useRef(false);
  const exploring = useRef(false);

  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<
    Record<number, string>
  >({});
  const [guideIndex, setGuideIndex] = useState(0);
  const [baselineImage, setBaselineImage] = useState<string | null>(null);
  const [liveGuide, setLiveGuide] = useState<LiveGuideProgress>(INITIAL_LIVE_GUIDE);
  const [explorationStartedAt, setExplorationStartedAt] = useState<number | null>(null);
  const [examFinished, setExamFinished] = useState(false);
  const [cameraPaused, setCameraPaused] = useState(false);
  const [browserWarnings, setBrowserWarnings] = useState<BrowserWarning[]>([]);
  const activeWarning = browserWarnings.length > 0 ? BROWSER_WARNINGS[browserWarnings[0]] : null;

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
  const timeRemaining = Math.max(0, explorationStartedAt === null
    ? GUIDE_DURATION_SECONDS - sessionDuration
    : EXPLORATION_DURATION_SECONDS - (sessionDuration - explorationStartedAt));
  const [scanCount, setScanCount] = useState(0);
  const [journal, setJournal] = useState<JournalEntry[]>([]);
  const [flaggedFrames, setFlaggedFrames] = useState<FlaggedFrame[]>([]);
  const [trialOutcome, setTrialOutcome] = useState<{ message: string; complete: boolean } | null>(null);

  const [liveConnected, setLiveConnected] = useState(false);
  const [trialMessage, setTrialMessage] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenMessage, setFullscreenMessage] = useState('');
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
    addLog('Demo ended. Preparing the report.', 'info');
    setStep(4);
  }, [addLog, stopCameraStream]);

  const dismissBrowserWarning = () => setBrowserWarnings((warnings) => warnings.slice(1));

  useEffect(() => {
    const dialog = warningDialogRef.current;
    if (step !== 3 || !dialog) return;

    const updateDialog = () => {
      if (activeWarning && !document.hidden) {
        if (!dialog.open) dialog.showModal();
      } else if (dialog.open) {
        dialog.close();
      }
    };

    updateDialog();
    document.addEventListener('visibilitychange', updateDialog);
    return () => document.removeEventListener('visibilitychange', updateDialog);
  }, [activeWarning, step]);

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

  useEffect(() => {
    if (step !== 3 || examFinished) return;

    let wasFullscreen = Boolean(fullscreenElement());
    let blurTimer: ReturnType<typeof setTimeout>;
    const recordBrowserAlert = (type: BrowserWarning | 'Window Focus Lost', details: string) => {
      if (finishedRef.current) return;
      addLog(type, 'alert');
      setJournal((prev) => [...prev, { time: formatTimeNow(), type, details }]);
      if (type !== 'Window Focus Lost') {
        setBrowserWarnings((warnings) => warnings.includes(type) ? warnings : [...warnings, type]);
        setLiveGuide((progress) => {
          const check = DEMO_GUIDE[progress.index];
          return check?.kind === 'browser' && check.event === type
            ? { ...progress, status: 'detected' }
            : progress;
        });
      }
    };

    const handleFullscreenChange = () => {
      const fullscreen = Boolean(fullscreenElement());
      if (wasFullscreen && !fullscreen && !finishedRef.current) {
        clearTimeout(blurTimer);
        recordBrowserAlert('Fullscreen Exited', 'The demo left fullscreen during the assessment.');
      }
      wasFullscreen = fullscreen;
    };

    const handleVisibilityChange = () => {
      clearTimeout(blurTimer);
      if (document.hidden && !finishedRef.current) {
        recordBrowserAlert('Exam Tab Hidden', 'The demo tab was no longer visible.');
      }
    };

    const handleBlur = () => {
      clearTimeout(blurTimer);
      // A tab switch can blur the window before the browser marks the tab hidden.
      blurTimer = setTimeout(() => {
        if (!document.hidden && !document.hasFocus()) {
          recordBrowserAlert('Window Focus Lost', 'The demo window lost focus.');
        }
      }, 200);
    };

    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    return () => {
      clearTimeout(blurTimer);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, [step, examFinished, addLog]);

  useEffect(() => {
    if (step !== 3 || examFinished || timeRemaining > 0) return;
    const timeoutId = setTimeout(() => {
      const message = explorationStartedAt === null
        ? 'The guided walkthrough reached its time limit.'
        : 'The live trial reached its time limit.';
      setTrialOutcome({ message, complete: false });
      handleFinishExam();
    }, 0);
    return () => clearTimeout(timeoutId);
  }, [timeRemaining, explorationStartedAt, step, examFinished, handleFinishExam]);

  useEffect(() => {
    if (step !== 3 || examFinished) return;

    const controller = new AbortController();
    let token: string | undefined;
    let scans = 0;
    let nextScan: ReturnType<typeof setTimeout>;
    let expiry: ReturnType<typeof setTimeout>;

    const endTrial = (message: string, complete = false) => {
      controller.abort();
      clearTimeout(nextScan);
      clearTimeout(expiry);
      setLiveResults(null);
      setTrialOutcome({ message, complete });
      handleFinishExam();
    };

    const scan = async () => {
      if (controller.signal.aborted || finishedRef.current) return;
      const guiding = !exploring.current;
      if (cameraPausedRef.current || (guiding && (!guidedScanRequested.current || document.hidden))) {
        nextScan = setTimeout(scan, CAMERA_CHECK_MS);
        return;
      }
      if ((webcamRef.current?.video?.readyState ?? 0) < HTMLMediaElement.HAVE_CURRENT_DATA) {
        setTrialMessage('Waiting for the camera to produce a frame…');
        nextScan = setTimeout(scan, CAMERA_CHECK_MS);
        return;
      }

      try {
        if (!token) {
          setTrialMessage('Connecting to live Rekognition…');
          expiry = setTimeout(() => endTrial('Could not start the live trial. Try again.'), TRIAL_START_TIMEOUT_MS);
          const response = await fetch(`${API_URL}/api/proctor/demo/trial`, {
            method: 'POST',
            signal: controller.signal,
          });
          if (!response.ok) throw new Error('Trial could not start');
          const trial = (await response.json()) as { token?: string; warning?: string };
          if (controller.signal.aborted || finishedRef.current) return;
          if (!trial.token) {
            endTrial(trial.warning || 'Live scanning is unavailable. Try again later.');
            return;
          }

          token = trial.token;
          clearTimeout(expiry);
          setLiveConnected(true);
          setTrialMessage('Sending the first live scan…');
          addLog('Live AWS Rekognition trial started.', 'info');
        }

        const image = cameraPausedRef.current || (guiding && document.hidden)
          ? null
          : webcamRef.current?.getScreenshot();
        if (!image) {
          nextScan = setTimeout(scan, CAMERA_CHECK_MS);
          return;
        }
        const startedAt = performance.now();
        const response = await fetch(`${API_URL}/api/proctor/demo`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image, trialToken: token }),
          signal: controller.signal,
        });
        if (!response.ok) throw new Error('Live scan failed');
        const result = (await response.json()) as DemoProctorResult | UnavailableDemoFrame;
        if (controller.signal.aborted || finishedRef.current) return;
        if (result.mode !== 'live') {
          if (result.reason === 'interval') {
            nextScan = setTimeout(scan, CAMERA_CHECK_MS);
          } else {
            endTrial(result.details.warning || 'Live scanning is unavailable.');
          }
          return;
        }

        scans += 1;
        if (guiding) {
          guidedScanRequested.current = false;
          setLiveGuide((progress) => {
            const check = DEMO_GUIDE[progress.index];
            if (check?.kind !== 'scan') return progress;
            return {
              ...progress,
              attempts: progress.attempts + 1,
              status: check.matches(result) ? 'detected' : 'missed',
            };
          });
        }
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
        if (!controller.signal.aborted && !finishedRef.current) {
          endTrial(token
            ? 'The live scan failed. Try again to start a new session.'
            : 'Could not reach live proctoring. Check your connection and try again.');
        }
      }
    };

    nextScan = setTimeout(scan, 0);
    return () => {
      controller.abort();
      clearTimeout(nextScan);
      clearTimeout(expiry);
    };
  }, [step, examFinished, addLog, handleFinishExam]);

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

  const captureBaseline = () => {
    const image = webcamRef.current?.getScreenshot();
    if (!image || (webcamRef.current?.video?.readyState ?? 0) < HTMLMediaElement.HAVE_CURRENT_DATA) {
      setError('Wait for the camera preview before continuing.');
      return;
    }

    setBaselineImage(image);
    setError('');
    addLog('Camera baseline captured locally.', 'info');
  };

  const startDemo = () => {
    if (!baselineImage) return;

    setError('');
    finishedRef.current = false;
    setBaselineImage(null);
    void enterFullscreen();
    setStep(3);
  };

  const requestGuidedScan = () => {
    if (cameraPausedRef.current || guidedScanRequested.current) return;
    guidedScanRequested.current = true;
    setLiveGuide((progress) => ({ ...progress, status: 'checking' }));
  };

  const advanceLiveGuide = () => {
    const index = liveGuide.index + 1;
    setLiveGuide({ ...INITIAL_LIVE_GUIDE, index });
    if (index === DEMO_GUIDE.length) {
      exploring.current = true;
      setExplorationStartedAt(sessionDuration);
    }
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
    finishedRef.current = true;
    stopCameraStream();
    exitDemoFullscreen();
    setFullscreenMessage('');
    setLiveConnected(false);
    setTrialMessage('');
    setExamFinished(false);
    setGuideIndex(0);
    setBaselineImage(null);
    setShowCameraStep(false);
    setSessionDuration(0);
    setScanCount(0);
    setJournal([]);
    setFlaggedFrames([]);
    setTrialOutcome(null);
    setLiveResults(null);
    setError('');
    setStep(1);
    addLog('Camera turned off by user. Returned to consent step.', 'info');
  }, [addLog, stopCameraStream]);

  const toggleLiveCamera = () => {
    const paused = !cameraPausedRef.current;
    cameraPausedRef.current = paused;
    setCameraPaused(paused);
    setError('');

    if (paused) {
      stopCameraStream();
      setLiveResults(null);
      addLog('Camera Turned Off', 'alert');
      setJournal((prev) => [...prev, {
        time: formatTimeNow(),
        type: 'Camera Turned Off',
        details: 'The webcam was turned off during the demo. Webcam scans paused.',
      }]);
    } else {
      setTrialMessage(exploring.current || guidedScanRequested.current ? 'Waiting for the camera to resume…' : '');
      addLog('Camera turned back on.', 'info');
    }
  };

  const handleResetDemo = () => {
    finishedRef.current = true;
    stopCameraStream();
    exitDemoFullscreen();
    setFullscreenMessage('');
    setLiveConnected(false);
    setTrialMessage('');
    logIdRef.current = 1;
    setStep(1);
    setShowCameraStep(false);
    setDemoConsented(false);
    setGuideIndex(0);
    setBaselineImage(null);
    setLiveGuide(INITIAL_LIVE_GUIDE);
    setExplorationStartedAt(null);
    guidedScanRequested.current = false;
    exploring.current = false;
    cameraPausedRef.current = false;
    setCameraPaused(false);
    setBrowserWarnings([]);
    setError('');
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
    setTrialOutcome(null);
    setSessionDuration(0);
    setScanCount(0);
    setLiveResults(null);
    setExamFinished(false);
  };

  const handleExportReport = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      integrityScore: scanCount > 0 ? calculateIntegrityScore() : null,
      durationSeconds: sessionDuration,
      scansRun: scanCount,
      flaggedFrameCount: flaggedFrames.length,
      questionsAnswered: Object.keys(selectedAnswers).length,
      totalQuestions: MOCK_QUESTIONS.length,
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
  const guideStep = DEMO_GUIDE[guideIndex];
  const liveCheck = DEMO_GUIDE[liveGuide.index];
  const guidedScanAvailable = liveCheck?.kind === 'scan' && (
    liveGuide.status === 'ready' || (liveGuide.status === 'missed' && liveGuide.attempts < MAX_GUIDED_SCAN_ATTEMPTS)
  );
  const fullscreenUnavailable = liveCheck?.kind === 'browser' && liveCheck.event === 'Fullscreen Exited'
    && !isFullscreen && Boolean(fullscreenMessage);
  const canAdvanceLiveGuide = liveGuide.status === 'detected' || liveGuide.status === 'missed' || fullscreenUnavailable;
  const violationsList = liveResults?.violations || [];
  const recentAlerts = [...new Set(journal.map((entry) => entry.type).reverse())].slice(0, 4);
  const faceMissingAlert = violationsList.some((v) =>
    v.includes('Not Detected'),
  );
  const integrityScore = calculateIntegrityScore();

  const stepLabels = [
    { num: 1, label: 'Consent' },
    { num: 2, label: 'Camera & Guide' },
    { num: 3, label: 'Live Demo' },
    { num: 4, label: 'Report' },
  ] as const;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <AppHeader currentPath="/demo" />

      {/* Sub-header Stepper Bar */}
      <div className="border-b border-border bg-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <StatusIndicator label="Live Proctoring Demo" tone="live" pulse />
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
                    Try a short assessment with live webcam checks.
                  </p>

                  <div className="rounded-xl bg-surface-subtle border border-border p-4 mb-5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-foreground mb-1">
                      Camera privacy
                    </div>
                    <p className="text-xs text-muted leading-relaxed">
                      Your baseline photo stays in this tab. During the live demo,
                      up to {MAX_DEMO_SCANS} webcam frames are sent to AWS Rekognition.
                      Flagged frames stay in this browser for the session report.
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

        {/* ══════════ STEP 2: CAMERA PREVIEW AND GUIDE ══════════ */}
        {step === 2 && (
          <motion.div
            key="step-2"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: EDITORIAL_EASE }}
            className="w-full max-w-4xl"
          >
            <SurfaceCard className="p-5 sm:p-8">
              <h1 className="mb-2 text-2xl font-bold tracking-tight text-foreground">
                Camera Preview
              </h1>
              <p className="mb-6 text-sm leading-relaxed text-muted">
                Center your face in the preview. Read the tips before capturing your baseline photo.
              </p>

              <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
                <div>
                  <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-border-strong bg-telemetry-bg">
                    <Webcam
                      audio={false}
                      ref={webcamRef}
                      screenshotFormat="image/jpeg"
                      screenshotQuality={0.7}
                      onUserMediaError={() => setError('Unable to start the camera. Check your camera permissions.')}
                      className="h-full w-full object-cover"
                      videoConstraints={{ width: 480, height: 360, facingMode: 'user' }}
                    />
                    {baselineImage ? (
                      <Image src={baselineImage} alt="Captured baseline photo" fill unoptimized className="object-cover" />
                    ) : (
                      <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="h-[67%] w-[40%] rounded-[50%] border-2 border-dashed border-blue-400 shadow-[0_0_0_100vw_rgba(15,23,42,0.55)]" />
                      </div>
                    )}
                  </div>
                  <TactileButton variant="secondary" size="md" onClick={handleTurnOffCamera} className="mt-3 w-full">
                    <CameraOff className="h-4 w-4" />
                    Turn Off Camera
                  </TactileButton>
                </div>
                <section aria-label="Demo setup guide" className="rounded-xl border border-border bg-surface-subtle p-4 sm:p-5">
                  <div aria-live="polite" aria-atomic="true">
                    {guideStep && <p className="mb-1 text-xs text-muted">Tip {guideIndex + 1} of {DEMO_GUIDE.length}</p>}
                    <h2 className="text-base font-semibold text-foreground">
                      {guideStep?.title ?? (baselineImage ? 'Baseline captured' : 'Capture your baseline')}
                    </h2>
                    <p className="mt-1 text-sm leading-relaxed text-muted">
                      {guideStep?.instructions ?? (baselineImage
                        ? 'Your photo stays in this tab. The live demo opens fullscreen and guides you through the four checks.'
                        : 'Look straight at the camera and capture a clear photo before starting.')}
                    </p>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {guideStep ? (
                      <>
                        {guideIndex > 0 && (
                          <TactileButton variant="secondary" size="md" onClick={() => setGuideIndex(guideIndex - 1)}>
                            Previous tip
                          </TactileButton>
                        )}
                        <TactileButton variant="primary" size="md" onClick={() => setGuideIndex(guideIndex + 1)}>
                          {guideIndex === DEMO_GUIDE.length - 1 ? 'Finish tips' : 'Next tip'}
                          <ArrowRight className="h-4 w-4" />
                        </TactileButton>
                      </>
                    ) : baselineImage ? (
                      <>
                        <TactileButton variant="secondary" size="md" onClick={() => setBaselineImage(null)}>
                          Retake photo
                        </TactileButton>
                        <TactileButton variant="primary" size="md" onClick={startDemo}>
                          <Play className="h-4 w-4" />
                          Start Live Demo
                        </TactileButton>
                      </>
                    ) : (
                      <TactileButton variant="primary" size="md" onClick={captureBaseline}>
                        <Camera className="h-4 w-4" />
                        Capture baseline
                      </TactileButton>
                    )}
                  </div>
                </section>
              </div>

              {error && (
                <div role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-danger-border bg-danger-tint p-3.5 text-xs text-danger">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
            </SurfaceCard>
          </motion.div>
        )}

        {/* ══════════ STEP 3: ACTIVE PROCTORING SANDBOX ══════════ */}
        {step === 3 && (
          <div className="grid w-full gap-5 lg:grid-cols-12 lg:grid-rows-[auto_1fr]">
            <section
              aria-label="Live demo guide"
              className="self-start rounded-xl border border-primary/25 bg-surface p-4 sm:p-5 lg:col-span-7 lg:col-start-6 lg:row-start-1"
            >
              <div aria-live="polite" aria-atomic="true">
                {liveCheck && <p className="mb-1 text-xs font-semibold text-primary">Check {liveGuide.index + 1} of {DEMO_GUIDE.length}</p>}
                <h2 className="text-base font-bold text-foreground">{liveCheck?.title ?? 'Explore on your own'}</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  {fullscreenUnavailable
                    ? 'Fullscreen couldn’t start. Try Enter Fullscreen or continue to the tab-switch check.'
                    : liveCheck?.instructions ?? `Try any check again or answer the sample questions. The report opens after ${MAX_DEMO_SCANS} total scans.`}
                </p>
                {liveGuide.status === 'checking' && <p className="mt-2 text-sm font-semibold text-primary">Waiting for the scan result…</p>}
                {liveGuide.status === 'detected' && <p className="mt-2 text-sm font-semibold text-success">{liveCheck?.detected}</p>}
                {liveGuide.status === 'missed' && liveCheck?.kind === 'scan' && (
                  <p className="mt-2 text-sm font-semibold text-muted">
                    {guidedScanAvailable ? liveCheck.missed : 'This check didn’t trigger an alert. You can try it again while exploring.'}
                  </p>
                )}
              </div>
              {liveCheck && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {guidedScanAvailable && (
                    <TactileButton
                      variant="primary"
                      size="sm"
                      disabled={cameraPaused}
                      onClick={requestGuidedScan}
                    >
                      {liveGuide.attempts ? 'Try another scan' : 'Scan now'}
                    </TactileButton>
                  )}
                  {canAdvanceLiveGuide && (
                    <TactileButton variant={guidedScanAvailable ? 'secondary' : 'primary'} size="sm" onClick={advanceLiveGuide}>
                      {liveGuide.index === DEMO_GUIDE.length - 1 ? 'Start exploring' : 'Next check'}
                      <ArrowRight className="h-4 w-4" />
                    </TactileButton>
                  )}
                </div>
              )}
            </section>
            {/* Left Column: Camera Viewport + Diagnostics Log */}
            <div className="flex flex-col gap-4 lg:col-span-5 lg:col-start-1 lg:row-span-2 lg:row-start-1">
              <SurfaceCard className="p-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-danger animate-pulse" />
                    <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                      Proctor Active
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {cameraPaused ? (
                      <StatusIndicator label="Camera off" tone="warning" />
                    ) : liveConnected ? (
                      <StatusIndicator label="Live Rekognition" tone={isFlagged ? 'danger' : 'ok'} />
                    ) : (
                      <StatusIndicator label={liveCheck ? 'Guided checks' : 'Starting live demo'} tone="warning" />
                    )}
                    <button
                      type="button"
                      onClick={toggleLiveCamera}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-surface-subtle hover:border-border-strong hover:text-danger text-xs font-semibold text-muted transition-colors cursor-pointer"
                    >
                      {cameraPaused ? <Camera className="w-3.5 h-3.5" /> : <CameraOff className="w-3.5 h-3.5" />}
                      <span>{cameraPaused ? 'Turn On Camera' : 'Turn Off Camera'}</span>
                    </button>
                  </div>
                </div>

                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <TactileButton variant="primary" size="sm" onClick={handleFinishExam}>
                    End Demo &amp; View Report
                  </TactileButton>
                  {!isFullscreen && (
                    <TactileButton variant="secondary" size="sm" onClick={enterFullscreen}>
                      <Maximize className="w-4 h-4" />
                      Enter Fullscreen
                    </TactileButton>
                  )}
                </div>
                {cameraPaused ? (
                  <p role="status" className="mb-3 text-xs text-muted">
                    Webcam scans are paused. Turn the camera back on to resume. The demo timer keeps running.
                  </p>
                ) : trialMessage && <p role="status" className="mb-3 text-xs text-muted">{trialMessage}</p>}
                {fullscreenMessage && <p role="status" className="mb-3 text-xs text-muted">{fullscreenMessage}</p>}
                {error && <p role="alert" className="mb-3 text-xs text-danger">{error}</p>}

                <div aria-live="polite">
                  {recentAlerts.length > 0 && (
                    <ul aria-label="Recent alerts" className="mb-3 space-y-1.5">
                      {recentAlerts.map((alert) => (
                        <li key={alert} className="flex items-center gap-2 rounded-lg border border-danger-border bg-danger-tint px-3 py-2 text-xs font-semibold text-danger">
                          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                          {alert} · Added to the report
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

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
                      {liveCheck ? 'Guide time remaining' : 'Time Remaining'}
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
                  {cameraPaused ? (
                    <div className="flex flex-col items-center gap-2 px-4 text-center text-sm font-semibold text-white">
                      <CameraOff className="h-7 w-7" aria-hidden="true" />
                      Camera off
                    </div>
                  ) : (
                    <>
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
                                {isFlagged ? 'FLAGGED' : liveResults ? 'NO VIOLATION' : 'AWAITING SCAN'}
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
                    </>
                  )}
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
            <div className="flex flex-col lg:col-span-7 lg:col-start-6 lg:row-start-2">
              <SurfaceCard className="p-5 sm:p-6 flex flex-col flex-1 justify-between">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4 mb-5">
                    <div>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-primary-tint text-primary text-[11px] font-semibold">
                        Section 1 · Proctoring Integration Basics
                      </span>
                      <h2 className="text-lg font-bold text-foreground mt-1.5">
                        Demo Assessment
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

                  {currentQuestion < MOCK_QUESTIONS.length - 1 && (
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
                  )}
                </div>
              </SurfaceCard>
            </div>

            <dialog
              ref={warningDialogRef}
              role="alertdialog"
              aria-labelledby="demo-warning-title"
              aria-describedby="demo-warning-details"
              onCancel={(event) => {
                event.preventDefault();
                dismissBrowserWarning();
              }}
              className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-md rounded-2xl border border-danger-border bg-surface p-6 text-foreground shadow-xl backdrop:bg-slate-900/50"
            >
              <AlertTriangle className="mb-4 h-6 w-6 text-danger" aria-hidden="true" />
              <h2 id="demo-warning-title" className="text-lg font-bold">{activeWarning?.title}</h2>
              <p id="demo-warning-details" className="mt-2 text-sm leading-relaxed text-muted">{activeWarning?.message}</p>
              <TactileButton variant="primary" size="md" onClick={dismissBrowserWarning} className="mt-5 w-full sm:w-auto">
                Continue Demo
              </TactileButton>
            </dialog>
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
                    label={trialOutcome && !trialOutcome.complete
                      ? (scanCount ? 'Demo Ended Early' : 'Live Demo Unavailable')
                      : 'Demo Session Complete'}
                    tone={trialOutcome && !trialOutcome.complete ? 'warning' : 'ok'}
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
                        !scanCount ? 'text-muted' : integrityScore > 60 ? 'text-success' : 'text-danger'
                      }`}
                    >
                      {scanCount > 0 ? `${integrityScore}%` : '—'}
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
                {trialOutcome && <p role="status" className="text-sm text-muted">{trialOutcome.message}</p>}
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

                  {journal.length === 0 && scanCount === 0 ? (
                    <p className="rounded-xl border border-border p-4 text-sm text-muted">No live scans completed.</p>
                  ) : journal.length === 0 ? (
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
                  <span>Restart Live Demo</span>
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
