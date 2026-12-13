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
  PaperPlaneRight,
  Camera,
  CameraSlash,
  GearSix,
  Pause,
  Play,
  Stop,
  Minus,
  X,
  CircleNotch,
  Warning,
  WarningCircle,
  Monitor,
  DotsSixVertical,
} from '@phosphor-icons/react';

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
  const screenOn = includeScreenshot && (captureState.hasFrame || captureState.status === 'CAPTURING');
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
    const gaps = Math.max(0, children.length - 1) * 6; // space-y-1.5
    const needed = Math.ceil(
      headerRef.current.offsetHeight +
        childrenHeight +
        gaps +
        parseFloat(style.paddingTop) +
        parseFloat(style.paddingBottom) +
        2 // root border
    );
    const width = answerResult ? 320 : 300;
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
    <div className="relative flex h-full w-full select-none flex-col overflow-hidden rounded-xl border border-line bg-overlay text-text shadow-[0_8px_28px_rgb(0_0_0/0.22)]">
      {/* Header: drag anywhere on it */}
      <div ref={headerRef} className="app-drag flex h-10 items-center gap-1.5 border-b border-line px-2">
        <DotsSixVertical size={16} weight="bold" className="flex-shrink-0 text-faint" aria-hidden="true" />

        <div className="app-no-drag flex min-w-0 flex-1 items-center">
          {!isCapturing && !isPaused ? (
            <button
              type="button"
              onClick={() => setIsSourceModalOpen(true)}
              className="flex h-7 items-center gap-1.5 rounded-md px-2 text-[12.5px] font-medium text-ink transition-colors hover:bg-ink/10"
            >
              <Monitor size={16} weight="duotone" />
              Ekranni ulash
            </button>
          ) : (
            <div className="flex h-7 min-w-0 items-center gap-0.5 rounded-md bg-sunken pl-2 pr-0.5">
              <Monitor size={14} weight="fill" className={`flex-shrink-0 ${isPaused ? 'text-warn' : 'text-ink'}`} />
              <span className="ml-1 min-w-0 truncate text-[12px] text-muted" title={captureState.selectedSourceName ?? undefined}>
                {isPaused ? 'Pauza' : captureState.selectedSourceName || 'Ekran'}
              </span>
              <IconButton onClick={handleToggleCapture} label={isPaused ? 'Davom ettirish' : 'Pauza'}>
                {isPaused ? <Play size={13} weight="fill" /> : <Pause size={13} weight="fill" />}
              </IconButton>
              <IconButton onClick={handleStopCapture} label="Ekranni uzish" danger>
                <Stop size={13} weight="fill" />
              </IconButton>
            </div>
          )}
        </div>

        <div className="app-no-drag flex flex-shrink-0 items-center">
          <IconButton onClick={() => window.electronAPI.openSettingsWindow()} label="Sozlamalar">
            <GearSix size={16} />
          </IconButton>
          <IconButton onClick={() => window.electronAPI.hideOverlay()} label="Yashirish (Ctrl+Shift+Space)">
            <Minus size={16} />
          </IconButton>
        </div>
      </div>

      {/* Content */}
      <div ref={contentRef} className="app-no-drag flex flex-1 flex-col space-y-1.5 overflow-y-auto p-2">
        {statusLine && !answerResult && !isLoading && (
          <div
            role="status"
            className={`flex items-start gap-2 rounded-md px-2.5 py-1.5 text-[12px] leading-snug ${
              statusLine.tone === 'error' ? 'bg-err/10 text-err' : statusLine.tone === 'warn' ? 'bg-warn/10 text-warn' : 'text-muted'
            }`}
          >
            {statusLine.spinning ? (
              <CircleNotch size={14} className="mt-px flex-shrink-0 animate-spin text-ink" />
            ) : statusLine.tone !== 'info' ? (
              <Warning size={14} weight="fill" className="mt-px flex-shrink-0" />
            ) : null}
            <span className="select-text break-words">{statusLine.text}</span>
          </div>
        )}

        {answerResult && !answerResult.success && answerResult.error && (
          <div role="alert" className="flex items-start gap-2 rounded-lg bg-err/10 py-2 pl-2.5 pr-1 text-err">
            <WarningCircle size={16} weight="fill" className="mt-px flex-shrink-0" />
            <div className="min-w-0 flex-1 select-text text-[12.5px] leading-snug">
              <p className="font-medium">{answerResult.error.message}</p>
              {answerResult.error.details && <p className="mt-0.5 break-words text-text/70">{answerResult.error.details}</p>}
            </div>
            <IconButton onClick={() => setAnswerResult(null)} label="Yopish">
              <X size={14} />
            </IconButton>
          </div>
        )}

        {answerResult && answerResult.success && answerResult.answer && (
          <AnswerCard answer={answerResult.answer} onClear={() => setAnswerResult(null)} />
        )}

        {isLoading && (
          <div role="status" className="flex items-center gap-2 rounded-lg bg-sunken py-1.5 pl-2.5 pr-1.5 text-[12.5px] text-muted">
            <CircleNotch size={15} className="animate-spin text-ink" />
            <span className="flex-1">Javob tayyorlanmoqda…</span>
            <button
              type="button"
              onClick={handleCancel}
              className="h-6 rounded px-2 text-[12px] font-medium text-text transition-colors hover:bg-panel"
            >
              Bekor qilish
            </button>
          </div>
        )}

        {/* Question input */}
        <div className="mt-auto">
          <div className="flex h-10 items-center gap-1 rounded-lg border border-line bg-sunken pl-3 pr-1 transition-colors focus-within:border-ink">
            <input
              ref={inputRef}
              type="text"
              aria-label="Savol"
              placeholder={screenOn ? 'Ekran haqida savol bering…' : 'Savol yozing…'}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isLoading}
              className="min-w-0 flex-1 select-text bg-transparent text-[13px] text-text placeholder:text-faint focus:outline-none"
            />
            <IconButton
              onClick={() => {
                if (!captureState.hasFrame && !isCapturing) {
                  setIsSourceModalOpen(true);
                } else {
                  setIncludeScreenshot(!includeScreenshot);
                }
              }}
              label={
                !captureState.hasFrame && !isCapturing
                  ? 'Ekranni ulash'
                  : includeScreenshot
                    ? 'Ekran savolga qo‘shiladi (o‘chirish uchun bosing)'
                    : 'Ekran savolga qo‘shilmaydi (yoqish uchun bosing)'
              }
              active={screenOn}
            >
              {screenOn ? <Camera size={16} weight="fill" /> : <CameraSlash size={16} />}
            </IconButton>
            <button
              type="button"
              onClick={handleAsk}
              disabled={!question.trim() || isLoading}
              title="Yuborish (Enter)"
              aria-label="Yuborish"
              className="flex h-8 w-8 items-center justify-center rounded-md bg-ink text-on-ink transition-colors hover:bg-ink-hover disabled:bg-transparent disabled:text-faint"
            >
              <PaperPlaneRight size={15} weight="fill" />
            </button>
          </div>
        </div>
      </div>

      <SourcePickerModal
        isOpen={isSourceModalOpen}
        onClose={() => setIsSourceModalOpen(false)}
        onSelectSource={handleSelectSource}
      />
    </div>
  );
};

const IconButton: React.FC<{
  onClick: () => void;
  label: string;
  children: React.ReactNode;
  active?: boolean;
  danger?: boolean;
}> = ({ onClick, label, children, active, danger }) => (
  <button
    type="button"
    onClick={onClick}
    title={label}
    aria-label={label}
    aria-pressed={active}
    className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md transition-colors ${
      active ? 'text-ink hover:bg-ink/10' : danger ? 'text-faint hover:bg-err/10 hover:text-err' : 'text-faint hover:bg-panel hover:text-text'
    }`}
  >
    {children}
  </button>
);
