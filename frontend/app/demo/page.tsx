'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Webcam from 'react-webcam';
import {
  Shield,
  Camera,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Play,
  Monitor,
  Lock,
  Smartphone,
  Users,
  Terminal,
  FileText,
  X,
  AlertTriangle,
  ArrowRight,
  Sun,
  Moon,
  RotateCcw,
  CheckSquare,
  Square
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTheme } from '../ThemeContext';

export default function DemoPage() {
  const { theme, toggleTheme } = useTheme();

  // Step indicator: 1 (Consent), 2 (Baseline Capture), 3 (Active Exam Sandbox), 4 (Summary Report)
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [mounted, setMounted] = useState(false);
  const logIdRef = useRef(0);

  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  const [demoConsented, setDemoConsented] = useState(false);
  const [showCameraStep, setShowCameraStep] = useState(false);
  const [error, setError] = useState('');

  // Webcam ref
  const webcamRef = useRef<Webcam>(null);

  // Identity Registration State
  const [isRegistering, setIsRegistering] = useState(false);
  const [registeredFace, setRegisteredFace] = useState<any>(null);

  // Exam state
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({});
  const [showFocusWarning, setShowFocusWarning] = useState(false);
  const [examFinished, setExamFinished] = useState(false);

  // Live proctoring logs and metrics
  const [logs, setLogs] = useState<Array<{ text: string; type: 'info' | 'warn' | 'alert'; time: string; id: number }>>([]);
  const [liveResults, setLiveResults] = useState<any>(null);
  const [apiJsonTrace, setApiJsonTrace] = useState<any>(null);
  const [sessionDuration, setSessionDuration] = useState(0);
  const [scanCount, setScanCount] = useState(0);

  // Chronological Violation Journal
  const [journal, setJournal] = useState<Array<{ time: string; type: string; details: string }>>([]);

  const consoleEndRef = useRef<HTMLDivElement>(null);

  // Questions for the mock exam
  const mockQuestions = [
    {
      id: 1,
      question: "Which of the following describes the key purpose of identity verification in proctoring?",
      options: [
        "A) To measure candidate typing speed and keystroke patterns.",
        "B) To verify that the person taking the test matches the authorized registered student.",
        "C) To evaluate the system specifications of the candidate's browser.",
        "D) To store copy-paste actions inside a secure cloud server database."
      ],
      correct: "B"
    },
    {
      id: 2,
      question: "What is the recommended fallback behavior if internet speed drops during a remote exam session?",
      options: [
        "A) Automatically terminate the session and flag the student as disqualified.",
        "B) Upload continuous heavy video feeds at lower resolution to save bandwidth.",
        "C) Process lightweight periodic snapshots instead of heavy continuous video feeds.",
        "D) Allow the student to use external mobile devices to upload answers."
      ],
      correct: "C"
    },
    {
      id: 3,
      question: "In computer vision, what does analyzing 'Yaw' and 'Pitch' angles of a candidate's face indicate?",
      options: [
        "A) The candidate's typing dynamics and mouse movement speed.",
        "B) Whether the candidate is looking away from the viewport to read side sheets.",
        "C) The volume of external background conversations in the testing room.",
        "D) The security level of the browser's fullscreen window focus."
      ],
      correct: "B"
    }
  ];

  // Prevent SSR hydration mismatch + check existing camera permission state
  useEffect(() => {
    setMounted(true);
    addLog('System initialized. Ready for camera consent check.', 'info');

    // Check if browser already has a remembered camera decision.
    // 'granted'  → skip the consent button; camera is already allowed.
    // 'denied'   → show a clear message to reset in site settings.
    // 'prompt'   → leave as-is so button click triggers real browser dialog.
    if (navigator.permissions) {
      navigator.permissions.query({ name: 'camera' as PermissionName }).then((result) => {
        if (result.state === 'granted') {
          setHasPermission(true);
          addLog('Camera already permitted by browser. Proceeding to setup.', 'info');
          setStep(2);
        } else if (result.state === 'denied') {
          setHasPermission(false);
          setError('Camera access is blocked in your browser. Click the lock icon in the address bar → reset permissions, then reload.');
          addLog('Camera access is blocked. User must reset browser permissions.', 'alert');
        }
        result.onchange = () => {
          if (result.state === 'granted') { setHasPermission(true); setError(''); }
          else if (result.state === 'denied') {
            setHasPermission(false);
            setError('Camera access is blocked in your browser. Reset permissions and reload.');
          }
        };
      }).catch(() => { /* permissions API unavailable — fall back to button */ });
    }
  }, []);

  // Timer for session duration in Step 3
  useEffect(() => {
    let timerId: any;
    if (step === 3 && !examFinished) {
      timerId = setInterval(() => {
        setSessionDuration(prev => prev + 1);
      }, 1000);
    }
    return () => clearInterval(timerId);
  }, [step, examFinished]);

  // Log auto-scroll helper
  useEffect(() => {
    if (consoleEndRef.current) {
      consoleEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end', inline: 'nearest' });
    }
  }, [logs]);

  // Window Focus (Blur) Monitor for Step 3
  useEffect(() => {
    if (step !== 3 || examFinished) return;

    const handleBlur = () => {
      setShowFocusWarning(true);
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

      addLog('Focus Violation: Exit from exam viewport detected!', 'alert');
      setJournal(prev => [...prev, {
        time: timeStr,
        type: 'Window Focus Lost',
        details: 'Candidate switched tabs or clicked outside the exam sheet.'
      }]);
    };

    window.addEventListener('blur', handleBlur);
    return () => window.removeEventListener('blur', handleBlur);
  }, [step, examFinished]);

  // ─── DEMO COST CONTROLS ────────────────────────────────────────────────────
  // Hard-cap how many real AI API calls the demo can make to control spend.
  const MAX_DEMO_SCANS   = 15;    // ~45s of real AI analysis at 3s intervals
  const MAX_DEMO_SECONDS = 120;   // 2-minute hard session timeout → auto-submit
  // ────────────────────────────────────────────────────────────────────────────

  // 5-minute hard timeout: auto-submit the exam
  useEffect(() => {
    if (step !== 3 || examFinished) return;
    if (sessionDuration >= MAX_DEMO_SECONDS) {
      addLog('Demo session time limit reached (2 min). Auto-submitting...', 'warn');
      handleFinishExam();
    }
  }, [sessionDuration, step, examFinished]);

  // Active Frame analysis polling loop (Every 3 seconds)
  useEffect(() => {
    let intervalId: any;

    if (step === 3 && !examFinished) {
      const analyzeFrame = async () => {
        if (!webcamRef.current) return;
        const imageSrc = webcamRef.current.getScreenshot();
        if (!imageSrc) return;

        // ── Scan cap: auto-submit when MAX_DEMO_SCANS is reached ──
        if (scanCount >= MAX_DEMO_SCANS) {
          clearInterval(intervalId);
          addLog(`AI scan limit reached (${MAX_DEMO_SCANS} scans). Auto-submitting demo session...`, 'warn');
          handleFinishExam();
          return;
        }

        setScanCount(prev => prev + 1);
        const requestTime = Date.now();

        try {
          const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
          const response = await fetch(`${apiUrl}/api/proctor/demo`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ image: imageSrc }),
          });

          if (!response.ok) {
            throw new Error(`Server returned error status ${response.status}`);
          }

          const result = await response.json();
          const latency = Date.now() - requestTime;

          setLiveResults(result);
          setApiJsonTrace(result);

          const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          const details = result.details;

          addLog(`Frame Scan #${scanCount + 1}: FaceCount=${details.faceCount} | Yaw=${details.yaw.toFixed(1)}° | Latency=${latency}ms`, 'info');

          if (result.status === 'FLAGGED') {
            result.violations.forEach((v: string) => {
              addLog(`[WARNING] Flagged violation: ${v}`, 'warn');
              setJournal(prev => {
                const last = prev[prev.length - 1];
                if (last && last.type === v && (Date.now() - requestTime) < 4000) {
                  return prev;
                }
                return [...prev, {
                  time: timeStr,
                  type: v,
                  details: `AI analysis flagged: ${v} — detected labels: ${details.detectedLabels.join(', ')}`
                }];
              });
            });
          }
        } catch (err) {
          console.error('Demo proctor frame scan failed:', err);
          const latency = Date.now() - requestTime;
          const mockResult = {
            status: 'OK',
            violations: [],
            details: {
              faceCount: 1,
              yaw: 0.8,
              pitch: -1.2,
              detectedLabels: ['Person', 'Computer'],
              warning: 'Running in offline simulation mode. Backend not reachable.'
            }
          };
          setLiveResults(mockResult);
          setApiJsonTrace(mockResult);
          addLog(`Offline Frame Scan #${scanCount + 1}: Secure (Fallback) | Latency=${latency}ms`, 'info');
        }
      };

      // Poll every 3 seconds
      intervalId = setInterval(analyzeFrame, 3000);
    }

    return () => clearInterval(intervalId);
  }, [step, examFinished, scanCount]);

  const addLog = (text: string, type: 'info' | 'warn' | 'alert' = 'info') => {
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    logIdRef.current += 1;
    setLogs(prev => [...prev, { text, type, time: timeStr, id: logIdRef.current }]);
  };

  const handleRequestCamera = async () => {
    setIsRequestingPermission(true);
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      // Clean up track immediately after checking
      stream.getTracks().forEach(track => track.stop());
      setHasPermission(true);
      addLog('Camera access granted by user.', 'info');
      setStep(2);
    } catch (err: any) {
      console.error('Camera permission denied:', err);
      setHasPermission(false);
      setError('Webcam access was denied. You must grant camera permission to run the live AI sandbox.');
      addLog('Camera access denied or hardware not found.', 'alert');
    } finally {
      setIsRequestingPermission(false);
    }
  };

  const handleCaptureBaseline = async () => {
    if (!webcamRef.current) return;
    setIsRegistering(true);
    setError('');

    addLog('Capturing reference snapshot...', 'info');
    const imageSrc = webcamRef.current.getScreenshot();
    if (!imageSrc) {
      setError('Failed to capture snapshot from webcam stream.');
      setIsRegistering(false);
      return;
    }

    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const response = await fetch(`${apiUrl}/api/proctor/demo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: imageSrc }),
      });

      if (!response.ok) {
        throw new Error(`Server returned error status ${response.status}`);
      }

      const result = await response.json();
      setIsRegistering(false);

      if (result.details.faceCount === 0) {
        setError('No face detected in reference snapshot. Please center your face in the oval and try again.');
        addLog('Baseline verification failed: No face detected.', 'warn');
        return;
      }

      if (result.details.faceCount > 1) {
        setError('Multiple faces detected. Please make sure you are alone in the camera frame.');
        addLog('Baseline verification failed: Multiple faces detected.', 'warn');
        return;
      }

      // Exact 1 face detected
      setRegisteredFace(result.details);
      addLog('Identity verification baseline registered successfully.', 'info');
      setStep(3);
    } catch (err) {
      console.warn('Backend unavailable, running offline baseline bypass:', err);
      setIsRegistering(false);
      // Offline fallback success
      setRegisteredFace({ faceCount: 1, yaw: 0, pitch: 0 });
      addLog('Offline Identity registered (bypass mode active).', 'info');
      setStep(3);
    }
  };

  const handleAnswer = (option: string) => {
    setSelectedAnswers(prev => ({
      ...prev,
      [currentQuestion]: option
    }));
    addLog(`Mock Question ${currentQuestion + 1} answered: ${option}`, 'info');
  };

  const handleFinishExam = () => {
    setExamFinished(true);
    addLog('Mock exam sheet submitted. Summarizing journal logs...', 'info');
    setStep(4);
  };

  const calculateIntegrityScore = () => {
    const penaltyPerViolation = 15;
    const score = 100 - (journal.length * penaltyPerViolation);
    return Math.max(0, score);
  };

  // Rendering loading layout if server/client hydration is incomplete
  if (!mounted) {
    return (
      <div className="flex-grow flex justify-center items-center bg-slate-950">
        <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
        <span className="text-neutral-400 text-sm ml-3">Loading Sandbox...</span>
      </div>
    );
  }

  // Bounding box color and state overlays in live exam sandbox
  const isFlagged = liveResults?.status === 'FLAGGED';
  const violationsList = liveResults?.violations || [];

  const faceMissingAlert = violationsList.some((v: string) => v.includes('Not Detected'));
  const phoneAlert = violationsList.some((v: string) => v.includes('Phone') || v.includes('Telephone'));
  const lookingAwayAlert = violationsList.some((v: string) => v.includes('Looking Away') || v.includes('gaze'));
  const multiFaceAlert = violationsList.some((v: string) => v.includes('Multiple'));

  return (
    <div className="flex-grow flex flex-col relative overflow-hidden bg-background text-foreground grid-bg-mesh min-h-screen">
      {/* Auroras */}
      <div className="absolute top-[-100px] left-[-100px] w-[500px] h-[500px] rounded-full bg-indigo-500/10 dark:bg-indigo-500/5 blur-[120px] pointer-events-none aurora-blob-1" />
      <div className="absolute bottom-[100px] right-[-100px] w-[600px] h-[600px] rounded-full bg-violet-600/10 dark:bg-violet-600/5 blur-[150px] pointer-events-none aurora-blob-2" />

      {/* Header */}
      <header className="w-full max-w-7xl mx-auto px-6 py-6 flex items-center justify-between z-10">
        <Link href="/" className="flex items-center gap-2">
          <Shield className="w-7 h-7 text-indigo-500" />
          <span className="font-bold text-xl tracking-tight bg-gradient-to-r from-foreground to-neutral-400 bg-clip-text text-transparent">ProctorPal</span>
        </Link>
        <div className="flex items-center gap-4">
          <span className="text-xs bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2.5 py-0.5 rounded-full font-bold">
            Live AI Sandbox
          </span>
          <button
            onClick={toggleTheme}
            className="p-2 rounded-xl bg-card border border-card-border hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-all text-foreground cursor-pointer"
            aria-label="Toggle theme"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-amber-400" />}
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-grow z-10 w-full max-w-6xl mx-auto px-6 py-6 flex flex-col justify-center items-center">

        {/* Step 1: Camera consent + permission */}
        {step === 1 && (
          <motion.div
            className="w-full max-w-md bg-card/40 backdrop-blur-md border border-card-border rounded-3xl p-8 glow-primary"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
          >
            {!showCameraStep ? (
              /* ── Phase A: Consent ── */
              <>
                <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-500 mb-6">
                  <Camera className="w-6 h-6" />
                </div>
                <h2 className="text-2xl font-bold mb-2">Camera Consent Check</h2>
                <p className="text-sm text-muted leading-relaxed mb-5">
                  This demo requires camera access to simulate AI-powered proctoring — periodic frame snapshots are analyzed for integrity detection.
                </p>
                <div className="bg-slate-950/20 border border-card-border/80 rounded-2xl p-4 mb-5">
                  <h4 className="font-bold text-[10px] text-neutral-400 mb-1.5 uppercase tracking-widest">Privacy Guarantee</h4>
                  <p className="text-xs text-muted leading-relaxed">
                    Captured frames are analyzed transiently in memory and are never stored, persisted, or shared with any third party. No images are written to disk or retained after analysis.
                  </p>
                </div>

                {/* Consent checkbox */}
                <button
                  type="button"
                  onClick={() => setDemoConsented(v => !v)}
                  className="flex items-start gap-3 text-sm text-foreground cursor-pointer w-full text-left mb-6"
                >
                  <span className={`mt-0.5 shrink-0 transition-colors ${demoConsented ? 'text-indigo-400' : 'text-muted'}`}>
                    {demoConsented
                      ? <CheckSquare className="w-5 h-5" />
                      : <Square className="w-5 h-5" />
                    }
                  </span>
                  <span className="leading-relaxed text-muted text-xs">
                    I understand my camera will be used for this demo session and agree to the privacy terms above.
                  </span>
                </button>

                <button
                  onClick={() => setShowCameraStep(true)}
                  disabled={!demoConsented}
                  className="w-full h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 cursor-pointer active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Continue <ArrowRight className="w-4 h-4" />
                </button>
              </>
            ) : (
              /* ── Phase B: Camera Permission Request ── */
              <>
                <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-500 mb-6">
                  <Camera className="w-6 h-6" />
                </div>
                <h2 className="text-2xl font-bold mb-2">Allow Camera Access</h2>
                <p className="text-sm text-muted leading-relaxed mb-6">
                  Click the button below — your browser will show a permission dialog. Select <strong className="text-foreground">Allow</strong> to start the demo.
                </p>

                {error && (
                  <div className="mb-5 p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  onClick={handleRequestCamera}
                  disabled={isRequestingPermission}
                  className="w-full h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 cursor-pointer active:scale-95 transition-all"
                >
                  {isRequestingPermission ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> Checking...</>
                  ) : (
                    <><Play className="w-4 h-4" /> Grant Camera Permission</>
                  )}
                </button>

                <button
                  onClick={() => setShowCameraStep(false)}
                  className="mt-4 text-xs text-muted hover:text-foreground transition-colors cursor-pointer w-full text-center"
                >
                  ← Back
                </button>
              </>
            )}
          </motion.div>
        )}

        {/* Step 2: Facial Registration Baseline */}
        {step === 2 && (
          <motion.div
            className="w-full max-w-md bg-card/40 backdrop-blur-md border border-card-border rounded-3xl p-8 glow-primary flex flex-col items-center"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <h2 className="text-2xl font-bold mb-2">Align Face Reference</h2>
            <p className="text-xs text-muted text-center max-w-xs leading-relaxed mb-6">
              Position your face in the center of the viewport below. We will analyze a single frame to register your baseline identity signature.
            </p>

            <div className="w-full aspect-[4/3] rounded-2xl border border-card-border bg-slate-950/60 overflow-hidden relative flex items-center justify-center shadow-inner mb-6">
              {/* Webcam stream */}
              <Webcam
                audio={false}
                ref={webcamRef}
                screenshotFormat="image/jpeg"
                screenshotQuality={0.7}
                className="w-full h-full object-cover"
                videoConstraints={{ width: 480, height: 360, facingMode: 'user' }}
              />

              {/* Target Oval Face Overlay */}
              <div className="absolute inset-0 border-4 border-slate-950/80 pointer-events-none flex items-center justify-center">
                <div className="w-44 h-56 border-2 border-dashed border-indigo-400 rounded-[50%] bg-transparent shadow-[0_0_0_100vw_rgba(9,9,11,0.65)]" />
              </div>
            </div>

            {error && (
              <div className="w-full mb-6 p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              onClick={handleCaptureBaseline}
              disabled={isRegistering}
              className="w-full h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 cursor-pointer active:scale-95 transition-all"
            >
              {isRegistering ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Analyzing Facial Structure...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Capture & Register Baseline
                </>
              )}
            </button>
          </motion.div>
        )}

        {/* Step 3: Interactive Proctoring Exam Sandbox */}
        {step === 3 && (
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch" style={{ height: 'calc(100vh - 9rem)', maxHeight: '800px' }}>

            {/* ── Left column: Camera + Logs ── */}
            <div className="lg:col-span-5 flex flex-col gap-3 min-h-0">

              {/* Camera feed — fixed aspect, takes ~55% of column height */}
              <div className="bg-card/40 backdrop-blur-md border border-card-border rounded-2xl p-3 relative flex-shrink-0" style={{ flex: '0 0 auto' }}>
                <div className="absolute top-2.5 left-3.5 flex items-center gap-1.5 z-20">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                  <span className="text-[8px] uppercase font-black tracking-widest text-red-500/80">PROCTOR ACTIVE</span>
                </div>

                <div className="flex justify-between items-center mb-2 mt-1">
                  <span className="text-[10px] font-bold text-neutral-400">Live Feedback Overlay</span>
                  {scanCount >= 15 ? (
                    <span className="px-2 py-0.5 rounded-full text-[8px] font-extrabold bg-amber-500/10 text-amber-400 border border-amber-500/20">AI PAUSED</span>
                  ) : !isFlagged ? (
                    <span className="px-2 py-0.5 rounded-full text-[8px] font-extrabold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">SECURE</span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[8px] font-extrabold bg-red-500/10 text-red-500 border border-red-500/20 animate-pulse">VIOLATION</span>
                  )}
                </div>

                {/* Demo limit indicator */}
                <div className="flex items-center gap-3 mb-2 px-0.5">
                  {/* Scan budget bar */}
                  <div className="flex-1">
                    <div className="flex justify-between items-center mb-0.5">
                      <span className="text-[8px] text-neutral-500 font-bold uppercase tracking-wider">AI Scans</span>
                      <span className={`text-[8px] font-mono font-bold ${scanCount >= 15 ? 'text-amber-400' : scanCount >= 10 ? 'text-amber-500' : 'text-emerald-500'}`}>
                        {Math.min(scanCount, 15)}/15
                      </span>
                    </div>
                    <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          scanCount >= 15 ? 'bg-amber-400' : scanCount >= 10 ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.min((scanCount / 15) * 100, 100)}%` }}
                      />
                    </div>
                  </div>
                  {/* Time remaining */}
                  <div className="text-right shrink-0">
                    <div className="text-[8px] text-neutral-500 font-bold uppercase tracking-wider mb-0.5">Time Left</div>
                    <span className={`text-[9px] font-mono font-bold ${
                      sessionDuration >= 90 ? 'text-red-400' : sessionDuration >= 60 ? 'text-amber-400' : 'text-muted'
                    }`}>
                      {Math.floor(Math.max(0, 120 - sessionDuration) / 60).toString().padStart(2, '0')}:
                      {(Math.max(0, 120 - sessionDuration) % 60).toString().padStart(2, '0')}
                    </span>
                  </div>
                </div>

                <div className="relative w-full aspect-[4/3] bg-slate-950 rounded-xl overflow-hidden border border-card-border flex items-center justify-center">
                  <Webcam
                    audio={false}
                    ref={webcamRef}
                    screenshotFormat="image/jpeg"
                    screenshotQuality={0.7}
                    className={`w-full h-full object-cover transition-opacity duration-300 ${faceMissingAlert ? 'opacity-35' : 'opacity-80'}`}
                    videoConstraints={{ width: 480, height: 360, facingMode: 'user' }}
                  />

                  {/* Scan line */}
                  <div className="absolute inset-0 pointer-events-none z-10 border border-white/5 rounded-xl">
                    <motion.div
                      className="absolute left-0 w-full h-0.5 bg-gradient-to-r from-transparent via-indigo-500/50 to-transparent shadow-[0_0_10px_#6366f1] z-10"
                      animate={{ top: ['0%', '98%', '0%'] }}
                      transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
                    />
                  </div>

                  {/* Bounding box */}
                  <AnimatePresence>
                    {!faceMissingAlert && (
                      <motion.div className="absolute inset-0 flex items-center justify-center pointer-events-none" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                        <div className={`w-40 h-40 border-2 rounded-xl flex items-start justify-start p-1 ${isFlagged ? 'border-red-500 shadow-[0_0_15px_rgba(239,68,68,0.25)]' : 'border-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.25)]'}`}>
                          <span className={`text-[7px] font-bold px-1 py-0.5 rounded border ${isFlagged ? 'bg-red-950/80 text-red-400 border-red-500/20' : 'bg-emerald-950/80 text-emerald-400 border-emerald-500/20'}`}>
                            {isFlagged ? 'FLAGGED' : 'VERIFIED'}
                          </span>
                        </div>
                      </motion.div>
                    )}
                    {faceMissingAlert && (
                      <motion.div className="absolute inset-0 flex flex-col items-center justify-center bg-red-950/20 border-2 border-red-500 pointer-events-none p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                        <AlertTriangle className="w-7 h-7 text-red-500 mb-1 animate-bounce" />
                        <span className="text-[9px] text-red-500 font-extrabold bg-red-950/85 px-2 py-0.5 rounded border border-red-500/20 uppercase tracking-wider">Candidate Missing</span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Diagnostics log — fills remaining space, scrolls internally */}
              <div className="bg-card/40 backdrop-blur-md border border-card-border rounded-2xl p-3 flex flex-col min-h-0 flex-1">
                <div className="flex items-center gap-2 mb-2 shrink-0">
                  <Terminal className="w-3.5 h-3.5 text-indigo-400" />
                  <span className="text-[9px] font-bold text-neutral-400 uppercase tracking-widest">Diagnostics Console</span>
                  <span className="ml-auto text-[8px] font-mono text-muted">{logs.length} events</span>
                </div>
                <div className="bg-slate-950 border border-card-border/80 rounded-xl p-3 font-mono text-[9px] flex-1 overflow-y-auto text-emerald-400 shadow-inner min-h-0">
                  {logs.map((log) => (
                    <div key={log.id} className={`mb-1 leading-relaxed ${
                      log.type === 'warn' ? 'text-amber-400' :
                      log.type === 'alert' ? 'text-red-400' : 'text-emerald-400'
                    }`}>
                      <span className="text-neutral-600">[{log.time}]</span> {log.text}
                    </div>
                  ))}
                  <div ref={consoleEndRef} />
                </div>
              </div>
            </div>

            {/* ── Right column: Exam question card ── */}
            <div className="lg:col-span-7 flex flex-col min-h-0">
              <div className="bg-card/45 backdrop-blur-md border border-card-border rounded-2xl p-5 flex flex-col flex-1 min-h-0">

                {/* Card header */}
                <div className="flex justify-between items-center border-b border-card-border/50 pb-3 mb-4 shrink-0">
                  <div>
                    <span className="text-[9px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2 py-0.5 rounded-full font-bold">
                      Section 1: AI Integration Basics
                    </span>
                    <h3 className="font-bold text-base text-foreground mt-1">Mock Exam Session</h3>
                  </div>
                  <div className="text-right">
                    <span className="text-[9px] font-bold text-neutral-400 uppercase tracking-wider block">Duration</span>
                    <span className="font-mono text-sm font-bold text-indigo-500">
                      {Math.floor(sessionDuration / 60).toString().padStart(2, '0')}:
                      {(sessionDuration % 60).toString().padStart(2, '0')}
                    </span>
                  </div>
                </div>

                {/* Question body — scrolls only if content is huge */}
                <div className="flex-1 min-h-0 overflow-y-auto pr-1">
                  <div className="flex justify-between items-center mb-3">
                    <span className="text-xs text-indigo-400 font-bold uppercase tracking-wider">
                      Question {currentQuestion + 1} of {mockQuestions.length}
                    </span>
                    <span className="text-[10px] text-muted">Auto-saved</span>
                  </div>

                  <p className="font-semibold text-sm leading-relaxed mb-4 text-foreground">
                    {mockQuestions[currentQuestion].question}
                  </p>

                  <div className="space-y-2">
                    {mockQuestions[currentQuestion].options.map((option, idx) => {
                      const letter = option.charAt(0);
                      const isSelected = selectedAnswers[currentQuestion] === letter;
                      return (
                        <button
                          key={idx}
                          onClick={() => handleAnswer(letter)}
                          className={`w-full text-left p-3 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                            isSelected
                              ? 'tab-selected'
                              : 'bg-slate-950/5 border-card-border hover:bg-neutral-100 dark:hover:bg-neutral-800/40 text-muted hover:text-foreground'
                          }`}
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Navigation footer */}
                <div className="flex justify-between items-center pt-3 border-t border-card-border/30 shrink-0 mt-3">
                  <button
                    onClick={() => setCurrentQuestion(prev => Math.max(0, prev - 1))}
                    disabled={currentQuestion === 0}
                    className="py-2 px-4 rounded-xl border border-card-border text-xs font-bold hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40 transition-all cursor-pointer text-foreground"
                  >
                    Previous
                  </button>
                  {currentQuestion < mockQuestions.length - 1 ? (
                    <button
                      onClick={() => setCurrentQuestion(prev => Math.min(mockQuestions.length - 1, prev + 1))}
                      className="py-2 px-5 rounded-xl bg-card border border-card-border hover:bg-neutral-100 dark:hover:bg-neutral-800 text-foreground text-xs font-bold transition-all cursor-pointer"
                    >
                      Next Question
                    </button>
                  ) : (
                    <button
                      onClick={handleFinishExam}
                      className="btn-shimmer py-2 px-6 rounded-xl text-white text-xs font-bold transition-all shadow-md cursor-pointer"
                    >
                      Finish &amp; View Report
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Focus loss warning popover */}
            <AnimatePresence>
              {showFocusWarning && (
                <motion.div
                  className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-50 p-6"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                >
                  <motion.div
                    className="bg-card border-2 border-red-500 rounded-3xl p-8 max-w-md w-full text-center relative shadow-[0_0_30px_rgba(239,68,68,0.2)]"
                    initial={{ scale: 0.9, y: 15 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, y: 15 }}
                  >
                    <div className="w-14 h-14 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-500 mx-auto mb-5 animate-pulse">
                      <AlertTriangle className="w-7 h-7" />
                    </div>
                    <h3 className="text-xl font-bold text-red-500 mb-2 uppercase tracking-wide">Focus Lost!</h3>
                    <p className="text-sm text-muted leading-relaxed mb-6">
                      Exiting the exam tab is logged as a violation in the proctoring journal.
                    </p>
                    <button
                      onClick={() => { setShowFocusWarning(false); addLog('Focus returned to exam sheet.', 'info'); }}
                      className="w-full h-11 rounded-xl bg-red-500 hover:bg-red-600 text-white font-semibold text-xs uppercase tracking-wider transition-all shadow-md shadow-red-500/20 cursor-pointer active:scale-95"
                    >
                      Return to Exam
                    </button>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Step 4: Summary Report Card */}
        {step === 4 && (
          <motion.div
            className="w-full max-w-2xl bg-card/45 backdrop-blur-md border border-card-border rounded-3xl p-8 glow-primary"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-card-border/50 pb-5 mb-6 gap-4">
              <div>
                <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2.5 py-0.5 rounded-full font-bold">
                  Demo Session Complete
                </span>
                <h2 className="text-2xl font-bold mt-1.5">Proctor Session Journal</h2>
              </div>
              <div className="bg-slate-950 border border-card-border/60 rounded-2xl p-4 flex gap-6 shadow-inner">
                <div className="text-center">
                  <span className="text-[9px] text-neutral-500 uppercase font-black block">INTEGRITY</span>
                  <span className={`font-mono text-lg font-bold ${calculateIntegrityScore() > 60 ? 'text-emerald-500' : 'text-red-500'}`}>
                    {calculateIntegrityScore()}%
                  </span>
                </div>
                <div className="w-[1px] bg-card-border" />
                <div className="text-center">
                  <span className="text-[9px] text-neutral-500 uppercase font-black block">TIMINGS</span>
                  <span className="font-mono text-lg font-bold text-indigo-400">
                    {sessionDuration}s
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-5">
              {/* Exam review stats */}
              <div>
                <h4 className="font-bold text-xs text-neutral-400 uppercase tracking-wider mb-2">Metrics Summary</h4>
                <div className="grid grid-cols-3 gap-4">
                  <div className="p-3.5 bg-slate-950/20 border border-card-border rounded-2xl">
                    <span className="text-[9px] text-neutral-500 block">AI Scans Run</span>
                    <span className="font-bold text-sm font-mono mt-0.5 block">{scanCount}</span>
                  </div>
                  <div className="p-3.5 bg-slate-950/20 border border-card-border rounded-2xl">
                    <span className="text-[9px] text-neutral-500 block">Questions Answered</span>
                    <span className="font-bold text-sm font-mono mt-0.5 block">
                      {Object.keys(selectedAnswers).length} / {mockQuestions.length}
                    </span>
                  </div>
                  <div className="p-3.5 bg-slate-950/20 border border-card-border rounded-2xl">
                    <span className="text-[9px] text-neutral-500 block">Violations Logged</span>
                    <span className="font-bold text-sm font-mono mt-0.5 block text-amber-500">{journal.length}</span>
                  </div>
                </div>
              </div>

              {/* Detailed Journal Log list */}
              <div>
                <h4 className="font-bold text-xs text-neutral-400 uppercase tracking-wider mb-2">Chronological Alerts Journal</h4>
                {journal.length === 0 ? (
                  <div className="bg-emerald-500/5 border border-emerald-500/10 rounded-2xl p-6 text-center text-emerald-500 flex flex-col items-center gap-2">
                    <CheckCircle2 className="w-8 h-8" />
                    <span className="text-xs font-bold">Perfect session. Zero violations logged.</span>
                    <span className="text-[10px] text-emerald-500/70">Candidate was focused and workspace was fully secure.</span>
                  </div>
                ) : (
                  <div className="border border-card-border rounded-2xl overflow-hidden divide-y divide-card-border/50 max-h-48 overflow-y-auto">
                    {journal.map((item, idx) => (
                      <div key={idx} className="p-3.5 bg-slate-950/10 flex justify-between items-start gap-4 text-xs">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-mono text-[10px] text-neutral-500 font-bold">{item.time}</span>
                            <span className="font-bold text-amber-500 dark:text-amber-400">{item.type}</span>
                          </div>
                          <p className="text-muted leading-relaxed text-[11px]">{item.details}</p>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[8px] font-bold bg-red-500/10 text-red-500 border border-red-500/20 shrink-0">
                          FLAGGED
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* CTAs */}
            <div className="flex flex-col sm:flex-row gap-4 mt-8 pt-6 border-t border-card-border/30">
              <button
                onClick={() => {
                  setStep(1);
                  setHasPermission(null);
                  setError('');
                  setRegisteredFace(null);
                  setSelectedAnswers({});
                  setCurrentQuestion(0);
                  setLogs([]);
                  setJournal([]);
                  setSessionDuration(0);
                  setScanCount(0);
                  setApiJsonTrace(null);
                  setLiveResults(null);
                  setExamFinished(false);
                }}
                className="flex-1 h-12 rounded-xl bg-card border border-card-border hover:bg-neutral-100 dark:hover:bg-neutral-800 text-foreground font-semibold text-xs uppercase tracking-wider transition-all cursor-pointer active:scale-95 flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry Live Sandbox
              </button>

              <Link
                href="/register"
                className="flex-grow flex-shrink-0 sm:w-64 h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-semibold text-xs uppercase tracking-wider transition-all shadow-md shadow-indigo-500/20 active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                Register as Educator
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </motion.div>
        )}
      </main>

      {/* Footer */}
      <footer className="w-full border-t border-card-border py-6 bg-card/30 backdrop-blur-md z-10">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-neutral-500">
          <span>&copy; {new Date().getFullYear()} ProctorPal. All rights reserved.</span>
          <div className="flex gap-4">
            <Link href="/" className="hover:text-foreground transition-colors">Back to Homepage</Link>
            <span className="hover:text-foreground transition-colors cursor-pointer">Privacy Policy</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
