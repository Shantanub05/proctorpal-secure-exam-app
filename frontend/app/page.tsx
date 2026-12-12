'use client';

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Camera,
  CheckCircle2,
  Eye,
  Lock,
  MonitorCheck,
  ScanFace,
  ShieldCheck,
  Smartphone,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { AppHeader } from './components/AppHeader';
import { BrandMark } from './components/BrandMark';
import {
  EDITORIAL_EASE,
  Reveal,
  StaggerGroup,
  StaggerItem,
  SurfaceCard,
} from './components/MotionPrimitives';

type ScenarioKey = 'normal' | 'headpose' | 'phone' | 'multiface';
type DetectionTone = 'ok' | 'warning' | 'danger';
type LabelAlign =
  | 'top-left'
  | 'top-center'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

const PREVIEW_VIDEO_SRC = '/media/v2/proctor_preview.mp4';
const PREVIEW_POSTER_SRC = '/media/v2/proctor_preview_poster.png';
const DEFAULT_VIDEO_DURATION = 20;

const FEATURE_PREVIEWS = [
  {
    title: 'Create and share exams',
    description: 'Write multiple-choice questions, mark the correct answers, and set the time limit and instructions. Share the exam ID with candidates when it’s ready.',
    image: '/media/features/exam-builder.webp',
    alt: 'ProctorPal exam builder with a time limit, candidate instructions, and a marked answer key',
    width: 1320,
    height: 1100,
  },
  {
    title: 'Monitor candidate sessions',
    description: 'See who’s active or has submitted, follow alerts as they arrive, and open flagged webcam frames for a closer look.',
    image: '/media/features/live-proctoring.webp',
    alt: 'Educator console showing the candidate roster and a feed with flagged webcam snapshots',
    width: 1320,
    height: 820,
  },
  {
    title: 'Review the session report',
    description: 'See completed scans, answered questions, and timestamped violations alongside the flagged webcam frames. In the public demo, you can also export the session summary as JSON.',
    image: '/media/features/session-report.webp',
    alt: 'Public demo report showing scan totals, a flagged phone snapshot, and an alerts journal with JSON export',
    width: 672,
    height: 903,
    report: true,
  },
];

const PHASE_NORMAL_END = 2.15;
const PHASE_HEADPOSE_END = 6.35;
const PHASE_PHONE_END = 11.45;
const PHASE_MULTIFACE_END = 17.65;

const SCENARIO_SEEK_SECONDS: Record<ScenarioKey, number> = {
  normal: 0,
  headpose: 2.5,
  phone: 7.5,
  multiface: 12.6,
};

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function getScenarioAtTime(t: number): ScenarioKey {
  if (t >= PHASE_MULTIFACE_END || t < PHASE_NORMAL_END) return 'normal';
  if (t < PHASE_HEADPOSE_END) return 'headpose';
  if (t < PHASE_PHONE_END) return 'phone';
  return 'multiface';
}

function getScenarioProgress(
  scenario: ScenarioKey,
  t: number,
  duration: number,
  wrappedNormal: boolean
): number {
  const safeDuration = Math.max(duration, 18);
  if (scenario === 'headpose') {
    return clamp01((t - PHASE_NORMAL_END) / (PHASE_HEADPOSE_END - PHASE_NORMAL_END));
  }
  if (scenario === 'phone') {
    return clamp01((t - PHASE_HEADPOSE_END) / (PHASE_PHONE_END - PHASE_HEADPOSE_END));
  }
  if (scenario === 'multiface') {
    return clamp01((t - PHASE_PHONE_END) / (PHASE_MULTIFACE_END - PHASE_PHONE_END));
  }
  if (wrappedNormal || t >= PHASE_MULTIFACE_END) {
    const tailLen = Math.max(0.5, safeDuration - PHASE_MULTIFACE_END);
    const elapsed = t >= PHASE_MULTIFACE_END ? t - PHASE_MULTIFACE_END : tailLen + t;
    return clamp01(elapsed / (tailLen + PHASE_NORMAL_END));
  }
  return clamp01(t / PHASE_NORMAL_END);
}

interface BoxDimensions {
  width: number;
  height: number;
}

interface KeyframePosition {
  t: number;
  left: number;
  top: number;
  opacity?: number;
}

function sampleKeyframeMetrics(
  keyframes: KeyframePosition[],
  t: number
): { left: number; top: number; opacity: number } {
  if (t <= keyframes[0].t) {
    return {
      left: keyframes[0].left,
      top: keyframes[0].top,
      opacity: keyframes[0].opacity ?? 1,
    };
  }
  for (let i = 1; i < keyframes.length; i += 1) {
    const prev = keyframes[i - 1];
    const next = keyframes[i];
    if (t <= next.t) {
      const span = Math.max(0.001, next.t - prev.t);
      const ratio = (t - prev.t) / span;
      const prevOp = prev.opacity ?? 1;
      const nextOp = next.opacity ?? 1;
      return {
        left: prev.left + (next.left - prev.left) * ratio,
        top: prev.top + (next.top - prev.top) * ratio,
        opacity: prevOp + (nextOp - prevOp) * ratio,
      };
    }
  }
  const last = keyframes[keyframes.length - 1];
  return {
    left: last.left,
    top: last.top,
    opacity: last.opacity ?? 1,
  };
}

function boxTranslate3d(left: number, top: number, size: BoxDimensions): string {
  const xPct = (left / size.width) * 100;
  const yPct = (top / size.height) * 100;
  return `translate3d(${xPct.toFixed(3)}%, ${yPct.toFixed(3)}%, 0)`;
}

function applyBoxTransform(
  el: HTMLDivElement | null,
  left: number,
  top: number,
  size: BoxDimensions,
  opacity: number
) {
  if (!el) return;
  el.style.transform = boxTranslate3d(left, top, size);
  el.style.opacity = opacity.toFixed(3);
}

const PRIMARY_FACE_SIZE: BoxDimensions = { width: 22, height: 47 };
const PHONE_BOX_SIZE: BoxDimensions = { width: 22, height: 33.5 };
const SECONDARY_FACE_SIZE: BoxDimensions = { width: 19, height: 36 };
const INITIAL_PRIMARY_TRANSFORM = boxTranslate3d(39.5, 3, PRIMARY_FACE_SIZE);
const INITIAL_PHONE_TRANSFORM = boxTranslate3d(15.0, 68.5, PHONE_BOX_SIZE);
const INITIAL_SECONDARY_TRANSFORM = boxTranslate3d(
  80.5,
  0.5,
  SECONDARY_FACE_SIZE
);

const HEADPOSE_FACE_KEYFRAMES: KeyframePosition[] = [
  { t: 2.15, left: 39.5, top: 3 },
  { t: 3.0, left: 41, top: 3 },
  { t: 5.5, left: 40, top: 3 },
];

const PHONE_FACE_KEYFRAMES: KeyframePosition[] = [
  { t: 6.35, left: 39.5, top: 3 },
  { t: 7.5, left: 39, top: 3.5 },
  { t: 10.5, left: 39, top: 3.5 },
  { t: 11.45, left: 39.5, top: 3 },
];

const PHONE_DEVICE_KEYFRAMES: KeyframePosition[] = [
  { t: 7.3, left: 15.0, top: 68.5, opacity: 0 },
  { t: 7.5, left: 18.5, top: 64.5, opacity: 1 },
  { t: 8.0, left: 20.5, top: 64.5, opacity: 1 },
  { t: 10.15, left: 20.5, top: 65.5, opacity: 1 },
  { t: 10.6, left: 17.5, top: 69.5, opacity: 1 },
  { t: 10.85, left: 14.5, top: 73.5, opacity: 0 },
];

const SECONDARY_FACE_KEYFRAMES: KeyframePosition[] = [
  { t: 12.35, left: 80.5, top: 0.5, opacity: 0 },
  { t: 12.55, left: 79.5, top: 0.5, opacity: 1 },
  { t: 13.0, left: 71.0, top: 0.5, opacity: 1 },
  { t: 14.0, left: 65.0, top: 1.0, opacity: 1 },
  { t: 15.5, left: 65.5, top: 1.0, opacity: 1 },
  { t: 16.5, left: 73.5, top: 0.5, opacity: 1 },
  { t: 16.95, left: 79.5, top: 0.5, opacity: 1 },
  { t: 17.2, left: 83.5, top: 0.5, opacity: 0 },
];

const PRIMARY_BOX_META: Record<
  ScenarioKey,
  { label: string; tone: DetectionTone }
> = {
  normal: { label: 'IDENTITY VERIFIED', tone: 'ok' },
  headpose: { label: 'LOOKING AWAY', tone: 'warning' },
  phone: { label: 'CANDIDATE', tone: 'ok' },
  multiface: { label: 'PRIMARY FACE', tone: 'ok' },
};

const DETECTION_BOX_STYLES: Record<
  DetectionTone,
  { border: string; badge: string; iconColor: string }
> = {
  ok: {
    border: 'border-emerald-400 bg-emerald-950/5',
    badge: 'bg-slate-950/90 text-emerald-300 border-emerald-500/40',
    iconColor: 'text-emerald-400',
  },
  warning: {
    border: 'border-amber-400 bg-amber-950/10',
    badge: 'bg-slate-950/90 text-amber-300 border-amber-400/50',
    iconColor: 'text-amber-400',
  },
  danger: {
    border: 'border-red-500 bg-red-950/10',
    badge: 'bg-slate-950/90 text-red-300 border-red-500/40',
    iconColor: 'text-red-400',
  },
};

const LABEL_ALIGN_CLASSES: Record<LabelAlign, string> = {
  'top-left': 'bottom-full left-0 mb-1.5',
  'top-center': 'bottom-full left-1/2 -translate-x-1/2 mb-1.5',
  'bottom-left': 'top-full left-0 mt-1.5',
  'bottom-center': 'top-full left-1/2 -translate-x-1/2 mt-1.5',
  'bottom-right': 'top-full right-1.5 mt-1.5',
};

const HEADER_BADGE_STYLES: Record<
  DetectionTone,
  { pill: string; dot: string }
> = {
  ok: {
    pill: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
    dot: 'bg-emerald-400',
  },
  warning: {
    pill: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
    dot: 'bg-amber-400',
  },
  danger: {
    pill: 'bg-red-500/15 text-red-300 border-red-400/30',
    dot: 'bg-red-400',
  },
};

interface ScenarioConfig {
  key: ScenarioKey;
  shortLabel: string;
  statusLabel: string;
  statusTone: DetectionTone;
  summary: string;
}

const SCENARIOS: Record<ScenarioKey, ScenarioConfig> = {
  normal: {
    key: 'normal',
    shortLabel: 'Normal',
    statusLabel: 'SECURE',
    statusTone: 'ok',
    summary: 'Single student centered in view and focused on the test.',
  },
  headpose: {
    key: 'headpose',
    shortLabel: 'Looking Away',
    statusLabel: 'LOOKING AWAY',
    statusTone: 'warning',
    summary: 'Sustained head turn past 15° triggers an attention warning.',
  },
  phone: {
    key: 'phone',
    shortLabel: 'Phone Use',
    statusLabel: 'PHONE FLAGGED',
    statusTone: 'danger',
    summary: 'Mobile phone spotted in frame and flagged with a saved snapshot.',
  },
  multiface: {
    key: 'multiface',
    shortLabel: 'Multi-Face',
    statusLabel: 'MULTIPLE FACES',
    statusTone: 'danger',
    summary: 'Extra person visible in the background alerts the educator immediately.',
  },
};

const SCENARIO_TABS: Array<{
  key: ScenarioKey;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'normal', icon: ShieldCheck },
  { key: 'headpose', icon: Eye },
  { key: 'phone', icon: Smartphone },
  { key: 'multiface', icon: Users },
];

const DETECTION_CAPABILITIES = [
  {
    icon: ScanFace,
    title: 'Stay in Frame',
    description:
      'Notices right away if a student leaves their seat or moves out of camera view.',
    accent: 'bg-sky-500/15 text-sky-300 border-sky-400/25',
  },
  {
    icon: Eye,
    title: 'Off-Screen Glances',
    description:
      'Detects sustained head turns past 15 degrees so off-screen notes don’t go unnoticed.',
    accent: 'bg-amber-500/15 text-amber-300 border-amber-400/25',
  },
  {
    icon: Smartphone,
    title: 'Phones & Extra People',
    description:
      'Flags handheld phones, headphones, or a second person stepping behind the desk.',
    accent: 'bg-rose-500/15 text-rose-300 border-rose-400/25',
  },
  {
    icon: Lock,
    title: 'Fullscreen & Focus Guard',
    description:
      'Keeps tests in fullscreen and logs tab switches or copy-paste shortcuts automatically.',
    accent: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25',
  },
] as const;

const WORKFLOW_STEPS = [
  {
    step: '01',
    icon: MonitorCheck,
    title: 'Author the exam',
    description:
      'Set up timed multiple-choice questions and publish an access code for your session.',
  },
  {
    step: '02',
    icon: Camera,
    title: 'Pre-exam setup',
    description:
      'Students verify webcam framing and enter fullscreen right before the exam timer begins.',
  },
  {
    step: '03',
    icon: ShieldCheck,
    title: 'Automated checks',
    description:
      'Periodic snapshots run quietly in the background without slowing down the browser.',
  },
  {
    step: '04',
    icon: Users,
    title: 'Saved audit trail',
    description:
      'Each submission pairs final answers with a timeline of any captured incidents.',
  },
] as const;

function WebcamPreviewShowcase() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const durationRef = useRef(DEFAULT_VIDEO_DURATION);
  const lastTimeRef = useRef(0);
  const normalFromWrapRef = useRef(false);
  const scenarioRef = useRef<ScenarioKey>('normal');

  const primaryBoxRef = useRef<HTMLDivElement | null>(null);
  const phoneBoxRef = useRef<HTMLDivElement | null>(null);
  const secondaryBoxRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLSpanElement | null>(null);

  const [scenario, setScenario] = useState<ScenarioKey>('normal');
  const [videoFailed, setVideoFailed] = useState(false);

  const applyDomForTime = useCallback((activeScenario: ScenarioKey, t: number) => {
    if (progressBarRef.current) {
      const progress = getScenarioProgress(
        activeScenario,
        t,
        durationRef.current,
        normalFromWrapRef.current
      );
      progressBarRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
    }

    if (activeScenario === 'normal') {
      applyBoxTransform(primaryBoxRef.current, 39.5, 3, PRIMARY_FACE_SIZE, 1);
      return;
    }

    if (activeScenario === 'headpose') {
      const face = sampleKeyframeMetrics(HEADPOSE_FACE_KEYFRAMES, t);
      applyBoxTransform(
        primaryBoxRef.current,
        face.left,
        face.top,
        PRIMARY_FACE_SIZE,
        face.opacity
      );
      return;
    }

    if (activeScenario === 'phone') {
      const face = sampleKeyframeMetrics(PHONE_FACE_KEYFRAMES, t);
      applyBoxTransform(
        primaryBoxRef.current,
        face.left,
        face.top,
        PRIMARY_FACE_SIZE,
        face.opacity
      );
      const phone =
        t >= 7.3 && t <= 10.85
          ? sampleKeyframeMetrics(PHONE_DEVICE_KEYFRAMES, t)
          : { left: 15.0, top: 68.5, opacity: 0 };
      applyBoxTransform(
        phoneBoxRef.current,
        phone.left,
        phone.top,
        PHONE_BOX_SIZE,
        phone.opacity
      );
      return;
    }

    applyBoxTransform(primaryBoxRef.current, 39.5, 3, PRIMARY_FACE_SIZE, 1);
    const secondary =
      t >= 12.35 && t <= 17.2
        ? sampleKeyframeMetrics(SECONDARY_FACE_KEYFRAMES, t)
        : { left: 80.5, top: 0.5, opacity: 0 };
    applyBoxTransform(
      secondaryBoxRef.current,
      secondary.left,
      secondary.top,
      SECONDARY_FACE_SIZE,
      secondary.opacity
    );
  }, []);

  const syncFromVideo = useCallback(
    (t: number) => {
      const prevT = lastTimeRef.current;
      lastTimeRef.current = t;

      if (prevT < PHASE_MULTIFACE_END && t >= PHASE_MULTIFACE_END) {
        normalFromWrapRef.current = true;
      } else if (prevT >= PHASE_NORMAL_END && t < PHASE_NORMAL_END) {
        normalFromWrapRef.current = true;
      } else if (t >= PHASE_NORMAL_END && t < PHASE_MULTIFACE_END) {
        normalFromWrapRef.current = false;
      }

      const nextScenario = getScenarioAtTime(t);
      if (nextScenario !== scenarioRef.current) {
        scenarioRef.current = nextScenario;
        setScenario(nextScenario);
      }

      applyDomForTime(nextScenario, t);
    },
    [applyDomForTime]
  );

  useLayoutEffect(() => {
    applyDomForTime(scenario, lastTimeRef.current);
  }, [scenario, applyDomForTime]);

  useEffect(() => {
    let rafId = 0;

    const tick = () => {
      const video = videoRef.current;
      if (video && !video.paused && !video.ended) {
        syncFromVideo(video.currentTime);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [syncFromVideo]);

  const handleSelectScenario = (key: ScenarioKey) => {
    const targetTime = SCENARIO_SEEK_SECONDS[key];
    lastTimeRef.current = targetTime;
    normalFromWrapRef.current = false;
    scenarioRef.current = key;
    setScenario(key);
    applyDomForTime(key, targetTime);

    const video = videoRef.current;
    if (video) {
      video.currentTime = targetTime;
      void video.play().catch(() => {});
    }
  };

  const currentScenario = SCENARIOS[scenario];
  const headerBadge = HEADER_BADGE_STYLES[currentScenario.statusTone];
  const primaryMeta = PRIMARY_BOX_META[scenario];
  const primaryPalette = DETECTION_BOX_STYLES[primaryMeta.tone];
  const PrimaryIcon =
    primaryMeta.tone === 'ok' ? ShieldCheck : AlertTriangle;

  return (
    <div className="rounded-2xl bg-[#0B1120] border border-slate-800 shadow-[0_28px_64px_-16px_rgba(15,23,42,0.34)] overflow-hidden">
      {/* Monitor Window Bar */}
      <div className="px-4 py-3 border-b border-white/10 bg-[#0F172A] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
            <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
            <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
          </div>
          <span className="text-xs font-medium text-slate-300">
            Webcam Detection Preview
          </span>
        </div>

        <div className="inline-grid justify-items-end">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={scenario}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: EDITORIAL_EASE }}
              className={`col-start-1 row-start-1 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-mono font-semibold uppercase tracking-wider ${headerBadge.pill}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${headerBadge.dot}`} />
              {currentScenario.statusLabel}
            </motion.span>
          </AnimatePresence>
        </div>
      </div>

      {/* Clean 16:9 Continuous Video Viewport with Synchronized Bounding Boxes */}
      <div className="relative w-full aspect-video bg-slate-950 overflow-hidden">
        {!videoFailed ? (
          <video
            ref={videoRef}
            src={PREVIEW_VIDEO_SRC}
            poster={PREVIEW_POSTER_SRC}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            aria-label="Continuous webcam preview showing normal exam focus, looking away, phone use, and multi-face detection"
            className="w-full h-full object-cover"
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              if (Number.isFinite(v.duration) && v.duration > 0) {
                durationRef.current = v.duration;
              }
              void v.play().catch(() => {});
            }}
            onTimeUpdate={(e) => syncFromVideo(e.currentTarget.currentTime)}
            onSeeked={(e) => syncFromVideo(e.currentTarget.currentTime)}
            onError={() => setVideoFailed(true)}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-slate-300">
            <Camera className="w-8 h-8 text-slate-400 mb-2" />
            <p className="text-xs font-semibold">Preview video unavailable</p>
          </div>
        )}

        <div className="absolute inset-0 pointer-events-none z-20">
          <div
            ref={primaryBoxRef}
            style={{
              left: 0,
              top: 0,
              width: `${PRIMARY_FACE_SIZE.width}%`,
              height: `${PRIMARY_FACE_SIZE.height}%`,
              transform: INITIAL_PRIMARY_TRANSFORM,
              opacity: 1,
            }}
            className={`absolute will-change-transform border-2 rounded-lg transition-[border-color,background-color] duration-200 ${primaryPalette.border}`}
          >
            <span
              className={`absolute ${LABEL_ALIGN_CLASSES['bottom-center']} inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-mono font-semibold px-2 py-0.5 rounded border whitespace-nowrap transition-colors duration-200 ${primaryPalette.badge}`}
            >
              <PrimaryIcon
                className={`w-3 h-3 shrink-0 ${primaryPalette.iconColor}`}
              />
              <span>{primaryMeta.label}</span>
            </span>
          </div>

          {scenario === 'phone' && (
            <div
              ref={phoneBoxRef}
              style={{
                left: 0,
                top: 0,
                width: `${PHONE_BOX_SIZE.width}%`,
                height: `${PHONE_BOX_SIZE.height}%`,
                transform: INITIAL_PHONE_TRANSFORM,
                opacity: 0,
              }}
              className={`absolute will-change-transform border-2 rounded-lg transition-[border-color,background-color] duration-200 ${DETECTION_BOX_STYLES.danger.border}`}
            >
              <span
                className={`absolute ${LABEL_ALIGN_CLASSES['top-left']} inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-mono font-semibold px-2 py-0.5 rounded border whitespace-nowrap transition-colors duration-200 ${DETECTION_BOX_STYLES.danger.badge}`}
              >
                <AlertTriangle
                  className={`w-3 h-3 shrink-0 ${DETECTION_BOX_STYLES.danger.iconColor}`}
                />
                <span>DEVICE DETECTED · CELL PHONE</span>
              </span>
            </div>
          )}

          {scenario === 'multiface' && (
            <div
              ref={secondaryBoxRef}
              style={{
                left: 0,
                top: 0,
                width: `${SECONDARY_FACE_SIZE.width}%`,
                height: `${SECONDARY_FACE_SIZE.height}%`,
                transform: INITIAL_SECONDARY_TRANSFORM,
                opacity: 0,
              }}
              className={`absolute will-change-transform border-2 rounded-lg transition-[border-color,background-color] duration-200 ${DETECTION_BOX_STYLES.danger.border}`}
            >
              <span
                className={`absolute ${LABEL_ALIGN_CLASSES['bottom-right']} inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-mono font-semibold px-2 py-0.5 rounded border whitespace-nowrap transition-colors duration-200 ${DETECTION_BOX_STYLES.danger.badge}`}
              >
                <AlertTriangle
                  className={`w-3 h-3 shrink-0 ${DETECTION_BOX_STYLES.danger.iconColor}`}
                />
                <span>SECOND FACE DETECTED</span>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Dark Slate Scenario Switcher Footer */}
      <div className="p-3.5 sm:p-4 bg-[#111827] border-t border-white/10 space-y-2.5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {SCENARIO_TABS.map(({ key, icon: Icon }) => {
            const item = SCENARIOS[key];
            const active = scenario === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleSelectScenario(key)}
                className={`relative overflow-hidden px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'border-transparent text-white'
                    : 'border-white/10 bg-white/[0.04] text-slate-300 hover:text-white hover:bg-white/[0.08]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="scenario-tab-highlight"
                    transition={{
                      type: 'spring',
                      stiffness: 420,
                      damping: 34,
                    }}
                    className="absolute inset-0 rounded-lg border border-blue-400/70 bg-blue-600/20"
                  />
                )}
                <Icon className="w-3.5 h-3.5 relative z-10 shrink-0" />
                <span className="relative z-10 truncate">{item.shortLabel}</span>
                {active && (
                  <span
                    ref={progressBarRef}
                    style={{
                      transform: 'scaleX(0)',
                      transformOrigin: 'left',
                    }}
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-400 z-10 will-change-transform"
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="inline-grid w-full">
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={scenario}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: EDITORIAL_EASE }}
              className="col-start-1 row-start-1 text-xs text-slate-300 px-0.5"
            >
              {currentScenario.summary}
            </motion.p>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <AppHeader currentPath="/" />

      <main className="flex-1">
        {/* ══════════ HERO & AUTO-CYCLING DETECTION SHOWCASE ══════════ */}
        <section className="hero-atmosphere border-b border-border py-12 sm:py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Editorial Column */}
            <div className="lg:col-span-5">
              <Reveal immediate y={8} duration={0.42}>
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-blue-600/10 border border-blue-600/20 text-xs font-semibold text-blue-800 mb-5">
                  Automated Exam Proctoring
                </span>
              </Reveal>

              <Reveal immediate y={8} duration={0.44} delay={0.03}>
                <h1 className="font-display font-semibold text-4xl sm:text-5xl lg:text-[3.35rem] tracking-[-0.025em] text-slate-900 leading-[1.05] mb-5">
                  Online exams you can{' '}
                  <span className="italic font-medium text-blue-700">
                    actually trust.
                  </span>
                </h1>
              </Reveal>

              <Reveal immediate y={8} duration={0.44} delay={0.06}>
                <p className="text-base sm:text-[17px] text-slate-600 leading-relaxed mb-7 max-w-lg">
                  Build timed exams, monitor candidate sessions, and review
                  flagged snapshots from periodic webcam checks.
                </p>
              </Reveal>

              <Reveal immediate y={8} duration={0.44} delay={0.09}>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <Link
                    href="/demo"
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold shadow-[0_10px_24px_-6px_rgba(29,78,216,0.5)] transition-[background-color,box-shadow] duration-200 ease-out"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Try Live Demo</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    href="/register"
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-[#D4D0C4] text-sm font-semibold shadow-xs transition-colors duration-200 ease-out"
                  >
                    <span>Create Account</span>
                  </Link>
                </div>
              </Reveal>
            </div>

            {/* Right Deep-Slate Showcase Frame */}
            <div className="lg:col-span-7">
              <Reveal immediate y={8} duration={0.46} delay={0.05}>
                <WebcamPreviewShowcase />
              </Reveal>
            </div>
          </div>
        </section>

        <section id="features" aria-labelledby="features-heading" className="scroll-mt-16 border-b border-border py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <Reveal>
              <div className="mb-9 max-w-3xl">
                <h2 id="features-heading" className="font-display text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
                  From exam creation to evidence review
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                  These screenshots use sample data. Select any image to view it full size.
                </p>
              </div>
            </Reveal>

            <div className="grid gap-5 lg:grid-cols-2">
              {FEATURE_PREVIEWS.map((feature) => (
                <Reveal key={feature.title} className={feature.report ? 'lg:col-span-2' : undefined}>
                  <article className={`h-full overflow-hidden rounded-2xl border border-border bg-surface shadow-sm ${feature.report ? 'grid items-center md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]' : 'flex flex-col'}`}>
                    <div className={`p-5 sm:p-7 ${feature.report ? 'md:p-9 lg:p-12' : ''}`}>
                      <h3 className="font-display text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">{feature.title}</h3>
                      <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-600">{feature.description}</p>
                      {feature.report && (
                        <Link href="/demo" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:text-blue-800 hover:underline">
                          Try the live demo
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                    <div className={feature.report ? 'flex justify-center border-t border-border bg-surface-subtle p-4 sm:p-6 md:border-t-0 md:border-l' : 'mt-auto p-3 pt-0 sm:p-5 sm:pt-0'}>
                      <a
                        href={feature.image}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Open screenshot: ${feature.title}`}
                        className={`group relative block overflow-hidden rounded-xl border border-border bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${feature.report ? 'w-full max-w-[22rem]' : 'aspect-[8/5]'}`}
                      >
                        <Image
                          src={feature.image}
                          alt={feature.alt}
                          width={feature.width}
                          height={feature.height}
                          unoptimized
                          className={`block w-full ${feature.report ? 'h-auto' : 'h-full object-cover object-[center_18%]'}`}
                        />
                        <span className="absolute right-2 top-2 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-white text-slate-700 shadow-sm group-hover:text-blue-700">
                          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                        </span>
                      </a>
                    </div>
                  </article>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ══════════ DARK CONTRAST BAND: WHAT WE DETECT ══════════ */}
        <section className="bg-[#0B1120] text-white border-b border-slate-800 py-16 sm:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <Reveal>
              <div className="max-w-2xl mb-10 sm:mb-12">
                <span className="text-xs font-mono font-semibold uppercase tracking-wider text-sky-400">
                  During Every Session
                </span>
                <h2 className="font-display font-semibold text-3xl sm:text-4xl tracking-tight text-white mt-2">
                  Built to catch what{' '}
                  <span className="italic font-medium text-sky-400">
                    actually matters.
                  </span>
                </h2>
                <p className="text-sm sm:text-base text-slate-300 mt-3 leading-relaxed">
                  Camera alerts include flagged snapshots for review. The live
                  demo also records browser events such as leaving fullscreen.
                </p>
              </div>
            </Reveal>

            <StaggerGroup className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {DETECTION_CAPABILITIES.map((cap) => {
                const Icon = cap.icon;
                return (
                  <StaggerItem key={cap.title}>
                    <div className="h-full rounded-2xl bg-white/[0.04] border border-white/10 hover:border-white/20 hover:bg-white/[0.06] p-6 transition-colors duration-200 ease-out">
                      <div
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center mb-4 ${cap.accent}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <h3 className="text-base font-bold text-white mb-2">
                        {cap.title}
                      </h3>
                      <p className="text-sm text-slate-300 leading-relaxed">
                        {cap.description}
                      </p>
                    </div>
                  </StaggerItem>
                );
              })}
            </StaggerGroup>
          </div>
        </section>

        {/* ══════════ WORKFLOW SECTION ══════════ */}
        <section
          id="how-it-works"
          className="bg-background py-16 sm:py-20 border-b border-border"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <Reveal>
              <div className="max-w-xl mb-10 sm:mb-12">
                <span className="text-xs font-mono font-semibold uppercase tracking-wider text-blue-700">
                  How It Works
                </span>
                <h2 className="font-display font-semibold text-3xl sm:text-4xl tracking-tight text-slate-900 mt-2">
                  Four steps from{' '}
                  <span className="italic font-medium text-blue-700">
                    setup to submit.
                  </span>
                </h2>
              </div>
            </Reveal>

            <StaggerGroup className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {WORKFLOW_STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <StaggerItem key={item.step}>
                    <SurfaceCard
                      hoverable
                      className="p-6 h-full shadow-[0_4px_20px_-6px_rgba(15,23,42,0.06)]"
                    >
                      <div className="flex items-center justify-between mb-5">
                        <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200/80 flex items-center justify-center text-blue-700">
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="font-display italic text-2xl font-semibold text-blue-700/80">
                          {item.step}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900 mb-2">
                        {item.title}
                      </h3>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        {item.description}
                      </p>
                    </SurfaceCard>
                  </StaggerItem>
                );
              })}
            </StaggerGroup>
          </div>
        </section>

        {/* ══════════ FOR EDUCATORS & STUDENTS ══════════ */}
        <section className="bg-[#ECE9DF]/70 py-16 sm:py-20 border-b border-border">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-2 gap-6">
            <Reveal>
              <div className="rounded-2xl bg-gradient-to-br from-[#EBF1FF] via-white to-white border border-[#C3D3FE] p-7 sm:p-8 h-full flex flex-col justify-between gap-6 shadow-[0_6px_24px_-8px_rgba(29,78,216,0.12)]">
                <div>
                  <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-blue-600/10 border border-blue-600/20 text-[11px] font-mono font-semibold uppercase tracking-wider text-blue-800">
                    For Educators
                  </span>
                  <h3 className="font-display font-semibold text-2xl sm:text-3xl tracking-tight text-slate-900 mt-3 mb-3">
                    Run exams with peace of mind
                  </h3>
                  <ul className="space-y-2.5 text-sm text-slate-600">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                      <span>Manage your assessments and copy exam IDs from the educator dashboard</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                      <span>Monitor connected candidates and incoming alerts in real time</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                      <span>Inspect flagged snapshots and end an active session if required</span>
                    </li>
                  </ul>
                </div>
                <div>
                  <Link
                    href="/register"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:text-blue-800 hover:underline"
                  >
                    <span>Set up an educator account</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </Reveal>

            <Reveal delay={0.08}>
              <div className="rounded-2xl bg-gradient-to-br from-[#FEF6E6] via-white to-white border border-[#F5D696] p-7 sm:p-8 h-full flex flex-col justify-between gap-6 shadow-[0_6px_24px_-8px_rgba(180,83,9,0.1)]">
                <div>
                  <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-amber-600/10 border border-amber-600/20 text-[11px] font-mono font-semibold uppercase tracking-wider text-amber-800">
                    For Students
                  </span>
                  <h3 className="font-display font-semibold text-2xl sm:text-3xl tracking-tight text-slate-900 mt-3 mb-3">
                    A calm, focused test room
                  </h3>
                  <ul className="space-y-2.5 text-sm text-slate-600">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>Review question count, time limit, and rules before starting</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>Move cleanly between questions inside a calm fullscreen test room</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>Receive immediate warnings so accidental focus shifts are easy to avoid</span>
                    </li>
                  </ul>
                </div>
                <div>
                  <Link
                    href="/login"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-800 hover:text-amber-900 hover:underline"
                  >
                    <span>Sign in to take an exam</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      {/* ══════════ FOOTER ══════════ */}
      <footer className="border-t border-border bg-[#EAE7DF] py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandMark href="/" size="sm" />
            <span className="text-xs text-muted">
              Remote exam proctoring
            </span>
          </div>

          <p className="text-xs text-muted">
            Browser-based proctoring for timed online assessments.
          </p>
        </div>
      </footer>
    </div>
  );
}
