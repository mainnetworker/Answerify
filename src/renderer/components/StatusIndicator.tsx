import React from 'react';
import { CaptureStatus } from '@shared/types';
import { Monitor, Pause, Play, StopCircle, AlertCircle } from 'lucide-react';

interface StatusIndicatorProps {
  status: CaptureStatus;
  sourceName?: string | null;
  frameCount?: number;
  duplicateCount?: number;
  onClick?: () => void;
  compact?: boolean;
}

export const StatusIndicator: React.FC<StatusIndicatorProps> = ({
  status,
  sourceName,
  frameCount,
  duplicateCount,
  onClick,
  compact = false,
}) => {
  const getBadgeConfig = () => {
    switch (status) {
      case 'CAPTURING':
        return {
          bg: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400',
          dot: 'bg-emerald-400 animate-pulse',
          icon: <Monitor className="w-3.5 h-3.5" />,
          label: 'Live Capture',
        };
      case 'PAUSED':
        return {
          bg: 'bg-amber-500/15 border-amber-500/30 text-amber-400',
          dot: 'bg-amber-400',
          icon: <Pause className="w-3.5 h-3.5" />,
          label: 'Capture Paused',
        };
      case 'STARTING':
        return {
          bg: 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400',
          dot: 'bg-cyan-400 animate-ping',
          icon: <Play className="w-3.5 h-3.5" />,
          label: 'Starting...',
        };
      case 'ERROR':
        return {
          bg: 'bg-rose-500/15 border-rose-500/30 text-rose-400',
          dot: 'bg-rose-400',
          icon: <AlertCircle className="w-3.5 h-3.5" />,
          label: 'Capture Error',
        };
      case 'STOPPED':
      case 'IDLE':
      default:
        return {
          bg: 'bg-slate-700/20 border-slate-600/30 text-slate-400',
          dot: 'bg-slate-500',
          icon: <StopCircle className="w-3.5 h-3.5" />,
          label: 'Capture Idle',
        };
    }
  };

  const config = getBadgeConfig();

  if (compact) {
    return (
      <button
        onClick={onClick}
        title={sourceName ? `Active Source: ${sourceName}` : 'Screen monitoring status'}
        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${config.bg} hover:brightness-110 app-no-drag`}
      >
        <span className={`w-1.5 h-1.5 rounded-full ${config.dot}`} />
        <span>{config.label}</span>
      </button>
    );
  }

  return (
    <div
      onClick={onClick}
      className={`flex items-center gap-2 px-2.5 py-1 rounded-md text-xs border ${config.bg} ${
        onClick ? 'cursor-pointer hover:brightness-110' : ''
      } transition-all`}
    >
      <span className={`w-2 h-2 rounded-full ${config.dot}`} />
      <span className="font-medium">{config.label}</span>
      {sourceName && (
        <span className="text-[11px] opacity-75 max-w-[130px] truncate">
          • {sourceName}
        </span>
      )}
      {frameCount !== undefined && (
        <span className="text-[10px] text-slate-400 ml-auto">
          #{frameCount} {duplicateCount ? `(${duplicateCount} dup)` : ''}
        </span>
      )}
    </div>
  );
};
