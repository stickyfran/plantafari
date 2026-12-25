import React from 'react';

interface PlantIconProps {
  stage: string;
  color: string;
  size?: number;
}

/**
 * Distinct botanical silhouettes per growth stage so pins read at a glance
 * without looking like identical generic circles.
 */
export function PlantIcon({ stage, color, size = 36 }: PlantIconProps) {
  if (stage === 'vegetacion' || stage === 'germinacion' || stage === 'esqueje') {
    // Broad fan-leaf canopy silhouette
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <path
          d="M20 35V22"
          stroke={color}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M20 22C13 22 8 17 7 10C13 10 18 14 20 22Z"
          fill={color}
          fillOpacity="0.28"
          stroke={color}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M20 22C27 22 32 17 33 10C27 10 22 14 20 22Z"
          fill={color}
          fillOpacity="0.28"
          stroke={color}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M20 21C16.5 14 16.5 8 20 4C23.5 8 23.5 14 20 21Z"
          fill={color}
          fillOpacity="0.42"
          stroke={color}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (stage === 'floracion' || stage === 'pre_flora' || stage === 'lavado') {
    // Dense cola / bud silhouette with crown
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <path d="M20 35V26" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
        <path
          d="M20 4C24.5 8.5 27 13.5 25.5 18.5C28.5 20.5 28.5 24.5 24.5 26.5C22.5 27.5 17.5 27.5 15.5 26.5C11.5 24.5 11.5 20.5 14.5 18.5C13 13.5 15.5 8.5 20 4Z"
          fill={color}
          fillOpacity="0.34"
          stroke={color}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M16 14L20 11L24 14" stroke={color} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M15 20L20 17L25 20" stroke={color} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (stage === 'secado') {
    // Hanging branch silhouette
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <path d="M10 8H30" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
        <path d="M20 8V15" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
        <path
          d="M20 15C24 19 25 25 20 33C15 25 16 19 20 15Z"
          fill={color}
          fillOpacity="0.28"
          stroke={color}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // Curado / Cosechada: curing jar silhouette
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect x="13" y="7" width="14" height="4" rx="1.5" fill={color} fillOpacity="0.35" stroke={color} strokeWidth="1.5" />
      <rect x="11" y="12" width="18" height="22" rx="4" fill={color} fillOpacity="0.2" stroke={color} strokeWidth="1.6" />
      <circle cx="20" cy="23" r="4" fill={color} fillOpacity="0.4" />
    </svg>
  );
}

export const STRAIN_COLORS = [
  { id: 'emerald', label: 'Verde', hex: '#34a86e' },
  { id: 'purple', label: 'Violeta', hex: '#9b87d6' },
  { id: 'amber', label: 'Ámbar', hex: '#d4a33b' },
  { id: 'sky', label: 'Celeste', hex: '#64a3c7' },
  { id: 'rose', label: 'Rosa', hex: '#d46a8c' },
  { id: 'orange', label: 'Naranja', hex: '#d97a43' },
  { id: 'teal', label: 'Turquesa', hex: '#3fa39d' },
  { id: 'slate', label: 'Gris', hex: '#8b8f99' },
];
