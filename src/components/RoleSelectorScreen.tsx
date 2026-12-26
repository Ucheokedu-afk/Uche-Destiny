import React, { useEffect, useState } from 'react';
import { ArrowRight, Info, X } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface RoleSelectorScreenProps {
  roomCode: string;
  onSelectSwitcher: () => void;
  onSelectSender: () => void;
}

const MixerDeckGraphic: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 120 88"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Console outer bezel */}
    <rect
      x="8"
      y="8"
      width="104"
      height="72"
      rx="10"
      fill="#10151d"
      stroke="currentColor"
      strokeOpacity="0.28"
      strokeWidth="1.5"
    />
    {/* Preview Monitor (emerald tally) */}
    <rect
      x="17"
      y="17"
      width="40"
      height="26"
      rx="4"
      fill="#091a15"
      stroke="#10b981"
      strokeWidth="1.75"
    />
    <path
      d="M25 35L32 27L38 32L43 26L49 35"
      stroke="#10b981"
      strokeOpacity="0.7"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Program Monitor (red tally) */}
    <rect
      x="63"
      y="17"
      width="40"
      height="26"
      rx="4"
      fill="#1f0d10"
      stroke="#ef4444"
      strokeWidth="1.75"
    />
    <circle cx="95" cy="23" r="2.5" fill="#ef4444" />
    <path
      d="M71 35L79 25L86 33L95 35"
      stroke="#ef4444"
      strokeOpacity="0.7"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Divider rail */}
    <line x1="17" y1="50" x2="103" y2="50" stroke="currentColor" strokeOpacity="0.14" strokeWidth="1" />
    {/* Switcher buttons row */}
    <rect x="17" y="56" width="12" height="7" rx="2" fill="#10b981" fillOpacity="0.85" />
    <rect x="33" y="56" width="12" height="7" rx="2" fill="currentColor" fillOpacity="0.22" />
    <rect x="49" y="56" width="12" height="7" rx="2" fill="currentColor" fillOpacity="0.22" />
    <rect x="17" y="66" width="12" height="7" rx="2" fill="currentColor" fillOpacity="0.18" />
    <rect x="33" y="66" width="12" height="7" rx="2" fill="#ef4444" fillOpacity="0.9" />
    <rect x="49" y="66" width="12" height="7" rx="2" fill="currentColor" fillOpacity="0.18" />
    {/* T-Bar fader slot & handle */}
    <rect x="78" y="56" width="6" height="17" rx="3" fill="#07090d" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1" />
    <rect x="71" y="60" width="20" height="6" rx="2" fill="#f4f4f5" />
    {/* Audio VU bars */}
    <rect x="97" y="56" width="3" height="17" rx="1.5" fill="currentColor" fillOpacity="0.18" />
    <rect x="97" y="62" width="3" height="11" rx="1.5" fill="#10b981" />
    <rect x="102" y="56" width="3" height="17" rx="1.5" fill="currentColor" fillOpacity="0.18" />
    <rect x="102" y="60" width="3" height="13" rx="1.5" fill="#f59e0b" />
  </svg>
);

const LensTransmitGraphic: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 120 88"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Outer RF signal arcs left */}
    <path
      d="M27 25C17 36 17 52 27 63"
      stroke="#f59e0b"
      strokeOpacity="0.38"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path
      d="M35 32C28 39 28 49 35 56"
      stroke="#f59e0b"
      strokeOpacity="0.72"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    {/* Outer RF signal arcs right */}
    <path
      d="M93 25C103 36 103 52 93 63"
      stroke="#f59e0b"
      strokeOpacity="0.38"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path
      d="M85 32C92 39 92 49 85 56"
      stroke="#f59e0b"
      strokeOpacity="0.72"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    {/* Cinema lens ring */}
    <circle
      cx="60"
      cy="44"
      r="26"
      fill="#141112"
      stroke="currentColor"
      strokeOpacity="0.32"
      strokeWidth="1.75"
    />
    <circle
      cx="60"
      cy="44"
      r="19"
      fill="#0b090a"
      stroke="#f59e0b"
      strokeOpacity="0.85"
      strokeWidth="1.75"
    />
    {/* Aperture blades */}
    <circle
      cx="60"
      cy="44"
      r="11.5"
      fill="#1b1210"
      stroke="currentColor"
      strokeOpacity="0.45"
      strokeWidth="1.4"
      strokeDasharray="4 3"
    />
    {/* Live tally center lens */}
    <circle cx="60" cy="44" r="5" fill="#ef4444" />
    <circle cx="58.2" cy="42.2" r="1.4" fill="#fecaca" fillOpacity="0.9" />
  </svg>
);

export const RoleSelectorScreen: React.FC<RoleSelectorScreenProps> = ({
  roomCode,
  onSelectSwitcher,
  onSelectSender,
}) => {
  const [showInfo, setShowInfo] = useState(false);

  useEffect(() => {
    if (!showInfo) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowInfo(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showInfo]);

  return (
    <div
      className="flex h-dvh w-full flex-col bg-[#090b0f] text-zinc-100"
      style={{
        backgroundImage:
          'radial-gradient(rgba(255,255,255,0.045) 1px, transparent 1px)',
        backgroundSize: '22px 22px',
      }}
    >
      {/* Clean Studio Header */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#0c0f14]/95 px-4 backdrop-blur-md lg:px-6 pt-safe">
        <div className="flex items-center gap-2.5">
          <span className="h-2 w-2 rounded-full bg-red-500" aria-hidden="true" />
          <span className="font-display text-lg font-bold tracking-tight text-white">
            Dxtiny Live Studio
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden font-mono-tabular text-xs text-zinc-400 sm:inline">
            Room {roomCode}
          </span>
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={() => setShowInfo(true)}
            aria-label="How Switcher and Sender work"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/[0.08] bg-[#141821] text-zinc-300 transition-colors hover:border-white/20 hover:text-white active:scale-95"
          >
            <Info className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Two Original Hardware-Style Role Cards */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-4 p-4 pb-safe md:grid md:grid-cols-2 md:items-center md:gap-6 md:p-8 lg:p-12">
        {/* Switcher Card */}
        <button
          type="button"
          onClick={onSelectSwitcher}
          className="group relative flex flex-1 flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/[0.1] bg-gradient-to-b from-[#151b24] via-[#10141c] to-[#0c0f15] px-6 py-7 text-center text-white transition-all duration-150 hover:border-emerald-400/50 hover:from-[#19222d] active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 md:h-[420px] md:flex-none md:py-10"
        >
          {/* Top tally accent stripe */}
          <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-emerald-500 via-emerald-400/60 to-red-500" />
          {/* Ambient radial glow */}
          <div className="pointer-events-none absolute -top-12 left-1/2 h-40 w-64 -translate-x-1/2 rounded-full bg-emerald-500/[0.09] blur-3xl transition-opacity duration-200 group-hover:bg-emerald-500/[0.16]" />

          <MixerDeckGraphic className="relative mb-4 h-20 w-28 text-zinc-100 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-105 md:mb-6 md:h-24 md:w-36" />

          <span className="font-mono-tabular text-[11px] font-medium tracking-[0.16em] text-emerald-400 uppercase">
            Receive · Mix · Stream
          </span>
          <h2 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-white md:text-4xl">
            Switcher
          </h2>
          <p className="mt-1.5 max-w-[260px] text-sm text-zinc-400">
            Control cameras, add overlays, and broadcast live
          </p>

          <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-200 transition-colors group-hover:text-emerald-300 md:mt-7">
            Open Control Room
            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-1" />
          </span>
        </button>

        {/* Sender Card */}
        <button
          type="button"
          onClick={onSelectSender}
          className="group relative flex flex-1 flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/[0.1] bg-gradient-to-b from-[#1a1514] via-[#131011] to-[#0d0c0d] px-6 py-7 text-center text-white transition-all duration-150 hover:border-amber-400/50 hover:from-[#221a18] active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 md:h-[420px] md:flex-none md:py-10"
        >
          {/* Top tally accent stripe */}
          <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-amber-500 via-red-500 to-amber-500" />
          {/* Ambient radial glow */}
          <div className="pointer-events-none absolute -top-12 left-1/2 h-40 w-64 -translate-x-1/2 rounded-full bg-amber-500/[0.09] blur-3xl transition-opacity duration-200 group-hover:bg-amber-500/[0.16]" />

          <LensTransmitGraphic className="relative mb-4 h-20 w-28 text-zinc-100 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-105 md:mb-6 md:h-24 md:w-36" />

          <span className="font-mono-tabular text-[11px] font-medium tracking-[0.16em] text-amber-400 uppercase">
            Transmit · Wireless Feed
          </span>
          <h2 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-white md:text-4xl">
            Sender
          </h2>
          <p className="mt-1.5 max-w-[260px] text-sm text-zinc-400">
            Use this phone as a wireless camera &amp; mic feed
          </p>

          <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-200 transition-colors group-hover:text-amber-300 md:mt-7">
            Start Camera Sender
            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-1" />
          </span>
        </button>
      </main>

      {/* Info Modal */}
      {showInfo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="role-info-title"
          onClick={() => setShowInfo(false)}
        >
          <div
            className="w-full max-w-md space-y-4 rounded-xl border border-white/10 bg-[#12161f] p-5 text-zinc-200 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 id="role-info-title" className="font-display text-lg font-bold text-white">
                How It Works
              </h2>
              <button
                type="button"
                onClick={() => setShowInfo(false)}
                aria-label="Close"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm leading-relaxed text-zinc-300">
              <p>
                <span className="font-semibold text-emerald-400">Switcher:</span>{' '}
                Run on your main phone, tablet, or computer to receive cameras, layer graphics, and stream live.
              </p>
              <p>
                <span className="font-semibold text-amber-400">Sender:</span>{' '}
                Run on any extra phone to transmit its camera and microphone wirelessly into CAM 1–4.
              </p>
              <p>
                <span className="font-semibold text-white">Pair devices:</span>{' '}
                Enter the exact same Room Code on the Switcher and every Sender (currently{' '}
                <span className="font-mono-tabular font-semibold text-zinc-100">{roomCode}</span>
                ).
              </p>
              <p className="text-xs text-zinc-400">
                Both devices must open the same published/shared app link so they connect to the same room.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowInfo(false)}
              className="w-full rounded-lg bg-zinc-100 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-white"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
