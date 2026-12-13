import React, { useEffect, useState } from 'react';
import { AppSettings, TestApiKeyResult, UpdateInfo } from '@shared/types';
import { SUPPORTED_MODELS, PREPARATION_DELAY_PRESETS, DEFAULT_GEMINI_MODEL } from '@shared/constants';
import {
  Key,
  Shield,
  CheckCircle,
  AlertTriangle,
  RotateCw,
  Eye,
  EyeOff,
  Cpu,
  Sliders,
  ExternalLink,
  Sparkles,
  Download,
  Clock,
  ArrowDownCircle,
  CheckCircle2,
  Zap,
  Bot,
  Layers,
  ChevronRight,
  X,
  MousePointer2,
  Play,
} from 'lucide-react';

interface SettingsViewProps {
  onClose?: () => void;
}

// Section wrapper component
const Section: React.FC<{
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
}> = ({ icon, title, subtitle, badge, children }) => (
  <div className="rounded-2xl overflow-hidden border border-white/[0.06] bg-gradient-to-b from-slate-900/90 to-slate-900/50 shadow-xl shadow-black/20 backdrop-blur-sm">
    <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between bg-white/[0.02]">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-gradient-to-br from-cyan-500/20 to-indigo-500/20 border border-white/10 text-cyan-400">
          {icon}
        </div>
        <div>
          <h2 className="text-[13px] font-semibold text-white">{title}</h2>
          {subtitle && <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {badge}
    </div>
    <div className="p-5 space-y-4">{children}</div>
  </div>
);

// Toggle Switch component
const Toggle: React.FC<{
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
  color?: 'cyan' | 'amber' | 'violet';
}> = ({ checked, onChange, label, description, color = 'cyan' }) => {
  const colorMap = {
    cyan: 'bg-cyan-500',
    amber: 'bg-amber-500',
    violet: 'bg-violet-500',
  };
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex-1">
        <p className="text-[13px] font-medium text-slate-200">{label}</p>
        {description && <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{description}</p>}
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`relative w-9 h-5 rounded-full transition-all duration-200 flex-shrink-0 ${checked ? colorMap[color] : 'bg-slate-700'}`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-md transition-transform duration-200 ${checked ? 'translate-x-4' : 'translate-x-0'}`}
        />
      </button>
    </div>
  );
};

// Badge map for model cards
const badgeStyles: Record<string, string> = {
  emerald: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  violet: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
  cyan: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
  sky: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
  amber: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  indigo: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
  slate: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
};

const capabilityColors: Record<string, string> = {
  Vision: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  Fast: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  'Super Fast': 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
  'Ultra Fast': 'bg-sky-500/10 text-sky-400 border-sky-500/20',
  Multimodal: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  Reasoning: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
  Thinking: 'bg-teal-500/10 text-teal-400 border-teal-500/20',
  'Deep Thinking': 'bg-violet-500/10 text-violet-400 border-violet-500/20',
  Code: 'bg-pink-500/10 text-pink-400 border-pink-500/20',
  'Complex Code': 'bg-rose-500/10 text-rose-400 border-rose-500/20',
  Lightweight: 'bg-slate-500/10 text-slate-400 border-slate-500/20',
  'Low Latency': 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
  'Next-Gen': 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  Agentic: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20',
  'Cost-Efficient': 'bg-green-500/10 text-green-400 border-green-500/20',
};

export const SettingsView: React.FC<SettingsViewProps> = ({ onClose }) => {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestApiKeyResult | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState<string>(DEFAULT_GEMINI_MODEL);
  const [customModel, setCustomModel] = useState('');
  const [intervalSec, setIntervalSec] = useState<number>(3);
  const [startDelaySec, setStartDelaySec] = useState<number>(3);
  const [opacity, setOpacity] = useState<number>(0.95);
  const [alwaysOnTop, setAlwaysOnTop] = useState<boolean>(true);
  const [autoAnswerEnabled, setAutoAnswerEnabled] = useState<boolean>(true);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [activeSection, setActiveSection] = useState<'api' | 'capture' | 'updates' | 'mouse'>('api');

  useEffect(() => {
    void loadSettings();
    void loadUpdateStatus();
    const unsub = window.electronAPI.onUpdateStatusChanged((info) => {
      setUpdateInfo(info);
      if (info.status !== 'CHECKING') setIsCheckingUpdate(false);
    });
    return () => unsub();
  }, []);

  const loadUpdateStatus = async () => {
    try {
      const info = await window.electronAPI.getUpdateStatus();
      setUpdateInfo(info);
    } catch (err) {
      console.error('Failed to load updater status:', err);
    }
  };

  const loadSettings = async () => {
    try {
      const s = await window.electronAPI.getSettings();
      setSettings(s);
      setSelectedModel(s.geminiModel);
      setIntervalSec(s.captureIntervalSec);
      setStartDelaySec(s.captureStartDelaySec ?? 3);
      setOpacity(s.overlayOpacity);
      setAlwaysOnTop(s.alwaysOnTop);
      setAutoAnswerEnabled(s.autoAnswerEnabled ?? true);
    } catch (err) {
      console.error('Failed to load settings:', err);
    }
  };

  const handleTestKey = async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      const modelToTest = selectedModel === 'custom' ? customModel : selectedModel;
      const keyToTest = apiKeyInput.trim() || undefined;
      const result = await window.electronAPI.testApiKey(keyToTest, modelToTest);
      setTestResult(result);
    } catch (err) {
      setTestResult({ valid: false, error: err instanceof Error ? err.message : 'Failed to test connection' });
    } finally {
      setIsTesting(false);
    }
  };

  const handleCheckUpdate = async () => {
    setIsCheckingUpdate(true);
    try {
      const res = await window.electronAPI.checkForUpdates();
      setUpdateInfo(res);
    } catch (err) {
      console.error('Update check failed:', err);
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  const handleDownloadUpdate = async () => {
    try { await window.electronAPI.downloadUpdate(); } catch (err) { console.error(err); }
  };

  const handleInstallUpdate = async () => {
    try { await window.electronAPI.installUpdate(); } catch (err) { console.error(err); }
  };

  const handleSaveAll = async (): Promise<boolean> => {
    setIsSaving(true);
    setSaveMessage(null);
    try {
      if (apiKeyInput.trim()) {
        await window.electronAPI.saveApiKey(apiKeyInput.trim());
        setApiKeyInput('');
      }
      const activeModel = selectedModel === 'custom' ? customModel.trim() : selectedModel;
      await window.electronAPI.updateSettings({
        geminiModel: activeModel || DEFAULT_GEMINI_MODEL,
        captureIntervalSec: intervalSec,
        captureStartDelaySec: startDelaySec,
        overlayOpacity: opacity,
        alwaysOnTop,
        autoAnswerEnabled,
      });
      await window.electronAPI.setOverlayOpacity(opacity);
      await window.electronAPI.setAlwaysOnTop(alwaysOnTop);
      await loadSettings();
      setSaveMessage('Sozlamalar muvaffaqiyatli saqlandi!');
      setTimeout(() => setSaveMessage(null), 3000);
      return true;
    } catch (err) {
      console.error('Failed to save settings:', err);
      setSaveMessage(err instanceof Error ? err.message : 'Saqlashda xatolik');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const [isStarting, setIsStarting] = useState(false);
  const canStart = Boolean(apiKeyInput.trim() || settings?.hasStoredApiKey);

  const handleStart = async () => {
    if (!canStart) {
      setActiveSection('api');
      setSaveMessage("Avval API kalitni kiriting");
      return;
    }
    setIsStarting(true);
    try {
      if (await handleSaveAll()) await window.electronAPI.startAssistant();
    } finally {
      setIsStarting(false);
    }
  };

  const handleClearKey = async () => {
    if (window.confirm("API kalitni Windows Credential Storage'dan o'chirmoqchimisiz?")) {
      await window.electronAPI.clearApiKey();
      setApiKeyInput('');
      setTestResult(null);
      await loadSettings();
    }
  };

  const navItems = [
    { id: 'api', label: 'API & Model', icon: <Bot className="w-3.5 h-3.5" /> },
    { id: 'capture', label: 'Ekran', icon: <Sliders className="w-3.5 h-3.5" /> },
    { id: 'mouse', label: 'AI Mouse', icon: <MousePointer2 className="w-3.5 h-3.5" /> },
    { id: 'updates', label: 'Yangilanish', icon: <Download className="w-3.5 h-3.5" /> },
  ] as const;

  return (
    <div className="flex h-screen max-h-screen w-full bg-slate-950 text-slate-100 select-none font-sans overflow-hidden">
      {/* Sidebar Navigation */}
      <nav className="w-44 flex-shrink-0 flex flex-col border-r border-white/[0.06] bg-slate-900/60 backdrop-blur pt-4 pb-3">
        {/* Logo */}
        <div className="px-4 mb-5 flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-cyan-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-cyan-500/30">
            <Sparkles className="w-3.5 h-3.5 text-white" />
          </div>
          <span className="text-[13px] font-bold text-white tracking-tight">Answerify</span>
        </div>

        {/* Nav items */}
        <div className="flex-1 px-2 space-y-0.5">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveSection(item.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[12px] font-medium transition-all ${activeSection === item.id
                  ? 'bg-gradient-to-r from-cyan-500/20 to-indigo-500/10 text-cyan-300 border border-cyan-500/25 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
                }`}
            >
              <span className={activeSection === item.id ? 'text-cyan-400' : ''}>{item.icon}</span>
              {item.label}
              {activeSection === item.id && <ChevronRight className="w-3 h-3 ml-auto opacity-50" />}
            </button>
          ))}
        </div>

        {/* Version badge */}
        <div className="px-4 mt-3">
          <div className="px-2.5 py-1.5 rounded-lg bg-slate-800/60 border border-white/[0.05] text-center">
            <p className="text-[10px] text-slate-500 font-mono">
              {updateInfo?.currentVersion ? `v${updateInfo.currentVersion}` : 'v1.0.0'}
            </p>
            {updateInfo?.status === 'AVAILABLE' && (
              <p className="text-[9px] text-emerald-400 mt-0.5 font-semibold">● Yangi versiya</p>
            )}
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Header */}
        <header className="flex-shrink-0 h-12 flex items-center justify-between px-5 border-b border-white/[0.06] bg-slate-950/80 backdrop-blur">
          <h1 className="text-[13px] font-semibold text-white">
            {activeSection === 'api' && 'API & Model Sozlamalari'}
            {activeSection === 'capture' && 'Ekran Monitoringi'}
            {activeSection === 'mouse' && 'AI Mouse Boshqaruvi'}
            {activeSection === 'updates' && 'Dastur Yangilanishlari'}
          </h1>
          <div className="flex items-center gap-2">
            {saveMessage && (
              <span className="text-[11px] text-emerald-400 flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {saveMessage}
              </span>
            )}
            {onClose && (
              <button
                onClick={onClose}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Body */}
        <main className="flex-1 overflow-y-auto p-5 space-y-4 overscroll-contain">

          {/* ── API & Model Section ── */}
          {activeSection === 'api' && (
            <>
              {/* API Key Card */}
              <Section
                icon={<Key className="w-4 h-4" />}
                title="Google Gemini API Key"
                subtitle="Windows DPAPI orqali xavfsiz shifrlangan"
                badge={
                  <div className="flex items-center gap-1 text-[10px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 rounded-full">
                    <Shield className="w-3 h-3" />
                    Encrypted
                  </div>
                }
              >
                {/* Key Status */}
                <div className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-950/60 border border-white/[0.06]">
                  <div className={`w-2 h-2 rounded-full flex-shrink-0 ${settings?.hasStoredApiKey ? 'bg-emerald-400 shadow-sm shadow-emerald-400/50' : 'bg-amber-400'}`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] text-slate-400">Saqlangan kalit</p>
                    {settings?.hasStoredApiKey ? (
                      <p className="text-[12px] font-mono text-cyan-300 truncate">
                        {settings.maskedApiKey || '••••••••••••••••'} <span className="text-slate-500 text-[10px]">(Himoyalangan)</span>
                      </p>
                    ) : (
                      <p className="text-[12px] text-amber-400 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> Kiritilmagan
                      </p>
                    )}
                  </div>
                  {settings?.hasStoredApiKey && (
                    <button onClick={handleClearKey} className="text-[11px] text-rose-400 hover:text-rose-300 px-2 py-1 rounded-lg hover:bg-rose-500/10 transition-colors flex-shrink-0">
                      O'chirish
                    </button>
                  )}
                </div>

                {/* Key Input */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                    {settings?.hasStoredApiKey ? 'Kalitni yangilash (ixtiyoriy)' : 'API Kalitni kiriting'}
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showApiKey ? 'text' : 'password'}
                      placeholder={settings?.hasStoredApiKey ? "Mavjud kalitni saqlash uchun bo'sh qoldiring" : 'AI Studio yoki Vertex AI kaliti (AIzaSy... / AQ....)'}
                      value={apiKeyInput}
                      onChange={(e) => setApiKeyInput(e.target.value)}
                      className="w-full bg-slate-950/80 border border-white/[0.08] rounded-xl px-4 py-2.5 text-[12px] text-slate-200 placeholder-slate-600 focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/20 font-mono pr-10 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiKey(!showApiKey)}
                      className="absolute right-3 text-slate-500 hover:text-slate-300 transition-colors"
                    >
                      {showApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <div className="flex items-center justify-between pt-0.5">
                    <p className="text-[11px] text-slate-500">Bepul API key olish:</p>
                    <button
                      onClick={() => window.electronAPI.openExternal('https://aistudio.google.com/apikey')}
                      className="text-[11px] text-cyan-400 hover:text-cyan-300 flex items-center gap-1 transition-colors"
                    >
                      Google AI Studio <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] text-slate-500">Vertex AI kaliti (Google Cloud):</p>
                    <button
                      onClick={() => window.electronAPI.openExternal('https://console.cloud.google.com/vertex-ai/studio/settings/api-keys')}
                      className="text-[11px] text-cyan-400 hover:text-cyan-300 flex items-center gap-1 transition-colors"
                    >
                      Google Cloud Console <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Test Button */}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleTestKey}
                    disabled={isTesting || (!apiKeyInput.trim() && !settings?.hasStoredApiKey)}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-[12px] font-medium bg-slate-800 hover:bg-slate-700 text-cyan-400 border border-cyan-500/20 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <RotateCw className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
                    {isTesting ? 'Tekshirilmoqda...' : 'Ulanishni sinash'}
                  </button>
                </div>

                {testResult && (
                  <div className={`p-3.5 rounded-xl text-[12px] border flex items-start gap-3 ${testResult.valid ? 'bg-emerald-500/8 border-emerald-500/25 text-emerald-300' : 'bg-rose-500/8 border-rose-500/25 text-rose-300'}`}>
                    {testResult.valid
                      ? <CheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                      : <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
                    }
                    <div>
                      <p className="font-semibold">{testResult.valid ? 'Ulanish tasdiqlandi!' : 'Ulanish muvaffaqiyatsiz'}</p>
                      <p className="text-[11px] opacity-80 mt-0.5">
                        {testResult.valid
                          ? `${testResult.model} modeli ${testResult.latencyMs}ms da javob berdi.`
                          : testResult.error}
                      </p>
                    </div>
                  </div>
                )}
              </Section>

              {/* Model Selection Card */}
              <Section
                icon={<Cpu className="w-4 h-4" />}
                title="AI Model Tanlash"
                subtitle="Google AI Studio faol modellari"
              >
                <div className="grid gap-2.5">
                  {SUPPORTED_MODELS.map((model) => (
                    <button
                      key={model.id}
                      type="button"
                      onClick={() => setSelectedModel(model.id)}
                      className={`w-full text-left p-3.5 rounded-xl border transition-all ${selectedModel === model.id
                          ? 'border-cyan-500/40 bg-gradient-to-r from-cyan-500/10 to-indigo-500/5 shadow-sm shadow-cyan-500/10'
                          : 'border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.04] hover:border-white/[0.10]'
                        }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`text-[13px] font-semibold ${selectedModel === model.id ? 'text-white' : 'text-slate-300'}`}>
                              {model.name}
                            </span>
                            {model.badge && (
                              <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md border uppercase tracking-wide ${badgeStyles[model.badgeColor as string] || ''}`}>
                                {model.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">{model.description}</p>
                          <div className="flex items-center gap-1.5 flex-wrap mt-2">
                            {model.capabilities.map((cap) => (
                              <span key={cap} className={`text-[10px] px-1.5 py-0.5 rounded-md border ${capabilityColors[cap] || 'bg-slate-700 text-slate-400'}`}>
                                {cap}
                              </span>
                            ))}
                            <span className="text-[10px] px-1.5 py-0.5 rounded-md border bg-slate-700/30 text-slate-500 border-slate-700/50 font-mono">
                              {model.contextWindow}
                            </span>
                          </div>
                        </div>
                        <div className={`w-4 h-4 rounded-full border-2 flex-shrink-0 mt-0.5 flex items-center justify-center transition-all ${selectedModel === model.id ? 'border-cyan-400 bg-cyan-400' : 'border-slate-600 bg-transparent'
                          }`}>
                          {selectedModel === model.id && <span className="w-1.5 h-1.5 rounded-full bg-slate-950" />}
                        </div>
                      </div>
                    </button>
                  ))}

                  {/* Custom model option */}
                  <button
                    type="button"
                    onClick={() => setSelectedModel('custom')}
                    className={`w-full text-left p-3.5 rounded-xl border transition-all ${selectedModel === 'custom'
                        ? 'border-cyan-500/40 bg-cyan-500/8'
                        : 'border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.04] hover:border-white/[0.10]'
                      }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[13px] font-medium text-slate-300">Boshqa model...</p>
                        <p className="text-[11px] text-slate-500">Model ID'sini o'zingiz kiriting</p>
                      </div>
                      <div className={`w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center ${selectedModel === 'custom' ? 'border-cyan-400 bg-cyan-400' : 'border-slate-600'
                        }`}>
                        {selectedModel === 'custom' && <span className="w-1.5 h-1.5 rounded-full bg-slate-950" />}
                      </div>
                    </div>
                  </button>

                  {selectedModel === 'custom' && (
                    <input
                      type="text"
                      placeholder="masalan: gemini-3.8-flash"
                      value={customModel}
                      onChange={(e) => setCustomModel(e.target.value)}
                      className="w-full bg-slate-950/80 border border-white/[0.08] rounded-xl px-4 py-2.5 text-[12px] text-slate-200 font-mono focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/20 transition-all"
                    />
                  )}
                </div>

                <button
                  onClick={() => window.electronAPI.openExternal('https://aistudio.google.com/models')}
                  className="flex items-center gap-1.5 text-[11px] text-slate-500 hover:text-cyan-400 transition-colors"
                >
                  <Layers className="w-3.5 h-3.5" />
                  Google AI Studio'da barcha modellarni ko'rish
                  <ExternalLink className="w-3 h-3" />
                </button>
              </Section>
            </>
          )}

          {/* ── Screen Capture Section ── */}
          {activeSection === 'capture' && (
            <Section
              icon={<Sliders className="w-4 h-4" />}
              title="Ekran Monitoringi"
              subtitle="Capture vaqti, overlay va auto-javob sozlamalari"
            >
              {/* Screenshot Interval */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[12px] font-medium text-slate-300">Avtomatik Screenshot Oraliq Vaqti</label>
                  <span className="text-[12px] font-mono text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded-lg border border-cyan-500/20">
                    {intervalSec >= 60
                      ? `${Math.floor(intervalSec / 60)}m ${intervalSec % 60 ? `${intervalSec % 60}s` : ''}`.trim()
                      : `${intervalSec}s`}
                  </span>
                </div>
                <input
                  type="range" min="2" max="600" step="1" value={intervalSec}
                  onChange={(e) => setIntervalSec(Number(e.target.value))}
                  className="w-full h-1.5 rounded-full appearance-none bg-slate-800 accent-cyan-400 cursor-pointer"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[{ label: '3s', sec: 3 }, { label: '10s', sec: 10 }, { label: '30s', sec: 30 }, { label: '1m', sec: 60 }, { label: '2m', sec: 120 }, { label: '5m', sec: 300 }, { label: '10m', sec: 600 }].map((p) => (
                    <button
                      key={p.sec} type="button" onClick={() => setIntervalSec(p.sec)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-medium transition-all ${intervalSec === p.sec ? 'bg-cyan-500 text-slate-950 shadow-sm shadow-cyan-500/30' : 'bg-slate-800/80 text-slate-400 hover:text-slate-200 border border-white/[0.06]'}`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-white/[0.06]" />

              {/* Overlay Opacity */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[12px] font-medium text-slate-300">Overlay Shaffofligi</label>
                  <span className="text-[12px] font-mono text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded-lg border border-cyan-500/20">{Math.round(opacity * 100)}%</span>
                </div>
                <input
                  type="range" min="0.2" max="1.0" step="0.05" value={opacity}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setOpacity(val);
                    void window.electronAPI.setOverlayOpacity(val);
                  }}
                  className="w-full h-1.5 rounded-full appearance-none bg-slate-800 accent-cyan-400 cursor-pointer"
                />
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {[
                    { label: 'Shaffof (30%)', val: 0.3 },
                    { label: 'Yarim (50%)', val: 0.5 },
                    { label: 'Optimal (75%)', val: 0.75 },
                    { label: 'To‘liq (95%)', val: 0.95 },
                  ].map((p) => (
                    <button
                      key={p.val}
                      type="button"
                      onClick={() => {
                        setOpacity(p.val);
                        void window.electronAPI.setOverlayOpacity(p.val);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all ${Math.abs(opacity - p.val) < 0.05
                          ? 'bg-cyan-500 text-slate-950 shadow-sm shadow-cyan-500/30'
                          : 'bg-slate-800/80 text-slate-400 hover:text-slate-200 border border-white/[0.06]'
                        }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500">Suzuvchi overlay oynaning fon shaffofligini sozlang (bilinmasligi uchun 30% - 50% tavsiya etiladi)</p>
              </div>

              <div className="border-t border-white/[0.06]" />

              {/* Preparation Delay */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[12px] font-medium text-slate-300 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-cyan-400" /> Tayyorgarlik Vaqti
                  </label>
                  <span className="text-[12px] font-mono text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded-lg border border-cyan-500/20">
                    {startDelaySec === 0 ? 'Darhol' : `${startDelaySec}s`}
                  </span>
                </div>
                <input
                  type="range" min="0" max="20" step="1" value={startDelaySec}
                  onChange={(e) => setStartDelaySec(Number(e.target.value))}
                  className="w-full h-1.5 rounded-full appearance-none bg-slate-800 accent-cyan-400 cursor-pointer"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {PREPARATION_DELAY_PRESETS.map((p) => (
                    <button
                      key={p.seconds} type="button" onClick={() => setStartDelaySec(p.seconds)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-medium transition-all ${startDelaySec === p.seconds ? 'bg-cyan-500 text-slate-950 shadow-sm shadow-cyan-500/30' : 'bg-slate-800/80 text-slate-400 hover:text-slate-200 border border-white/[0.06]'}`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-white/[0.06]" />

              {/* Toggles */}
              <Toggle
                checked={autoAnswerEnabled}
                onChange={setAutoAnswerEnabled}
                label="Avtomatik Javob (Auto-Answer)"
                description="Ekranda savol, test yoki topshiriq ko'rinsa — klaviaturadan so'ramasdan avtomatik javob beradi"
                color="amber"
              />
              <Toggle
                checked={alwaysOnTop}
                onChange={setAlwaysOnTop}
                label="Har doim ustida (Always on Top)"
                description="Istalgan ilova, brauzer va Fullscreen o'yin ustida ham ko'rinib turadi"
                color="cyan"
              />

              {/* Hotkey */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950/50 border border-white/[0.06]">
                <span className="text-[12px] text-slate-400">Global Shortcut</span>
                <div className="flex items-center gap-1">
                  {['Ctrl', '+', 'Shift', '+', 'Space'].map((k, i) => (
                    k === '+' ? (
                      <span key={i} className="text-slate-600 text-[11px]">+</span>
                    ) : (
                      <kbd key={i} className="px-1.5 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-cyan-300 font-mono text-[10px] font-semibold">
                        {k}
                      </kbd>
                    )
                  ))}
                </div>
              </div>
            </Section>
          )}

          {/* ── AI Mouse Section ── */}
          {activeSection === 'mouse' && (
            <Section
              icon={<MousePointer2 className="w-4 h-4" />}
              title="AI Mouse Boshqaruvi"
              subtitle="Gemini ekranni tahlil qilib to'g'ri javobni avtomatik bosadi"
            >
              <div className="p-4 rounded-xl bg-gradient-to-br from-violet-500/10 to-indigo-500/5 border border-violet-500/20">
                <div className="flex items-center gap-2 mb-3">
                  <Bot className="w-4 h-4 text-violet-400" />
                  <p className="text-[12px] font-semibold text-violet-300">Qanday ishlaydi?</p>
                </div>
                <ol className="space-y-2">
                  {[
                    'Ekran surati olinadi (CaptureService)',
                    "Gemini AI suratni tahlil qilib to'g'ri javob yoki element joylashuvini aniqlaydi",
                    'Mouse kursor avtomatik o\'sha koordinatga o\'tadi',
                    'Ixtiyoriy: click bajariladi',
                  ].map((step, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-[11px] text-slate-400">
                      <span className="w-4 h-4 rounded-full bg-violet-500/20 border border-violet-500/30 text-violet-400 text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      {step}
                    </li>
                  ))}
                </ol>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950/60 border border-white/[0.06] space-y-3">
                <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">Renderer'dan foydalanish</p>
                <pre className="text-[11px] text-cyan-300 font-mono leading-relaxed overflow-x-auto">
                  {`// Ekranni tahlil qilib avtomatik bosish
await window.electronAPI.aiAnalyzeAndClick(true);

// Faqat kursor harakati (click yo'q)
await window.electronAPI.aiAnalyzeAndClick(false);

// Qo'lda koordinat bilan (normalized 0-1)
await window.electronAPI.mouseMoveTo({
  xNorm: 0.5, yNorm: 0.5, click: true
});`}
                </pre>
              </div>

              <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-500/8 border border-amber-500/20 text-amber-300 text-[11px]">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                <p>Bu funksiya ekran capture yoqilgan bo'lishi kerak. Avval ekranni ulang.</p>
              </div>
            </Section>
          )}

          {/* ── Updates Section ── */}
          {activeSection === 'updates' && (
            <Section
              icon={<Download className="w-4 h-4" />}
              title="Dastur Yangilanishlari"
              subtitle="Yangi versiyalarni tekshirish va o'rnatish"
              badge={
                <span className="text-[10px] font-mono text-slate-400 bg-slate-800 px-2.5 py-1 rounded-full border border-white/[0.06]">
                  {updateInfo?.currentVersion ? `v${updateInfo.currentVersion}` : 'v1.0.0'}
                </span>
              }
            >
              {/* Status display */}
              <div className="p-4 rounded-xl bg-slate-950/60 border border-white/[0.06] space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div className="text-[12px]">
                    {updateInfo?.status === 'CHECKING' && (
                      <span className="flex items-center gap-2 text-cyan-400">
                        <RotateCw className="w-3.5 h-3.5 animate-spin" /> Tekshirilmoqda...
                      </span>
                    )}
                    {updateInfo?.status === 'AVAILABLE' && (
                      <span className="flex items-center gap-2 text-emerald-400 font-medium">
                        <ArrowDownCircle className="w-4 h-4" /> Yangi versiya: <span className="font-mono">v{updateInfo.latestVersion}</span>
                      </span>
                    )}
                    {updateInfo?.status === 'NOT_AVAILABLE' && (
                      <span className="flex items-center gap-2 text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" /> Eng so'nggi versiya o'rnatilgan
                      </span>
                    )}
                    {updateInfo?.status === 'DOWNLOADING' && (
                      <span className="flex items-center gap-2 text-cyan-400 font-medium">
                        <Download className="w-4 h-4 animate-bounce" /> Yuklab olinmoqda: {Math.round(updateInfo.progressPercent || 0)}%
                      </span>
                    )}
                    {updateInfo?.status === 'DOWNLOADED' && (
                      <span className="flex items-center gap-2 text-emerald-300 font-medium">
                        <CheckCircle className="w-4 h-4 text-emerald-400" /> O'rnatishga tayyor!
                      </span>
                    )}
                    {updateInfo?.status === 'ERROR' && (
                      <span className="flex items-center gap-2 text-rose-400">
                        <AlertTriangle className="w-4 h-4" /> {updateInfo.errorMessage || 'Xatolik'}
                      </span>
                    )}
                    {(!updateInfo || updateInfo.status === 'IDLE') && (
                      <span className="text-slate-500">Yangilanishlarni tekshiring</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {updateInfo?.status === 'AVAILABLE' && (
                      <button
                        onClick={handleDownloadUpdate}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-all shadow-sm shadow-emerald-500/30"
                      >
                        <Download className="w-3.5 h-3.5" /> Yuklab olish
                      </button>
                    )}
                    {updateInfo?.status === 'DOWNLOADED' && (
                      <button
                        onClick={handleInstallUpdate}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition-all shadow-sm shadow-cyan-500/30"
                      >
                        <RotateCw className="w-3.5 h-3.5" /> O'rnatish
                      </button>
                    )}
                    <button
                      onClick={handleCheckUpdate}
                      disabled={isCheckingUpdate || updateInfo?.status === 'CHECKING' || updateInfo?.status === 'DOWNLOADING'}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-medium bg-slate-800 hover:bg-slate-700 text-cyan-400 border border-cyan-500/20 transition-all disabled:opacity-40"
                    >
                      <RotateCw className={`w-3.5 h-3.5 ${isCheckingUpdate ? 'animate-spin' : ''}`} />
                      Tekshirish
                    </button>
                  </div>
                </div>

                {/* Progress bar */}
                {updateInfo?.status === 'DOWNLOADING' && (
                  <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="bg-gradient-to-r from-cyan-500 to-indigo-500 h-1.5 rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(5, updateInfo.progressPercent || 0))}%` }}
                    />
                  </div>
                )}
              </div>

              <div className="p-3 rounded-xl bg-slate-950/40 border border-white/[0.04] text-[11px] text-slate-500 leading-relaxed">
                Answerify yangi versiyalarini tekshirish, yangi imkoniyatlar yoki xatoliklar tuzatilgan bo'lsa avtomatik yuklab olib o'rnatish imkoni mavjud.
              </div>
            </Section>
          )}
        </main>

        {/* Footer */}
        <footer className="flex-shrink-0 h-14 px-5 border-t border-white/[0.06] bg-slate-900/60 backdrop-blur flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {!saveMessage && (
              <p className="text-[11px] text-slate-500">O'zgarishlarni "Saqlash" tugmasi bilan tasdiqlang</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {onClose && (
              <button
                type="button" onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-[12px] font-medium transition-colors border border-white/[0.06]"
              >
                Yopish
              </button>
            )}
            <button
              type="button" onClick={handleSaveAll} disabled={isSaving}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 hover:from-cyan-400 hover:to-indigo-400 text-white text-[12px] font-bold shadow-lg shadow-cyan-500/20 transition-all disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
            >
              {isSaving ? (
                <><RotateCw className="w-3.5 h-3.5 animate-spin" /> Saqlanmoqda...</>
              ) : (
                <><CheckCircle className="w-3.5 h-3.5" /> Saqlash</>
              )}
            </button>
            <button
              type="button" onClick={handleStart} disabled={isStarting || isSaving}
              title={canStart ? 'Saqlash va yordamchini ishga tushirish' : 'Avval API kalitni kiriting'}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-white text-[12px] font-bold shadow-lg shadow-emerald-500/20 transition-all disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" /> {isStarting ? 'Boshlanmoqda...' : 'Boshlash'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
