import React, { useCallback, useEffect, useState, useRef } from 'react';
import {
  CaptureStateInfo,
  AskQuestionResult,
  AppSettings,
  AutoScanStatus,
} from '@shared/types';
import { AnswerCard } from './AnswerCard';
import { SourcePickerModal } from './SourcePickerModal';
import {
  Send,
  Camera,
  CameraOff,
  Settings,
  Pause,
  Play,
  Square,
  Minus,
  X,
  RotateCw,
  AlertTriangle,
  Monitor,
  GripHorizontal,
} from 'lucide-react';

export const FloatingOverlay: React.FC = () => {
  const [captureState, setCaptureState] = useState<CaptureStateInfo>({
    status: 'IDLE',
    selectedSourceId: null,
    selectedSourceName: null,
    hasFrame: false,
    lastSampleTime: null,
    frameCount: 0,
    duplicateCount: 0,
    sampleIntervalSec: 3,
  });

  const [question, setQuestion] = useState('');
  const [includeScreenshot, setIncludeScreenshot] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [answerResult, setAnswerResult] = useState<AskQuestionResult | null>(null);
  const [isSourceModalOpen, setIsSourceModalOpen] = useState(false);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [recentContext, setRecentContext] = useState<string[]>([]);
  const [scanStatus, setScanStatus] = useState<AutoScanStatus | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // Load initial settings and subscribe only to essential events (no intervals)
  useEffect(() => {
    void window.electronAPI.getSettings().then((s) => setSettings(s));
    void window.electronAPI.getCaptureState().then((st) => setCaptureState(st));

    const unsubState = window.electronAPI.onCaptureStateChanged((state) => {
      setCaptureState(state);
      if (state.status === 'STOPPED' || state.status === 'IDLE') {
        setScanStatus(null);
      }
    });

    // Settings are edited in a separate window; re-read them whenever the overlay regains focus
    const refreshSettings = () => {
      void window.electronAPI.getSettings().then((s) => setSettings(s));
    };
    window.addEventListener('focus', refreshSettings);

    const unsubScanStatus = window.electronAPI.onAutoScanStatus((status) => {
      setScanStatus(status);
    });

    // Receive automatically answered questions
    const unsubAutoAnswer = window.electronAPI.onAutoAnswer((payload) => {
      setAnswerResult({
        success: true,
        answer: payload.answer,
        durationMs: payload.durationMs,
        modelUsed: payload.modelUsed,
        screenshotIncluded: true,
      });
    });

    return () => {
      unsubState();
      unsubAutoAnswer();
      unsubScanStatus();
      window.removeEventListener('focus', refreshSettings);
    };
  }, []);

  const isCapturing = captureState.status === 'CAPTURING';
  const isPaused = captureState.status === 'PAUSED';
  const isScanError = !!scanStatus?.statusText?.startsWith('Xatolik');
  const autoAnswerOff = (isCapturing || isPaused) && settings?.autoAnswerEnabled === false;
  const statusLine: { text: string; tone: 'info' | 'error' | 'warn'; spinning: boolean } | null =
    autoAnswerOff
      ? { text: "Avto-javob o'chiq — Sozlamalarda yoqing yoki savol yozing", tone: 'warn', spinning: false }
      : (isCapturing || isPaused) && scanStatus?.statusText
      ? {
          text: scanStatus.statusText,
          tone: isScanError ? 'error' : 'info',
          spinning: scanStatus.scanning,
        }
      : null;

  // Fit the window to its content: measure the header plus the natural height of the
  // content children, so a one-line answer like "Javob: B" keeps the box compact.
  const fitToContent = useCallback(() => {
    if (isSourceModalOpen || !headerRef.current || !contentRef.current) {
      return;
    }
    const content = contentRef.current;
    const style = getComputedStyle(content);
    const children = Array.from(content.children) as HTMLElement[];
    const childrenHeight = children.reduce((sum, el) => sum + el.offsetHeight, 0);
    const gaps = Math.max(0, children.length - 1) * 4; // space-y-1
    const needed = Math.ceil(
      headerRef.current.offsetHeight +
        childrenHeight +
        gaps +
        parseFloat(style.paddingTop) +
        parseFloat(style.paddingBottom) +
        2 // root border
    );
    const width = answerResult ? 300 : 280;
    if (Math.abs(needed - window.innerHeight) > 1 || width !== window.innerWidth) {
      void window.electronAPI.setOverlaySize(width, needed);
    }
  }, [answerResult, isSourceModalOpen]);

  useEffect(() => {
    const frame = requestAnimationFrame(fitToContent);
    // Text re-wraps when the width changes, so re-measure after every resize
    window.addEventListener('resize', fitToContent);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', fitToContent);
    };
  }, [fitToContent, isLoading, statusLine?.text, statusLine?.tone]);

  const handleAsk = async () => {
    const trimmed = question.trim();
    if (!trimmed || isLoading) return;

    setIsLoading(true);
    setAnswerResult(null);

    try {
      const result = await window.electronAPI.askQuestion({
        question: trimmed,
        // Main process grabs a fresh frame on demand, so an active capture is enough
        includeScreenshot: includeScreenshot && (captureState.hasFrame || isCapturing || isPaused),
        sessionContext: recentContext,
      });

      setAnswerResult(result);

      if (result.success && result.answer) {
        setRecentContext((prev) => [...prev.slice(-2), `Q: ${trimmed}\nA: ${result.answer}`]);
        setQuestion('');
      }
    } catch (err) {
      setAnswerResult({
        success: false,
        error: {
          code: 'UNKNOWN',
          message: err instanceof Error ? err.message : 'Bog‘lanishda xatolik',
          retryable: true,
        },
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleCancel = async () => {
    await window.electronAPI.cancelQuestion();
    setIsLoading(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleAsk();
    }
  };

  const handleToggleCapture = async () => {
    if (captureState.status === 'CAPTURING') {
      await window.electronAPI.pauseCapture();
    } else if (captureState.status === 'PAUSED') {
      await window.electronAPI.resumeCapture();
    } else {
      setIsSourceModalOpen(true);
    }
  };

  const handleStopCapture = async () => {
    await window.electronAPI.stopCapture();
  };

  const handleSelectSource = async (sourceId: string, delaySec = 0) => {
    if (delaySec > 0) {
      setTimeout(() => {
        void window.electronAPI.startCapture(sourceId);
      }, delaySec * 1000);
    } else {
      await window.electronAPI.startCapture(sourceId);
    }
  };

  return (
    <div className="relative w-full h-full flex flex-col bg-slate-950/60 backdrop-blur-xl border border-white/10 rounded-xl overflow-hidden shadow-2xl text-slate-100 font-sans select-none transition-all">
      {/* Discreet Minimalist Header (Draggable) */}
      <div ref={headerRef} className="flex items-center justify-between px-2 py-1 bg-slate-900/60 border-b border-white/[0.06] app-drag">
        {/* Left: Move/Grip Icon (Subtle & Stealth) */}
        <div className="flex items-center text-slate-500 hover:text-slate-300 transition-colors cursor-grab px-0.5">
          <GripHorizontal className="w-3.5 h-3.5" />
        </div>

        {/* Center: Screen Share Controls Only */}
        <div className="flex items-center gap-1 app-no-drag">
          {!isCapturing && !isPaused ? (
            <button
              type="button"
              onClick={() => setIsSourceModalOpen(true)}
              title="Ekran ulash"
              className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 hover:text-white border border-white/10 text-[10px] font-medium transition-all"
            >
              <Monitor className="w-3 h-3 text-cyan-400" />
              <span>Ekran</span>
            </button>
          ) : (
            <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/40 border border-white/10 text-[10px]">
              <span className="text-slate-300 max-w-[85px] truncate text-[10px]">
                {captureState.selectedSourceName || 'Ekran'}
              </span>

              <button
                type="button"
                onClick={handleToggleCapture}
                title={isPaused ? 'Davom ettirish' : 'Pauza'}
                className="p-0.5 hover:text-white text-slate-400 transition-colors ml-0.5"
              >
                {isPaused ? (
                  <Play className="w-2.5 h-2.5 text-amber-400" />
                ) : (
                  <Pause className="w-2.5 h-2.5" />
                )}
              </button>

              <button
                type="button"
                onClick={handleStopCapture}
                title="To‘xtatish"
                className="p-0.5 hover:text-rose-400 text-slate-400 transition-colors"
              >
                <Square className="w-2.5 h-2.5" />
              </button>
            </div>
          )}
        </div>

        {/* Right: Settings & Hide */}
        <div className="flex items-center gap-0.5 app-no-drag text-slate-400">
          <button
            type="button"
            onClick={() => window.electronAPI.openSettingsWindow()}
            title="Sozlamalar"
            className="p-1 rounded hover:bg-white/10 hover:text-slate-200 transition-colors"
          >
            <Settings className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={() => window.electronAPI.hideOverlay()}
            title="Yashirish (Ctrl+Shift+Space)"
            className="p-1 rounded hover:bg-white/10 hover:text-slate-200 transition-colors"
          >
            <Minus className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div ref={contentRef} className="flex-1 flex flex-col p-1.5 space-y-1 overflow-y-auto app-no-drag">
        {/* Auto-answer status / errors */}
        {statusLine && !answerResult && (
          <div
            className={`flex items-start gap-1.5 px-1.5 py-1 rounded-md text-[10px] leading-tight ${
              statusLine.tone === 'error'
                ? 'bg-rose-500/10 border border-rose-500/20 text-rose-300'
                : statusLine.tone === 'warn'
                ? 'bg-amber-500/10 border border-amber-500/20 text-amber-300'
                : 'text-slate-400'
            }`}
          >
            {statusLine.spinning ? (
              <RotateCw className="w-3 h-3 flex-shrink-0 animate-spin text-cyan-400" />
            ) : statusLine.tone !== 'info' ? (
              <AlertTriangle className="w-3 h-3 flex-shrink-0" />
            ) : null}
            <span className="break-words select-text">{statusLine.text}</span>
          </div>
        )}

        {/* Error Alert */}
        {answerResult && !answerResult.success && answerResult.error && (
          <div className="p-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-start gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-400 flex-shrink-0 mt-0.5" />
            <div className="flex-1 text-[11px] leading-tight select-text">
              <span>{answerResult.error.message}</span>
              {answerResult.error.details && (
                <div className="mt-0.5 text-[10px] text-rose-300/70 break-words">
                  {answerResult.error.details}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setAnswerResult(null)}
              className="p-0.5 text-rose-400 hover:text-rose-200"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Answer Display */}
        {answerResult && answerResult.success && answerResult.answer && (
          <AnswerCard
            answer={answerResult.answer}
            onClear={() => setAnswerResult(null)}
          />
        )}

        {/* Subtle Loading Indicator */}
        {isLoading && (
          <div className="p-1.5 rounded-lg bg-slate-900/60 border border-white/10 flex items-center justify-between text-xs text-slate-300">
            <div className="flex items-center gap-1.5">
              <RotateCw className="w-3 h-3 animate-spin text-cyan-400" />
              <span className="text-[10px] text-slate-400">Javob tayyorlanmoqda...</span>
            </div>
            <button
              type="button"
              onClick={handleCancel}
              className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors"
            >
              Bekor qilish
            </button>
          </div>
        )}

        {/* Minimal Transparent Input Bar */}
        <div className="mt-auto">
          <div className="flex items-center gap-1 bg-slate-900/60 border border-white/10 hover:border-white/20 focus-within:border-cyan-500/40 rounded-lg px-2 py-1 transition-all">
            <input
              ref={inputRef}
              type="text"
              placeholder={
                captureState.hasFrame && includeScreenshot
                  ? 'Savol (ekran ulangan)...'
                  : 'Savol...'
              }
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isLoading}
              className="flex-1 bg-transparent text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none select-text"
            />

            {/* Toggle Screen Context */}
            <button
              type="button"
              onClick={() => {
                if (!captureState.hasFrame && !isCapturing) {
                  setIsSourceModalOpen(true);
                } else {
                  setIncludeScreenshot(!includeScreenshot);
                }
              }}
              title={
                !captureState.hasFrame
                  ? 'Ekranni ulash'
                  : includeScreenshot
                  ? 'Ekran konteksti faol'
                  : 'Ekran konteksti o‘chiq'
              }
              className={`p-1 rounded transition-colors ${
                includeScreenshot && captureState.hasFrame
                  ? 'text-cyan-400 bg-cyan-950/40 border border-cyan-800/40'
                  : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              {includeScreenshot && captureState.hasFrame ? (
                <Camera className="w-3 h-3" />
              ) : (
                <CameraOff className="w-3 h-3" />
              )}
            </button>

            {/* Submit Button */}
            <button
              type="button"
              onClick={handleAsk}
              disabled={!question.trim() || isLoading}
              title="Yuborish (Enter)"
              className="p-1 rounded bg-cyan-500/90 hover:bg-cyan-400 text-slate-950 font-bold transition-all disabled:opacity-20 disabled:pointer-events-none"
            >
              <Send className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Screen Source Picker Modal */}
      <SourcePickerModal
        isOpen={isSourceModalOpen}
        onClose={() => setIsSourceModalOpen(false)}
        onSelectSource={handleSelectSource}
      />
    </div>
  );
};
