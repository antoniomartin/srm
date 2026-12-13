import React from 'react';

interface LogoProps {
  className?: string;
}

/**
 * manavend geometric isotipo:
 * Continuous diagonal M-nexus connecting supplier and contact nodes,
 * centered with a copper (#D97706) active hub.
 */
export function Logo({ className = "w-10 h-10" }: LogoProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="manavend"
    >
      {/* Left stem -> diagonal down-right -> right stem */}
      <path
        d="M14 49V16L49 49V30"
        stroke="currentColor"
        strokeWidth="5.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Upper-right ascending branch */}
      <path
        d="M29 30L49 13"
        stroke="currentColor"
        strokeWidth="5.2"
        strokeLinecap="round"
      />
      {/* Supplier & contact nodes */}
      <circle cx="14" cy="49" r="5.5" fill="currentColor" />
      <circle cx="49" cy="13" r="5.5" fill="currentColor" />
      {/* Copper active nexus node */}
      <circle cx="29" cy="30" r="6.2" fill="#D97706" />
    </svg>
  );
}
