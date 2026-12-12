'use client';

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight, Maximize2, X } from 'lucide-react';
import { useSafeReducedMotion } from './MotionPrimitives';
import styles from './FeatureShowcase.module.css';

const ROTATION_DELAY_MS = 5_000;
const MIN_SWIPE_DISTANCE = 48;
const SLIDE_POSITIONS = ['current', 'next', 'previous'] as const;

const FEATURES = [
  {
    title: 'Create and share exams',
    description: 'Write multiple-choice questions, mark the correct answers, and set the time limit and instructions. Share the exam ID with candidates when it’s ready.',
    image: '/media/features/exam-builder.webp',
    alt: 'ProctorPal exam builder with a time limit, candidate instructions, and a marked answer key',
    width: 1320,
    height: 1100,
    fit: 'crop',
  },
  {
    title: 'Monitor candidate sessions',
    description: 'See who’s active or has submitted, follow alerts as they arrive, and open flagged webcam frames for a closer look.',
    image: '/media/features/live-proctoring.webp',
    alt: 'Educator console showing the candidate roster and a feed with flagged webcam snapshots',
    width: 1320,
    height: 820,
    fit: 'crop',
  },
  {
    title: 'Review the session report',
    description: 'See completed scans, answered questions, and timestamped violations alongside flagged webcam frames. The live demo also lets you export its session summary as JSON.',
    image: '/media/features/session-report.webp',
    alt: 'Public demo report showing scan totals, a flagged phone snapshot, and the alerts journal',
    width: 672,
    height: 903,
    fit: 'contain',
    demo: true,
  },
] as const;

export function FeatureShowcase() {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [inView, setInView] = useState(true);
  const [touching, setTouching] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const previewDialog = useRef<HTMLDialogElement>(null);
  const swipeStart = useRef<{ x: number; y: number; id: number } | null>(null);
  const suppressPreviewClick = useRef(false);
  const prefersReducedMotion = useSafeReducedMotion();
  const feature = FEATURES[selectedIndex];
  const rotating = !prefersReducedMotion && inView && !touching && !expanded;

  const move = (direction: number) => {
    setSelectedIndex((index) => (index + direction + FEATURES.length) % FEATURES.length);
  };

  useEffect(() => {
    if (!stage.current || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.intersectionRatio >= 0.35),
      { threshold: 0.35 },
    );
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!rotating) return;

    const timer = window.setTimeout(() => {
      if (previewDialog.current?.open || swipeStart.current) return;
      setSelectedIndex((index) => (index + 1) % FEATURES.length);
    }, ROTATION_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [rotating, selectedIndex]);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    suppressPreviewClick.current = false;
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    swipeStart.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
    setTouching(true);
  };

  const handlePointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const start = swipeStart.current;
    if (!start || start.id !== event.pointerId) return;
    swipeStart.current = null;
    setTouching(false);
    if (event.type === 'pointercancel') return;

    const horizontal = event.clientX - start.x;
    const vertical = event.clientY - start.y;
    if (Math.abs(horizontal) < MIN_SWIPE_DISTANCE || Math.abs(horizontal) <= Math.abs(vertical)) return;

    suppressPreviewClick.current = true;
    move(horizontal < 0 ? 1 : -1);
  };

  const openPreview = (event: MouseEvent<HTMLButtonElement>) => {
    if (suppressPreviewClick.current && event.detail > 0) {
      suppressPreviewClick.current = false;
      return;
    }
    const dialog = previewDialog.current;
    if (!dialog) return;
    dialog.showModal();
    setExpanded(true);
  };

  return (
    <section id="features" aria-labelledby="features-heading" className="scroll-mt-16 border-b border-border py-14 sm:py-20">
      <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 sm:px-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.45fr)] lg:gap-12">
        <div className="min-w-0">
          <h2 id="features-heading" className="mb-6 max-w-lg font-display text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
            From exam creation to evidence review
          </h2>

          <ul className="space-y-2">
            {FEATURES.map((item, index) => {
              const selected = index === selectedIndex;
              return (
                <li key={item.image} className={`rounded-xl border ${selected ? 'border-blue-200 bg-surface shadow-sm' : 'border-transparent'}`}>
                  <button
                    type="button"
                    aria-expanded={selected}
                    aria-controls={`feature-details-${index}`}
                    onClick={() => setSelectedIndex(index)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-4 py-3 text-left text-sm font-semibold transition-colors sm:text-base ${selected ? 'text-blue-800' : 'text-slate-700 hover:bg-surface-subtle hover:text-slate-900'}`}
                  >
                    {item.title}
                    <ChevronRight className={`h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none ${selected ? 'rotate-90 text-primary' : 'text-muted-subtle'}`} aria-hidden="true" />
                  </button>
                  <div
                    id={`feature-details-${index}`}
                    className={styles.details}
                    data-expanded={selected}
                    inert={!selected}
                  >
                    <div className="min-h-0 overflow-hidden">
                      <div className="px-4 pb-4">
                        <p className="text-sm leading-relaxed text-slate-600">{item.description}</p>
                        {'demo' in item && (
                          <Link href="/demo" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline">
                            Try the live demo
                            <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="min-w-0">
          <div
            ref={stage}
            className={styles.stage}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
          >
            <div className={styles.laptop}>
              <div className={styles.lid}>
                <button
                  type="button"
                  aria-label={`Expand screenshot: ${feature.title}`}
                  aria-haspopup="dialog"
                  onClick={openPreview}
                  className={styles.display}
                >
                  {FEATURES.map((item, index) => (
                    <Image
                      key={item.image}
                      src={item.image}
                      alt={item.alt}
                      width={item.width}
                      height={item.height}
                      loading="eager"
                      unoptimized
                      draggable={false}
                      aria-hidden={index !== selectedIndex}
                      data-position={SLIDE_POSITIONS[(index - selectedIndex + FEATURES.length) % FEATURES.length]}
                      className={`${styles.slide} ${item.fit === 'contain' ? styles.containedImage : styles.croppedImage}`}
                    />
                  ))}
                  <span aria-hidden="true" className={styles.notch} />
                  <span aria-hidden="true" className={styles.expand}>
                    <Maximize2 className="h-4 w-4" />
                  </span>
                </button>
              </div>
              <div aria-hidden="true" className={styles.deck} />
              <div aria-hidden="true" className={styles.base} />
            </div>
          </div>

          <div className="mt-4 flex items-center justify-center gap-3" role="group" aria-label="Feature previews">
            <button type="button" className={styles.arrow} onClick={() => move(-1)} aria-label="Previous feature">
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <span aria-live={rotating ? 'off' : 'polite'} className="min-w-10 text-center text-xs tabular-nums text-muted">
              {selectedIndex + 1} / {FEATURES.length}
            </span>
            <button type="button" className={styles.arrow} onClick={() => move(1)} aria-label="Next feature">
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <dialog ref={previewDialog} aria-labelledby="feature-preview-title" className={styles.dialog} onClose={() => setExpanded(false)}>
        <div className="flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-2.5 sm:px-5">
          <h3 id="feature-preview-title" className="text-sm font-semibold text-slate-900 sm:text-base">{feature.title}</h3>
          <button
            type="button"
            aria-label="Close screenshot"
            onClick={() => previewDialog.current?.close()}
            className={styles.arrow}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="flex justify-center p-2 sm:p-4">
          <Image
            src={feature.image}
            alt={feature.alt}
            width={feature.width}
            height={feature.height}
            loading="lazy"
            unoptimized
            className={styles.expandedImage}
          />
        </div>
      </dialog>
    </section>
  );
}
