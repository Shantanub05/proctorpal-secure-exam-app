import React from 'react';
import Link from 'next/link';

export interface BrandMarkProps {
  href?: string | null;
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  badge?: string;
  className?: string;
}

const SIZE_CONFIG = {
  sm: {
    box: 'w-7 h-7 rounded-md',
    svg: 'w-4 h-4',
    text: 'text-base',
    gap: 'gap-2',
  },
  md: {
    box: 'w-8 h-8 rounded-lg',
    svg: 'w-4.5 h-4.5',
    text: 'text-lg',
    gap: 'gap-2.5',
  },
  lg: {
    box: 'w-10 h-10 rounded-xl',
    svg: 'w-5 h-5',
    text: 'text-xl',
    gap: 'gap-3',
  },
} as const;

export function BrandMark({
  href = '/',
  size = 'md',
  showWordmark = true,
  badge,
  className = '',
}: BrandMarkProps) {
  const cfg = SIZE_CONFIG[size];

  const content = (
    <span className={`inline-flex items-center ${cfg.gap} ${className}`}>
      <span
        className={`${cfg.box} bg-primary text-white inline-flex items-center justify-center shrink-0 border border-primary-hover`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={cfg.svg}
          aria-hidden="true"
        >
          {/* Institutional Shield Frame */}
          <path
            d="M12 3L4.5 6.2V11.8C4.5 16.55 7.7 20.45 12 21.75C16.3 20.45 19.5 16.55 19.5 11.8V6.2L12 3Z"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          {/* Optical Calibration Ring */}
          <circle
            cx="12"
            cy="11.75"
            r="3.25"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          {/* Precision Focal Point */}
          <circle cx="12" cy="11.75" r="1.1" fill="currentColor" />
        </svg>
      </span>

      {showWordmark && (
        <span
          className={`font-sans font-bold tracking-tight text-foreground ${cfg.text}`}
        >
          ProctorPal
        </span>
      )}

      {badge && (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold tracking-wide uppercase bg-primary-tint text-primary border border-primary/20">
          {badge}
        </span>
      )}
    </span>
  );

  if (!href) {
    return content;
  }

  return (
    <Link
      href={href}
      className="inline-flex items-center focus-visible:outline-2 focus-visible:outline-primary rounded-lg"
    >
      {content}
    </Link>
  );
}
