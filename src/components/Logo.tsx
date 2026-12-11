import React from 'react';

interface LogoProps {
  className?: string;
}

/**
 * Enibond SRM geometric isotipo:
 * Two interlocking rings (Enishi + Bond) accented with emerald connection nodes.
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
          <rect x="20" y="10" width="24" height="20" />
        </clipPath>
      </defs>
      <rect width="64" height="64" rx="14" fill="#312e81" />
      <rect
        x="12"
        y="20"
        width="28"
        height="18"
        rx="9"
        transform="rotate(-28 26 29)"
        fill="none"
        stroke="#ffffff"
        strokeWidth="5"
      />
      <rect
        x="24"
        y="26"
        width="28"
        height="18"
        rx="9"
        transform="rotate(-28 38 35)"
        fill="none"
        stroke="#312e81"
        strokeWidth="8.5"
      />
      <rect
        x="24"
        y="26"
        width="28"
        height="18"
        rx="9"
        transform="rotate(-28 38 35)"
        fill="none"
        stroke="#38bdf8"
        strokeWidth="5"
      />
      <g clipPath="url(#enibondTopWeave)">
        <rect
          x="12"
          y="20"
          width="28"
          height="18"
          rx="9"
          transform="rotate(-28 26 29)"
          fill="none"
          stroke="#312e81"
          strokeWidth="8.5"
        />
        <rect
          x="12"
          y="20"
          width="28"
          height="18"
          rx="9"
          transform="rotate(-28 26 29)"
          fill="none"
          stroke="#ffffff"
          strokeWidth="5"
        />
      </g>
      <circle cx="14" cy="35" r="4" fill="#10b981" stroke="#1e1b4b" strokeWidth="1.6" />
      <circle cx="50" cy="29" r="4" fill="#10b981" stroke="#1e1b4b" strokeWidth="1.6" />
      <circle cx="48" cy="17" r="3.5" fill="#10b981" stroke="#1e1b4b" strokeWidth="1.5" />
    </svg>
  );
}
