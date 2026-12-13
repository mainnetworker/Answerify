import React, { useEffect, useState } from 'react';
import { CaptureSource } from '@shared/types';
import { Monitor, RefreshCw, ShieldCheck, X, Play } from 'lucide-react';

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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 app-no-drag">
      <div className="bg-slate-900 border border-slate-700/90 rounded-2xl w-full max-w-2xl h-[470px] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-800 bg-slate-950/80">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
              <Monitor className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Ekranni yoki Ilovani Tanlang</h2>
              <p className="text-[11px] text-slate-400">Qaysi ekranni ulashni xohlaysiz?</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchSources}
              disabled={loading}
              title="Yangilash"
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={handleClose}
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center justify-between gap-2 px-5 py-2.5 border-b border-slate-800/80 bg-slate-900/60 text-xs">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setActiveTab('all')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                activeTab === 'all'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Barchasi ({sources.length})
            </button>
            <button
              onClick={() => setActiveTab('screens')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                activeTab === 'screens'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Monitorlar ({sources.filter((s) => s.isScreen).length})
            </button>
            <button
              onClick={() => setActiveTab('windows')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                activeTab === 'windows'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Oynalar ({sources.filter((s) => !s.isScreen).length})
            </button>
          </div>
        </div>

        {/* Source Grid */}
        <div className="flex-1 overflow-y-auto p-4">
          {error && (
            <div className="mb-3 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
              {error}
            </div>
          )}

          {loading && sources.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400 text-xs gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-cyan-400" />
              <span>Mavjud monitorlar va oynalar aniqlanmoqda...</span>
            </div>
          ) : filteredSources.length === 0 ? (
            <div className="py-16 text-center text-slate-400 text-xs">
              Manbalar topilmadi.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {filteredSources.map((source) => {
                const isSelected = selectedId === source.id;
                return (
                  <div
                    key={source.id}
                    onClick={() => setSelectedId(source.id)}
                    onDoubleClick={() => void handleConfirm(source.id)}
                    className={`relative flex flex-col p-2.5 rounded-xl border cursor-pointer transition-all group ${
                      isSelected
                        ? 'bg-cyan-950/40 border-cyan-500 ring-2 ring-cyan-500/30 shadow-lg'
                        : 'bg-slate-800/40 border-slate-700/60 hover:border-slate-500 hover:bg-slate-800/70'
                    }`}
                  >
                    {/* Thumbnail Preview */}
                    <div className="w-full h-24 rounded-lg bg-slate-950 overflow-hidden flex items-center justify-center mb-2 border border-slate-800 relative">
                      {source.thumbnail ? (
                        <img
                          src={source.thumbnail}
                          alt={source.name}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <Monitor className="w-8 h-8 text-slate-600" />
                      )}

                      {/* Quick Action Button overlay on hover or when selected */}
                      {isSelected && (
                        <div className="absolute inset-0 bg-cyan-950/60 backdrop-blur-[2px] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleConfirm(source.id);
                            }}
                            className="flex items-center gap-1 px-3 py-1 bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg text-xs font-bold shadow-md"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Ulash</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Source Title & Type Badge */}
                    <div className="flex items-center justify-between gap-1.5 mt-auto">
                      <span className="text-xs font-semibold text-slate-200 truncate flex-1" title={source.name}>
                        {source.name}
                      </span>
                      <span
                        className={`text-[9px] px-1.5 py-0.5 rounded font-mono uppercase ${
                          source.isScreen
                            ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                            : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                        }`}
                      >
                        {source.isScreen ? 'Ekran' : 'Oyna'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-slate-800 bg-slate-950/80">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
            <span>Kadrlar fonda mutlaqo sokin olinadi (hech qanday miltillashsiz).</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleClose}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors"
            >
              Bekor qilish
            </button>
            <button
              onClick={() => void handleConfirm()}
              disabled={!selectedId || isSubmitting}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-md shadow-cyan-500/20 transition-all disabled:opacity-40 disabled:pointer-events-none"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-3 h-3 animate-spin" />
                  <span>Ulanmoqda...</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3 fill-current" />
                  <span>Tanlangan Ekranni Ulash</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
