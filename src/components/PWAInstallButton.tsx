import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIOSGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIOSGuide]);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex shrink-0 items-center gap-1 rounded border border-white/15 bg-[#181c24] font-medium text-zinc-100 whitespace-nowrap transition-colors hover:border-white/30 hover:bg-[#222834] ${
          compact ? 'min-h-[26px] px-2 py-0.5 text-[10px]' : 'min-h-[34px] px-2.5 py-1 text-xs'
        }`}
      >
        <Download className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
        Install
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex shrink-0 items-center gap-1 rounded border border-white/15 bg-[#181c24] font-medium text-zinc-100 whitespace-nowrap transition-colors hover:border-white/30 hover:bg-[#222834] ${
            compact ? 'min-h-[26px] px-2 py-0.5 text-[10px]' : 'min-h-[34px] px-2.5 py-1 text-xs'
          }`}
        >
          <Share className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
          Add App
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm space-y-4 rounded-xl border border-white/10 bg-[#12161f] p-5 text-zinc-200 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-white">
                  Add to Home Screen
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="space-y-2 text-sm leading-relaxed text-zinc-300">
                <li>
                  1. Open this app link directly in <strong className="text-white">Safari</strong> or{' '}
                  <strong className="text-white">Chrome</strong> on your iPhone.
                </li>
                <li>
                  2. Tap the <strong className="text-white">Share</strong> icon in the browser toolbar.
                </li>
                <li>
                  3. Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
                </li>
                <li>
                  4. Tap <strong className="text-white">Add</strong> to launch full-screen like an app.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-lg bg-zinc-100 py-2 text-sm font-semibold text-zinc-950 hover:bg-white transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
