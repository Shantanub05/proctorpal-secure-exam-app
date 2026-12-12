'use client';

import React, { useSyncExternalStore } from 'react';
import {
  motion,
  useReducedMotion,
  type HTMLMotionProps,
  type Variants,
} from 'framer-motion';

export const EDITORIAL_EASE: [number, number, number, number] = [
  0.22, 1, 0.36, 1,
];

export const TACTILE_TAP = { scale: 0.985 } as const;

const subscribeNoop = () => () => {};
const getHydratedClientSnapshot = () => true;
const getHydratedServerSnapshot = () => false;

/**
 * Hydration-safe reduced-motion hook.
 * Returns false during SSR and the initial client hydration pass so server and
 * client markup match identically, then reflects the user's media query.
 */
export function useSafeReducedMotion(): boolean {
  const isHydrated = useSyncExternalStore(
    subscribeNoop,
    getHydratedClientSnapshot,
    getHydratedServerSnapshot
  );
  const reduced = useReducedMotion();
  return isHydrated ? Boolean(reduced) : false;
}

export interface RevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  duration?: number;
  y?: number;
  immediate?: boolean;
}

export function Reveal({
  children,
  className = '',
  delay = 0,
  duration = 0.48,
  y = 10,
  immediate = false,
}: RevealProps) {
  const shouldReduceMotion = useSafeReducedMotion();
  const effectiveDuration = shouldReduceMotion ? 0 : duration;
  const effectiveDelay = shouldReduceMotion ? 0 : delay;
  const initialY = shouldReduceMotion ? 0 : y;

  if (immediate) {
    return (
      <motion.div
        initial={{ opacity: 0, y: initialY }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: effectiveDuration,
          delay: effectiveDelay,
          ease: EDITORIAL_EASE,
        }}
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: initialY }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some', margin: '0px 0px -24px 0px' }}
      transition={{
        duration: effectiveDuration,
        delay: effectiveDelay,
        ease: EDITORIAL_EASE,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface StaggerGroupProps {
  children: React.ReactNode;
  className?: string;
  staggerDelay?: number;
  delayChildren?: number;
  immediate?: boolean;
}

export function StaggerGroup({
  children,
  className = '',
  staggerDelay = 0.045,
  delayChildren = 0.02,
  immediate = false,
}: StaggerGroupProps) {
  const shouldReduceMotion = useSafeReducedMotion();

  const variants: Variants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: shouldReduceMotion ? 0 : staggerDelay,
        delayChildren: shouldReduceMotion ? 0 : delayChildren,
      },
    },
  };

  if (immediate) {
    return (
      <motion.div
        variants={variants}
        initial="hidden"
        animate="visible"
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      variants={variants}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 'some', margin: '0px 0px -24px 0px' }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface StaggerItemProps {
  children: React.ReactNode;
  className?: string;
  y?: number;
}

export function StaggerItem({
  children,
  className = '',
  y = 10,
}: StaggerItemProps) {
  const shouldReduceMotion = useSafeReducedMotion();

  const variants: Variants = {
    hidden: { opacity: 0, y: shouldReduceMotion ? 0 : y },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: shouldReduceMotion ? 0 : 0.45,
        ease: EDITORIAL_EASE,
      },
    },
  };

  return (
    <motion.div variants={variants} className={className}>
      {children}
    </motion.div>
  );
}

export type TactileButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'danger';
export type TactileButtonSize = 'sm' | 'md' | 'lg';

export interface TactileButtonProps
  extends Omit<HTMLMotionProps<'button'>, 'ref'> {
  variant?: TactileButtonVariant;
  size?: TactileButtonSize;
}

const BUTTON_VARIANTS: Record<TactileButtonVariant, string> = {
  primary:
    'bg-primary text-white border border-primary hover:bg-primary-hover hover:border-primary-hover',
  secondary:
    'bg-surface text-foreground border border-border hover:border-border-strong hover:bg-surface-subtle',
  ghost:
    'bg-transparent text-muted border border-transparent hover:text-foreground hover:bg-surface-subtle',
  danger:
    'bg-danger text-white border border-danger hover:opacity-95',
};

const BUTTON_SIZES: Record<TactileButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs rounded-lg',
  md: 'px-4 py-2.5 text-sm rounded-lg',
  lg: 'px-6 py-3 text-sm rounded-xl',
};

export function TactileButton({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  disabled,
  children,
  ...rest
}: TactileButtonProps) {
  const shouldReduceMotion = useSafeReducedMotion();

  return (
    <motion.button
      type={type}
      disabled={disabled}
      whileTap={disabled || shouldReduceMotion ? undefined : TACTILE_TAP}
      transition={{ duration: 0.12 }}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}
      {...rest}
    >
      {children}
    </motion.button>
  );
}

export interface SurfaceCardProps {
  children: React.ReactNode;
  className?: string;
  hoverable?: boolean;
}

export function SurfaceCard({
  children,
  className = '',
  hoverable = false,
}: SurfaceCardProps) {
  return (
    <div
      className={`bg-surface border border-border rounded-xl ${
        hoverable ? 'transition-colors hover:border-border-strong' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}

export type StatusTone = 'live' | 'ok' | 'warning' | 'danger' | 'neutral';

export interface StatusIndicatorProps {
  label: string;
  tone?: StatusTone;
  pulse?: boolean;
  className?: string;
}

const STATUS_STYLES: Record<
  StatusTone,
  { badge: string; dot: string }
> = {
  live: {
    badge: 'bg-primary-tint text-primary border-primary/25',
    dot: 'bg-primary',
  },
  ok: {
    badge: 'bg-success-tint text-success border-success-border',
    dot: 'bg-success',
  },
  warning: {
    badge: 'bg-warning-tint text-warning border-warning-border',
    dot: 'bg-warning',
  },
  danger: {
    badge: 'bg-danger-tint text-danger border-danger-border',
    dot: 'bg-danger',
  },
  neutral: {
    badge: 'bg-surface-subtle text-muted border-border',
    dot: 'bg-muted-subtle',
  },
};

export function StatusIndicator({
  label,
  tone = 'neutral',
  pulse = false,
  className = '',
}: StatusIndicatorProps) {
  const styles = STATUS_STYLES[tone];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${styles.badge} ${className}`}
    >
      <span className="relative flex h-2 w-2 items-center justify-center">
        {pulse && (
          <motion.span
            aria-hidden="true"
            animate={{ scale: [1, 1.85, 1], opacity: [0.65, 0, 0.65] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
            className={`absolute inline-flex h-full w-full rounded-full motion-reduce:hidden ${styles.dot}`}
          />
        )}
        <span
          className={`relative inline-flex rounded-full h-1.5 w-1.5 ${styles.dot}`}
        />
      </span>
      <span>{label}</span>
    </span>
  );
}

export const StatusPill = StatusIndicator;
