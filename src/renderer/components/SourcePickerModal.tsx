import React, { useEffect, useState } from 'react';
import { CaptureSource } from '@shared/types';
import { Monitor, AppWindow, ArrowClockwise, X, CircleNotch } from '@phosphor-icons/react';
import { Button } from './ui';

interface SourcePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectSource: (sourceId: string, delaySec?: number) => Promise<void>;
}

export const SourcePickerModal: React.FC<SourcePickerModalProps> = ({
  isOpen,
  onClose,
  onSelectSource,
}) => {
  const [sources, setSources] = useState<CaptureSource[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'all' | 'screens' | 'windows'>('all');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchSources = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await window.electronAPI.getCaptureSources();
      setSources(list);
      if (list.length > 0 && !selectedId) {
        setSelectedId(list[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Manbalarni yuklab bo‘lmadi');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      void window.electronAPI.expandForPicker();
      void fetchSources();
    } else {
      void window.electronAPI.restoreOverlaySize();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const filteredSources = sources.filter((s) => {
    if (activeTab === 'screens') return s.isScreen;
    if (activeTab === 'windows') return !s.isScreen;
    return true;
  });

  const handleConfirm = async (overrideId?: string) => {
    const targetId = overrideId || selectedId;
    if (!targetId || isSubmitting) return;

    setIsSubmitting(true);
    try {
      await onSelectSource(targetId, 0);
      void window.electronAPI.restoreOverlaySize();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ekranni ulashda xatolik yuz berdi');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    void window.electronAPI.restoreOverlaySize();
    onClose();
  };

  const tabs = [
    { id: 'all' as const, label: 'Hammasi', count: sources.length },
    { id: 'screens' as const, label: 'Ekranlar', count: sources.filter((x) => x.isScreen).length },
    { id: 'windows' as const, label: 'Oynalar', count: sources.filter((x) => !x.isScreen).length },
  ];

  return (
    <div className="app-no-drag fixed inset-0 z-50 flex flex-col bg-paper" role="dialog" aria-modal="true" aria-labelledby="picker-title">
      <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-4">
        <div>
          <h2 id="picker-title" className="font-display text-[18px] font-semibold">Qaysi ekranni ulaymiz?</h2>
          <p className="mt-0.5 text-[12.5px] text-muted">Savollar shu ekran yoki oynadan o'qiladi.</p>
        </div>
        <div className="flex items-center">
          <button
            type="button"
            onClick={fetchSources}
            disabled={loading}
            title="Ro'yxatni yangilash"
            aria-label="Ro'yxatni yangilash"
            className="flex h-8 w-8 items-center justify-center rounded-md text-faint transition-colors hover:bg-sunken hover:text-text disabled:opacity-50"
          >
            <ArrowClockwise size={17} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={handleClose}
            title="Yopish"
            aria-label="Yopish"
            className="flex h-8 w-8 items-center justify-center rounded-md text-faint transition-colors hover:bg-sunken hover:text-text"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      <div role="tablist" className="flex gap-1 border-b border-line px-5">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={activeTab === t.id}
            onClick={() => setActiveTab(t.id)}
            className={`-mb-px border-b-2 px-2.5 pb-2 pt-1 text-[13px] transition-colors ${
              activeTab === t.id ? 'border-ink font-medium text-text' : 'border-transparent text-muted hover:text-text'
            }`}
          >
            {t.label} <span className="tabular text-faint">{t.count}</span>
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {error && <p role="alert" className="mb-3 rounded-lg bg-err/10 px-3 py-2 text-[12.5px] text-err">{error}</p>}

        {loading && sources.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-[13px] text-muted">
            <CircleNotch size={22} className="animate-spin text-ink" />
            Ekranlar va oynalar qidirilmoqda…
          </div>
        ) : filteredSources.length === 0 ? (
          <p className="py-16 text-center text-[13px] text-muted">Bu yerda hech narsa topilmadi. Ro'yxatni yangilab ko'ring.</p>
        ) : (
          <div className="grid grid-cols-3 gap-3">
            {filteredSources.map((source) => {
              const isSelected = selectedId === source.id;
              const Icon = source.isScreen ? Monitor : AppWindow;
              return (
                <button
                  key={source.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedId(source.id)}
                  onDoubleClick={() => void handleConfirm(source.id)}
                  className={`flex flex-col rounded-lg border p-1.5 text-left transition-colors ${
                    isSelected ? 'border-ink bg-ink/[0.06] ring-1 ring-ink' : 'border-line bg-panel hover:border-faint'
                  }`}
                >
                  <div className="flex h-24 w-full items-center justify-center overflow-hidden rounded-md bg-sunken">
                    {source.thumbnail ? (
                      <img src={source.thumbnail} alt="" className="h-full w-full object-contain" draggable={false} />
                    ) : (
                      <Icon size={30} weight="duotone" className="text-faint" />
                    )}
                  </div>
                  <span className="mt-1.5 flex items-center gap-1.5 px-0.5 pb-0.5">
                    <Icon size={14} weight={isSelected ? 'fill' : 'regular'} className={`flex-shrink-0 ${isSelected ? 'text-ink' : 'text-faint'}`} />
                    <span className="truncate text-[12.5px] font-medium text-text" title={source.name}>
                      {source.name}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3">
        <p className="text-[12px] text-faint">Ikki marta bossangiz, darhol ulanadi.</p>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={handleClose}>
            Bekor qilish
          </Button>
          <Button variant="primary" onClick={() => void handleConfirm()} disabled={!selectedId} busy={isSubmitting}>
            Ulash
          </Button>
        </div>
      </div>
    </div>
  );
};
