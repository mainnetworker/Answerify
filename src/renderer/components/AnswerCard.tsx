import React, { useState } from 'react';
import { Copy, Check, X } from 'lucide-react';

interface AnswerCardProps {
  answer: string;
  durationMs?: number;
  modelUsed?: string;
  screenshotIncluded?: boolean;
  isAuto?: boolean;
  onClear?: () => void;
}

export const AnswerCard: React.FC<AnswerCardProps> = ({
  answer,
  onClear,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(answer);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy answer:', err);
    }
  };

  return (
    <div className="relative group bg-slate-900/60 backdrop-blur-md border border-white/10 rounded-lg p-2 text-xs shadow-lg transition-all app-no-drag">
      {/* Top Action Bar (Stealth: no AI branding or timers) */}
      <div className="flex items-center justify-end text-[10px] text-slate-400 mb-1 pb-0.5 border-b border-white/[0.06]">
        <div className="flex items-center gap-1">
          <button
            onClick={handleCopy}
            title="Nusxalash"
            className="p-0.5 rounded hover:bg-white/[0.08] text-slate-400 hover:text-slate-200 transition-colors"
          >
            {copied ? (
              <Check className="w-3 h-3 text-emerald-400" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
          </button>
          {onClear && (
            <button
              onClick={onClear}
              title="Tozalash"
              className="p-0.5 rounded hover:bg-white/[0.08] text-slate-400 hover:text-rose-400 transition-colors"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Answer Text: crisp, readable, selectable */}
      <div className="text-slate-100 leading-relaxed max-h-44 overflow-y-auto pr-1 select-text whitespace-pre-wrap break-words font-normal text-[11px]">
        {answer}
      </div>
    </div>
  );
};
