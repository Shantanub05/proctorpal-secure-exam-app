'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Shield,
  Eye,
  Smartphone,
  LogOut,
  ArrowRight,
  Sun,
  Moon,
  CheckCircle,
  Video,
  Server,
  Users,
  Monitor,
  Lock,
  AlertTriangle,
  HelpCircle,
  ChevronDown,
  Camera,
  RotateCcw,
  Zap,
  Activity,
  TrendingUp,
  Star,
} from 'lucide-react';
import {
  motion,
  AnimatePresence,
  useScroll,
  useTransform,
  useSpring,
  useInView,
} from 'framer-motion';
import { useTheme } from './ThemeContext';

/* ─── Reusable fade-in-up when section scrolls into view ─── */
function FadeUp({
  children,
  delay = 0,
  className = '',
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-80px' });
  return (
    <motion.div
      ref={ref}
      className={className}
      initial={{ opacity: 0, y: 36 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

/* ─── Animated number counter ─── */
function Counter({ target, suffix = '' }: { target: string; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const [displayed, setDisplayed] = useState('0');

  useEffect(() => {
    if (!inView) return;
    const numericPart = parseFloat(target.replace(/[^0-9.]/g, ''));
    if (isNaN(numericPart)) { setDisplayed(target); return; }
    let start = 0;
    const duration = 1800;
    const step = 16;
    const increment = numericPart / (duration / step);
    const timer = setInterval(() => {
      start = Math.min(start + increment, numericPart);
      const prefix = target.match(/^[^0-9]*/)?.[0] ?? '';
      const postfix = target.match(/[^0-9.]+$/)?.[0] ?? '';
      setDisplayed(`${prefix}${start >= 1 ? Math.floor(start) : start.toFixed(1)}${postfix}${suffix}`);
      if (start >= numericPart) clearInterval(timer);
    }, step);
    return () => clearInterval(timer);
  }, [inView, target, suffix]);

  return <span ref={ref}>{displayed}</span>;
}

export default function Home() {
  const { theme, toggleTheme } = useTheme();

  const [scenario, setScenario] = useState<'normal' | 'headpose' | 'phone' | 'multiface'>('normal');
  const [logs, setLogs] = useState<Array<{ text: string; type: 'info' | 'warn' | 'alert'; id: number }>>([
    { text: '[SYSTEM] Initializing smart proctoring system...', type: 'info', id: 1 },
    { text: '[SYSTEM] Dynamic proctor console active.', type: 'info', id: 2 },
    { text: '[AI] Click a scenario below to preview simulated AI analysis.', type: 'info', id: 3 },
  ]);
  const consoleEndRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<HTMLDivElement>(null);
  const logIdRef = useRef(3);
  const hasInteracted = useRef(false);

  const [activeStep, setActiveStep] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [mouseCoords, setMouseCoords] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 200, damping: 30 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setMouseCoords({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    }
  };

  useEffect(() => {
    if (hasInteracted.current && terminalRef.current) {
      // Scroll only the terminal container — NOT the page
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [logs]);

  const addLog = (text: string, type: 'info' | 'warn' | 'alert' = 'info') => {
    hasInteracted.current = true;
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    logIdRef.current += 1;
    setLogs(prev => [...prev, { text: `[${time}] ${text}`, type, id: logIdRef.current }]);
  };

  const handleScenarioChange = (s: 'normal' | 'headpose' | 'phone' | 'multiface') => {
    setScenario(s);
    if (s === 'normal') {
      addLog('Simulating normal state: Identity matched successfully.', 'info');
      addLog('Gaze orientation check: Candidate focused on screen.', 'info');
    } else if (s === 'headpose') {
      addLog('[WARNING] Attention check: Candidate gaze redirected off-screen.', 'warn');
    } else if (s === 'phone') {
      addLog('[ALERT] Workspace check: Mobile Phone detected in active view.', 'alert');
    } else if (s === 'multiface') {
      addLog('[ALERT] Security check: Unauthorized face detected in background.', 'alert');
    }
  };

  const steps = [
    {
      badge: 'Step 01', title: 'Identity Verification',
      descriptions: [
        'Secure registration using verified email baseline credentials.',
        'Facial reference baseline captured on verification setup.',
        'Immediate biometric comparison to prevent impersonation.',
      ],
      icon: <Video className="w-8 h-8 text-indigo-400" />,
      graphicText: 'Identity Verified', graphicDesc: 'Verify candidate identity against authorized registration in under 2 seconds.',
    },
    {
      badge: 'Step 02', title: 'Hardware & Feed Check',
      descriptions: [
        'Automatic checks for video stream and screen sharing focus.',
        'Warning if webcam feed is disconnected or hidden.',
        'Prevents video loops and pre-recorded feeds.',
      ],
      icon: <Monitor className="w-8 h-8 text-indigo-400" />,
      graphicText: 'Hardware Authorized', graphicDesc: 'Enforces raw, tamper-proof device inputs to block virtual webcam hacks.',
    },
    {
      badge: 'Step 03', title: 'Browser Lockdown',
      descriptions: [
        'Enforces full-screen focus and logs warnings if window exits.',
        'Blocks tab switching and split screen view.',
        'Disables keyboard copy-paste shortcuts inside portal.',
      ],
      icon: <Lock className="w-8 h-8 text-indigo-400" />,
      graphicText: 'Strict Exam Window', graphicDesc: 'Restricts candidate viewport exclusively to active questions.',
    },
    {
      badge: 'Step 04', title: 'Real-time AI Proctor',
      descriptions: [
        'Webcam snapshots securely analyzed every few seconds.',
        'Head pose angle limits alert proctors if looking away.',
        'Violation logs stream directly to the admin dashboard.',
      ],
      icon: <Server className="w-8 h-8 text-indigo-400" />,
      graphicText: 'Secure Integrity Stream', graphicDesc: 'Flags are captured instantly and loaded in the educator dashboard.',
    },
  ];

  const faqs = [
    { q: 'How does the browser lockdown mechanism work?', a: 'ProctorPal monitors screen focus using secure browser state listeners. It detects whenever a candidate exits fullscreen or clicks out of the test sheet, instantly warning the candidate and notifying the supervisor.' },
    { q: 'Are the camera snapshots stored securely?', a: 'Yes. Snapshots are stored inside a private cloud vault with strict access controls, ensuring privacy compliance at all times.' },
    { q: 'Does this require high internet speeds?', a: 'No. ProctorPal is optimized for low-bandwidth environments. It processes lightweight snapshots periodically instead of heavy continuous video streams.' },
    { q: 'Can supervisors disqualify candidates remotely?', a: 'Yes. Educators have access to a real-time monitor console and can instantly terminate any candidate session with a single click.' },
  ];

  const isNormal = scenario === 'normal';
  const isHeadpose = scenario === 'headpose';
  const isPhone = scenario === 'phone';
  const isMultiface = scenario === 'multiface';
  const isFlagged = isPhone || isMultiface;

  const scenarioBadge = isNormal
    ? { label: 'SECURE', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' }
    : isHeadpose
    ? { label: 'ATTENTION WARNING', cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30' }
    : { label: 'VIOLATION FLAGGED', cls: 'bg-red-500/15 text-red-400 border-red-500/30' };

  const features = [
    { icon: <Eye className="w-5 h-5" />, title: 'Face Recognition', desc: 'Verifies candidate identity and flags proxy examinees in real-time.', color: 'indigo' },
    { icon: <Smartphone className="w-5 h-5" />, title: 'Device Detection', desc: 'Flags prohibited items like phones and headphones instantly.', color: 'violet' },
    { icon: <Shield className="w-5 h-5" />, title: 'Browser Lockdown', desc: 'Enforces fullscreen, restricts copy-paste, flags tab switches.', color: 'blue' },
    { icon: <LogOut className="w-5 h-5" />, title: 'Remote Terminate', desc: 'Instantly terminate cheating sessions from admin dashboard.', color: 'indigo' },
  ];

  const stats = [
    { num: '99.9%', label: 'AI Accuracy', desc: 'Classification confidence', icon: <TrendingUp className="w-5 h-5" /> },
    { num: '<100ms', label: 'Alert Latency', desc: 'Real-time violation stream', icon: <Zap className="w-5 h-5" /> },
    { num: '10M+', label: 'Snapshot Capacity', desc: 'Concurrent candidate scale', icon: <Activity className="w-5 h-5" /> },
    { num: '0%', label: 'False Disqualifications', desc: 'Soft-warning guard rails', icon: <Star className="w-5 h-5" /> },
  ];

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      className="flex-1 flex flex-col relative overflow-hidden bg-background text-foreground grid-bg-mesh min-h-screen"
      style={{
        // @ts-ignore
        '--mouse-x': `${mouseCoords.x}px`,
        '--mouse-y': `${mouseCoords.y}px`,
      }}
    >
      {/* ── Scroll progress bar ── */}
      <motion.div
        className="fixed top-0 left-0 right-0 h-[3px] origin-left z-[100]"
        style={{ scaleX, backgroundColor: 'var(--primary)' }}
      />

      {/* ── Aurora blobs ── */}
      <div className="absolute top-[-150px] left-[-120px] w-[600px] h-[600px] rounded-full bg-indigo-500/10 blur-[130px] pointer-events-none aurora-blob-1" />
      <div className="absolute top-[40%] right-[-150px] w-[700px] h-[700px] rounded-full bg-violet-600/10 blur-[160px] pointer-events-none aurora-blob-2" />
      <div className="absolute bottom-[-100px] left-[30%] w-[500px] h-[500px] rounded-full bg-blue-500/8 blur-[120px] pointer-events-none aurora-blob-3" />

      {/* ══════════ NAVBAR ══════════ */}
      <motion.header
        className="fixed top-0 left-0 right-0 z-50 nav-glass"
        initial={{ y: -70, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link href="/">
            <motion.div
              className="flex items-center gap-2.5"
              whileHover={{ scale: 1.03 }}
              transition={{ type: 'spring', stiffness: 400 }}
            >
              <div className="w-8 h-8 rounded-xl flex items-center justify-center shadow-lg" style={{ backgroundColor: 'var(--primary)', boxShadow: 'var(--glow-color) 0 4px 18px' }}>
                <Shield className="w-4 h-4 text-white" />
              </div>
              <span className="logo-text font-black text-xl tracking-tight">ProctorPal</span>
            </motion.div>
          </Link>

          <div className="flex items-center gap-3">
            <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}>
              <Link
                href="/login"
                className="text-sm font-bold px-4 py-2 rounded-xl btn-outline hidden sm:flex items-center gap-1.5"
              >
                Sign In
              </Link>
            </motion.div>
            <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}>
              <Link
                href="/register"
                className="text-sm font-bold px-4 py-2 rounded-xl btn-outline hidden sm:flex items-center gap-1.5"
              >
                Register
              </Link>
            </motion.div>
            <motion.button
              onClick={toggleTheme}
              className="w-9 h-9 rounded-xl btn-outline flex items-center justify-center"
              aria-label="Toggle theme"
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={mounted ? theme : 'dark'}
                  initial={{ rotate: -90, opacity: 0, scale: 0.5 }}
                  animate={{ rotate: 0, opacity: 1, scale: 1 }}
                  exit={{ rotate: 90, opacity: 0, scale: 0.5 }}
                  transition={{ duration: 0.2 }}
                >
                  {mounted && theme === 'light'
                    ? <Moon className="w-4 h-4 text-indigo-500" />
                    : <Sun className="w-4 h-4 text-amber-400" />}
                </motion.span>
              </AnimatePresence>
            </motion.button>
          </div>
        </div>
      </motion.header>

      {/* ══════════ MAIN ══════════ */}
      <main className="flex-grow z-10 w-full max-w-7xl mx-auto px-6 pt-24 flex flex-col">

        {/* ── HERO ── */}
        <section className="flex flex-col justify-center items-center text-center pt-16 pb-20 md:pt-24 md:pb-28">
          <motion.div
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/25 text-xs font-bold text-indigo-400 mb-8"
            initial={{ opacity: 0, scale: 0.8, y: -20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.5, ease: 'backOut' }}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 dot-blink" />
            AI-Powered Integrity Protection Suite
          </motion.div>

          <motion.h1
            className="text-5xl sm:text-7xl lg:text-8xl font-black tracking-tight max-w-5xl mb-7 text-reveal-gradient leading-[1.02]"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          >
            Tamper-Proof<br />Remote Proctoring
          </motion.h1>

          <motion.p
            className="text-muted text-lg sm:text-xl max-w-2xl mb-10 leading-relaxed"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2 }}
          >
            Ensure absolute integrity for digital examinations using advanced,
            real-time computer vision analysis — without sacrificing student ease of use.
          </motion.p>

          <motion.div
            className="flex flex-col sm:flex-row gap-4"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
          >
            <motion.div whileHover={{ scale: 1.04, y: -2 }} whileTap={{ scale: 0.97 }}>
              <Link
                href="/demo"
                className="btn-shimmer h-13 px-8 py-3.5 rounded-2xl text-white font-bold text-sm flex items-center justify-center gap-2 shadow-xl shadow-indigo-500/25 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                Try Live AI Sandbox
                <ArrowRight className="w-4 h-4" />
              </Link>
            </motion.div>
            <motion.div whileHover={{ scale: 1.03, y: -1 }} whileTap={{ scale: 0.97 }}>
              <Link
                href="/register"
                className="btn-outline h-13 px-8 py-3.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                Register
              </Link>
            </motion.div>
          </motion.div>


        </section>

        {/* ── VISUAL AI FEED MONITOR ── */}
        <FadeUp className="py-16 border-t border-card-border">
          <div className="text-center mb-12">
            <span className="inline-block text-xs font-bold text-indigo-400 uppercase tracking-widest mb-3 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20">
              Live Preview
            </span>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight mb-4 text-foreground">
              Visual <span className="text-indigo-400">AI Feed Monitor</span>
            </h2>
            <p className="text-muted max-w-xl mx-auto text-base">
              Select a scenario to see how the proctoring engine overlays anomalies and logs security flags in real-time.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 max-w-5xl mx-auto items-stretch">
            {/* Monitor Box */}
            <div className="lg:col-span-7 rounded-3xl p-6 flex flex-col justify-between border border-card-border glow-primary relative overflow-hidden card-base">
              {/* Live indicator */}
              <div className="absolute top-3 left-4 flex items-center gap-1.5 z-20">
                <span className="w-2 h-2 rounded-full bg-red-500 dot-blink" />
                <span className="text-[9px] uppercase font-black tracking-widest text-red-400">SIMULATED FEED</span>
              </div>

              <div className="w-full">
                <div className="flex justify-between items-center mb-4 mt-1">
                  <h4 className="font-bold text-sm text-foreground">Webcam Monitor Stream</h4>
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={scenario}
                      className={`px-3 py-1 rounded-full text-[9px] font-black border flex items-center gap-1.5 ${scenarioBadge.cls}`}
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.8 }}
                      transition={{ duration: 0.2 }}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        isNormal ? 'bg-emerald-400' : isHeadpose ? 'bg-amber-400 animate-pulse' : 'bg-red-400 animate-ping'
                      }`} />
                      {scenarioBadge.label}
                    </motion.span>
                  </AnimatePresence>
                </div>

                <div className="relative w-full aspect-[4/3] bg-slate-950 rounded-2xl overflow-hidden border border-card-border/60 flex items-center justify-center">
                  <AnimatePresence mode="wait">
                    <motion.img
                      key={scenario}
                      src={
                        isHeadpose ? '/candidate_looking_away.png' :
                        isPhone ? '/candidate_with_phone.png' :
                        isMultiface ? '/candidate_multiface.png' :
                        '/candidate_normal.png'
                      }
                      alt={`Scenario: ${scenario}`}
                      className="absolute inset-0 w-full h-full object-cover"
                      initial={{ opacity: 0, scale: 1.05 }}
                      animate={{ opacity: 0.85, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.98 }}
                      transition={{ duration: 0.4, ease: 'easeOut' }}
                    />
                  </AnimatePresence>

                  {/* Scanning overlay */}
                  <div className="absolute inset-0 pointer-events-none z-10">
                    <div className="scan-line" />
                    {/* Corner markers */}
                    {['top-3 left-3 border-t-2 border-l-2', 'top-3 right-3 border-t-2 border-r-2',
                      'bottom-3 left-3 border-b-2 border-l-2', 'bottom-3 right-3 border-b-2 border-r-2'].map((cls, i) => (
                      <div key={i} className={`absolute w-5 h-5 border-indigo-400/50 ${cls}`} />
                    ))}
                  </div>

                  {/* Bounding box overlay */}
                  <AnimatePresence>
                    {!isHeadpose && (
                      <motion.div
                        className="absolute inset-0 flex items-center justify-center pointer-events-none z-20"
                        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        transition={{ duration: 0.3 }}
                      >
                        <motion.div
                          className={`w-44 h-52 border-2 rounded-xl flex items-start p-1.5 ${
                            isFlagged ? 'border-red-500 shadow-[0_0_20px_rgba(239,68,68,0.3)]'
                            : 'border-emerald-500 shadow-[0_0_20px_rgba(16,185,129,0.25)]'
                          }`}
                          animate={isFlagged ? { borderColor: ['#ef4444', '#ff6b6b', '#ef4444'] } : {}}
                          transition={{ duration: 0.8, repeat: Infinity }}
                        >
                          <span className={`text-[8px] font-black px-1.5 py-0.5 rounded border ${
                            isFlagged
                              ? 'bg-red-950/90 text-red-400 border-red-500/30'
                              : 'bg-emerald-950/90 text-emerald-400 border-emerald-500/30'
                          }`}>
                            {isFlagged ? '⚠ ANOMALY' : '✓ REGISTERED'}
                          </span>
                        </motion.div>
                      </motion.div>
                    )}
                    {isHeadpose && (
                      <motion.div
                        className="absolute top-3 left-1/2 -translate-x-1/2 z-20 bg-amber-950/90 border border-amber-500/30 rounded-lg px-3 py-1.5 flex items-center gap-1.5"
                        initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
                      >
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                        <span className="text-[9px] font-black text-amber-400 uppercase tracking-wider">Gaze Off-Screen · Yaw 28°</span>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Frame scan counter */}
                  <div className="absolute bottom-2 right-2 z-20 bg-black/60 backdrop-blur-sm rounded-lg px-2 py-1 flex items-center gap-1">
                    <Activity className="w-2.5 h-2.5 text-indigo-400" />
                    <span className="text-[8px] font-mono text-indigo-300">SCAN ACTIVE</span>
                  </div>
                </div>
              </div>

              {/* Scenario buttons */}
              <div className="mt-5">
                <h5 className="font-bold text-[10px] text-muted mb-3 uppercase tracking-widest">Select Proctor Scenario</h5>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { key: 'normal', label: 'Secure Face', icon: '✓' },
                    { key: 'headpose', label: 'Looking Away', icon: '👁' },
                    { key: 'phone', label: 'Phone Use', icon: '📱' },
                    { key: 'multiface', label: 'Multi-Face', icon: '👥' },
                  ].map(item => (
                    <motion.button
                      key={item.key}
                      onClick={() => handleScenarioChange(item.key as any)}
                      className={`py-2.5 px-3 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                        scenario === item.key
                          ? 'tab-selected'
                          : 'tab-idle'
                      }`}
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scale: 0.96 }}
                    >
                      <span className="mr-1">{item.icon}</span>
                      {item.label}
                    </motion.button>
                  ))}
                </div>
              </div>
            </div>

            {/* Diagnostic Console */}
            <div className="lg:col-span-5 rounded-3xl p-6 flex flex-col justify-between border border-card-border glow-primary relative card-base">
              <div className="flex flex-col h-full gap-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-foreground">Diagnostics Terminal</h4>
                  <motion.button
                    onClick={() => {
                      hasInteracted.current = false;
                      logIdRef.current = 3;
                      setLogs([
                        { text: '[SYSTEM] Initializing smart proctoring system...', type: 'info', id: 1 },
                        { text: '[SYSTEM] Console reset.', type: 'info', id: 2 },
                        { text: '[AI] Click a scenario to preview simulated analysis.', type: 'info', id: 3 },
                      ]);
                    }}
                    className="p-1.5 rounded-lg btn-outline"
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.9 }}
                    title="Reset terminal"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </motion.button>
                </div>

                <div ref={terminalRef} className="terminal-dark bg-slate-950 border border-card-border/60 rounded-2xl p-4 font-mono text-[11px] h-60 overflow-y-auto shadow-inner flex flex-col gap-0.5">
                  <AnimatePresence initial={false}>
                    {logs.map(log => (
                      <motion.div
                        key={log.id}
                        className={`leading-relaxed ${
                          log.type === 'warn' ? 'text-amber-400'
                          : log.type === 'alert' ? 'text-red-400'
                          : 'text-emerald-400'
                        }`}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.2 }}
                      >
                        {log.text}
                      </motion.div>
                    ))}
                  </AnimatePresence>
                  <div ref={consoleEndRef} />
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={scenario}
                    className={`p-4 rounded-2xl border text-xs leading-relaxed ${
                      isNormal ? 'bg-emerald-500/8 border-emerald-500/20 text-emerald-400'
                      : isHeadpose ? 'bg-amber-500/8 border-amber-500/20 text-amber-400'
                      : 'bg-red-500/8 border-red-500/20 text-red-400'
                    }`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.25 }}
                  >
                    <div className="font-black text-[9px] uppercase tracking-widest mb-1 opacity-70">Integrity Status</div>
                    {isNormal && 'Status Secure. Gaze check verifies active student concentration on the exam browser.'}
                    {isHeadpose && 'Attention check flagged: Candidate head pose deviates from center bounds by >15 degrees.'}
                    {isPhone && 'Critical violation: Mobile Phone detected inside webcam bounds. Snapshot logged immediately.'}
                    {isMultiface && 'Critical violation: Multiple faces identified in current session. Administrator review queued.'}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </FadeUp>

        {/* ── HOW IT VALIDATES ── */}
        <FadeUp className="py-16 border-t border-card-border">
          <div className="text-center mb-12">
            <span className="inline-block text-xs font-bold text-indigo-400 uppercase tracking-widest mb-3 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20">
              Workflow
            </span>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight mb-4 text-foreground">
              How <span className="steps-highlight">ProctorPal Validates</span>
            </h2>
            <p className="text-muted max-w-xl mx-auto">
              Follow the unified verification workflow ensuring candidates operate under clean, secure conditions.
            </p>
          </div>

          <div className="flex justify-center flex-wrap gap-2 mb-8">
            {steps.map((step, idx) => (
              <motion.button
                key={idx}
                onClick={() => setActiveStep(idx)}
                className={`px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold border transition-all cursor-pointer ${
                  activeStep === idx
                    ? 'tab-selected'
                    : 'tab-idle'
                }`}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
              >
                <span className="opacity-60 mr-1.5">{step.badge}</span>
                {step.title}
              </motion.button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeStep}
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.98 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="rounded-3xl p-8 border border-card-border grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto items-center glow-primary card-base"
            >
              <div>
                <motion.span
                  className="px-3 py-1 text-[10px] font-black text-white rounded-full uppercase tracking-widest mb-5 inline-block" style={{ backgroundColor: 'var(--primary)', boxShadow: 'color-mix(in srgb, var(--primary) 30%, transparent) 0 4px 12px' }}
                  initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', delay: 0.1 }}
                >
                  {steps[activeStep].badge}
                </motion.span>
                <h3 className="text-2xl font-black mb-5 text-foreground">{steps[activeStep].title}</h3>
                <ul className="space-y-3">
                  {steps[activeStep].descriptions.map((desc, i) => (
                    <motion.li
                      key={i}
                      className="flex gap-3 text-sm text-muted leading-relaxed"
                      initial={{ opacity: 0, x: -12 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.1 + i * 0.08 }}
                    >
                      <CheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                      <span>{desc}</span>
                    </motion.li>
                  ))}
                </ul>
              </div>

              <motion.div
                className="rounded-2xl p-8 flex flex-col items-center justify-center text-center min-h-56 step-graphic-panel"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.15, type: 'spring' }}
              >
                <motion.div
                  className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4 step-icon-wrapper"
                  animate={{ y: [0, -6, 0] }}
                  transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
                >
                  {steps[activeStep].icon}
                </motion.div>
                <h5 className="font-black text-base text-foreground mb-2">{steps[activeStep].graphicText}</h5>
                <p className="text-xs text-muted max-w-xs leading-relaxed">{steps[activeStep].graphicDesc}</p>
              </motion.div>
            </motion.div>
          </AnimatePresence>
        </FadeUp>



        {/* ── FEATURES GRID ── */}
        <FadeUp className="py-16 border-t border-card-border">
          <div className="text-center mb-12">
            <span className="inline-block text-xs font-bold text-indigo-400 uppercase tracking-widest mb-3 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20">
              Capabilities
            </span>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight mb-4 text-foreground">
              Core <span className="text-indigo-400">Capabilities</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 max-w-5xl mx-auto">
            {features.map((item, idx) => (
              <FadeUp key={idx} delay={idx * 0.07}>
                <motion.div
                  className="card-base rounded-3xl p-6 border border-card-border relative overflow-hidden group cursor-default feature-card-hover glass-interactive"
                  whileHover={{ y: -4 }}
                >
                  <motion.div
                    className="w-11 h-11 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 mb-4"
                    whileHover={{ rotate: [0, -8, 8, 0] }}
                    transition={{ duration: 0.4 }}
                  >
                    {item.icon}
                  </motion.div>
                  <h4 className="font-black text-foreground mb-2 text-sm">{item.title}</h4>
                  <p className="text-xs text-muted leading-relaxed">{item.desc}</p>

                  {/* Hover bottom accent */}
                  <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-indigo-500 to-violet-500 scale-x-0 group-hover:scale-x-100 transition-transform duration-300 origin-left" />
                </motion.div>
              </FadeUp>
            ))}
          </div>
        </FadeUp>

        {/* ── FAQ ── */}
        <FadeUp className="py-16 border-t border-card-border max-w-3xl mx-auto w-full">
          <div className="text-center mb-12">
            <span className="inline-block text-xs font-bold text-indigo-400 uppercase tracking-widest mb-3 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20">
              FAQ
            </span>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight mb-4 text-foreground">
              Common Questions
            </h2>
            <p className="text-muted">Find answers about setup, permissions, and security.</p>
          </div>

          <div className="space-y-3">
            {faqs.map((faq, index) => (
              <motion.div
                key={index}
                className="card-base rounded-2xl border border-card-border overflow-hidden"
                initial={false}
                animate={{ borderColor: openFaq === index ? 'rgba(99,102,241,0.4)' : 'var(--card-border)' }}
                transition={{ duration: 0.2 }}
              >
                <button
                  onClick={() => setOpenFaq(openFaq === index ? null : index)}
                  className="w-full px-6 py-4 flex items-center justify-between text-left font-bold text-sm text-foreground hover:bg-indigo-500/5 transition-colors cursor-pointer"
                >
                  <span>{faq.q}</span>
                  <motion.div
                    animate={{ rotate: openFaq === index ? 180 : 0 }}
                    transition={{ duration: 0.25 }}
                    className="flex-shrink-0 ml-3"
                  >
                    <ChevronDown className="w-4 h-4 text-muted" />
                  </motion.div>
                </button>

                <AnimatePresence initial={false}>
                  {openFaq === index && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="px-6 pb-5 pt-1 text-sm text-muted leading-relaxed border-t border-card-border/40">
                        {faq.a}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            ))}
          </div>
        </FadeUp>



      </main>

      {/* ══════════ FOOTER ══════════ */}
      <footer className="w-full border-t border-card-border py-8 mt-4 z-10 nav-glass">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg flex items-center justify-center" style={{ backgroundColor: 'var(--primary)' }}>
              <Shield className="w-3 h-3 text-white" />
            </div>
            <span className="font-bold text-sm text-foreground">ProctorPal</span>
            <span className="text-muted text-xs ml-2">© {new Date().getFullYear()} All rights reserved.</span>
          </div>
          <div className="flex gap-6 text-xs text-muted">
            <span className="hover:text-foreground transition-colors cursor-pointer">Privacy Policy</span>
            <span className="hover:text-foreground transition-colors cursor-pointer">Terms of Service</span>
            <Link href="/login" className="hover:text-foreground transition-colors">Sign In</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
