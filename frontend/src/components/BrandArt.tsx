import React from "react";

export const BrandIconSvg: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 256 256" className={className} aria-label="Icone No Embromation">
    <defs>
      <linearGradient id="neBgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#111a33" />
        <stop offset="100%" stopColor="#090f1d" />
      </linearGradient>
      <linearGradient id="neAccentGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#6366F1" />
        <stop offset="55%" stopColor="#38BDF8" />
        <stop offset="100%" stopColor="#10B981" />
      </linearGradient>
    </defs>
    <rect width="256" height="256" rx="56" fill="url(#neBgGrad)" />
    <path
      d="M74 56 L196 128 L74 200 Z"
      fill="none"
      stroke="url(#neAccentGrad)"
      strokeWidth="14"
      strokeLinejoin="round"
    />
    <rect x="64" y="106" width="12" height="44" rx="6" fill="#6366F1" />
    <rect x="86" y="88" width="12" height="80" rx="6" fill="#5282F6" />
    <rect x="108" y="72" width="12" height="112" rx="6" fill="#38BDF8" />
    <rect x="130" y="92" width="12" height="72" rx="6" fill="#22C3B5" />
    <rect x="152" y="108" width="12" height="40" rx="6" fill="#10B981" />
  </svg>
);

export const HeroStudioSvg: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 960 540" className={className} aria-label="Estudio de video No Embromation">
    <defs>
      <radialGradient id="neGlowA" cx="30%" cy="35%" r="55%">
        <stop offset="0%" stopColor="#6366F1" stopOpacity="0.32" />
        <stop offset="100%" stopColor="#0B1120" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="neGlowB" cx="72%" cy="62%" r="50%">
        <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
        <stop offset="100%" stopColor="#0B1120" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="neWave" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#6366F1" />
        <stop offset="50%" stopColor="#38BDF8" />
        <stop offset="100%" stopColor="#10B981" />
      </linearGradient>
      <linearGradient id="neGlass" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#1E293B" stopOpacity="0.88" />
        <stop offset="100%" stopColor="#0F172A" stopOpacity="0.94" />
      </linearGradient>
    </defs>
    <rect width="960" height="540" fill="#0B1120" />
    <rect width="960" height="540" fill="url(#neGlowA)" />
    <rect width="960" height="540" fill="url(#neGlowB)" />
    <path
      d="M40 300 C 160 170, 280 410, 420 260 C 560 110, 680 390, 920 230"
      fill="none"
      stroke="url(#neWave)"
      strokeWidth="5"
      strokeOpacity="0.78"
    />
    <path
      d="M40 330 C 190 420, 310 180, 470 295 C 610 390, 740 170, 920 280"
      fill="none"
      stroke="#10B981"
      strokeWidth="3"
      strokeOpacity="0.52"
    />
    <rect
      x="210"
      y="105"
      width="540"
      height="320"
      rx="24"
      fill="url(#neGlass)"
      stroke="#334155"
      strokeWidth="2.5"
    />
    <polygon
      points="452,218 452,302 526,260"
      fill="none"
      stroke="url(#neWave)"
      strokeWidth="8"
      strokeLinejoin="round"
    />
    <rect x="255" y="368" width="450" height="10" rx="5" fill="#1E293B" />
    <rect x="255" y="368" width="215" height="10" rx="5" fill="url(#neWave)" />
    <circle cx="470" cy="373" r="9" fill="#F8FAFC" />
    <rect x="148" y="162" width="160" height="28" rx="14" fill="#6366F1" fillOpacity="0.88" />
    <rect x="654" y="142" width="146" height="24" rx="12" fill="#334155" fillOpacity="0.85" />
    <rect x="642" y="318" width="168" height="30" rx="15" fill="#10B981" fillOpacity="0.85" />
    <rect x="164" y="352" width="132" height="22" rx="11" fill="#334155" fillOpacity="0.8" />
  </svg>
);
