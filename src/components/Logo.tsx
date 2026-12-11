import React from 'react';

interface LogoProps {
  className?: string;
}

/**
 * Enibond SRM geometric isotipo (transparent background):
 * Two interlocking rings in white & indigo-200 with emerald-500 connection nodes,
 * designed to sit seamlessly inside indigo-600 / dark-indigo app surfaces.
 */
export function Logo({ className = "w-10 h-10" }: LogoProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Enibond SRM"
    >
      <defs>
        <clipPath id="enibondTopWeave">
          <rect x="18" y="6" width="28" height="24" />
        </clipPath>
      </defs>

      {/* Loop A (white) */}
      <rect
        x="8"
        y="17"
        width="34"
        height="22"
        rx="11"
        transform="rotate(-28 25 28)"
        fill="none"
        stroke="#ffffff"
        strokeWidth="6"
      />

      {/* Loop B (indigo-200) passing OVER Loop A at the bottom crossing */}
      <rect
        x="22"
        y="25"
        width="34"
        height="22"
        rx="11"
        transform="rotate(-28 39 36)"
        fill="none"
        stroke="#4f46e5"
        strokeWidth="10"
      />
      <rect
        x="22"
        y="25"
        width="34"
        height="22"
        rx="11"
        transform="rotate(-28 39 36)"
        fill="none"
        stroke="#c7d2fe"
        strokeWidth="6"
      />

      {/* Re-draw top crossing of Loop A OVER Loop B */}
      <g clipPath="url(#enibondTopWeave)">
        <rect
          x="8"
          y="17"
          width="34"
          height="22"
          rx="11"
          transform="rotate(-28 25 28)"
          fill="none"
          stroke="#4f46e5"
          strokeWidth="10"
        />
        <rect
          x="8"
          y="17"
          width="34"
          height="22"
          rx="11"
          transform="rotate(-28 25 28)"
          fill="none"
          stroke="#ffffff"
          strokeWidth="6"
        />
      </g>

      {/* Emerald connection nodes on the rings */}
      <circle cx="11" cy="35.5" r="4.6" fill="#10b981" stroke="#4f46e5" strokeWidth="1.8" />
      <circle cx="53" cy="28.5" r="4.6" fill="#10b981" stroke="#4f46e5" strokeWidth="1.8" />
      <circle cx="50" cy="14" r="3.8" fill="#34d399" stroke="#4f46e5" strokeWidth="1.6" />
    </svg>
  );
}
