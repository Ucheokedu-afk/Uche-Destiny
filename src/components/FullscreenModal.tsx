import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface FullscreenModalProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

export const FullscreenModal: React.FC<FullscreenModalProps> = ({
  title,
  onClose,
  children,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/95 backdrop-blur-sm">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <span className="font-display text-sm font-semibold text-zinc-100">{title}</span>
        <button
          type="button"
          onClick={onClose}
          className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-white/15 bg-white/5 text-zinc-200 hover:bg-white/15 transition-colors"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="flex flex-1 items-center justify-center p-4">{children}</div>
    </div>
  );
};
