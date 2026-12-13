import React, { useState } from 'react';
import {
  Sparkles,
  ShieldCheck,
  Key,
  ChevronRight,
  ChevronLeft,
  CheckCircle,
  ExternalLink,
  Eye,
  EyeOff,
  RotateCw,
  AlertTriangle,
} from 'lucide-react';
import { TestApiKeyResult } from '@shared/types';
import { DEFAULT_GEMINI_MODEL } from '@shared/constants';

interface OnboardingViewProps {
  onFinish?: () => void;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({ onFinish }) => {
  const [step, setStep] = useState<number>(1);
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestApiKeyResult | null>(null);
  const [saving, setSaving] = useState(false);

  const handleTestKey = async () => {
    if (!apiKey.trim()) return;
    setIsTesting(true);
    setTestResult(null);
    try {
      const result = await window.electronAPI.testApiKey(apiKey.trim(), DEFAULT_GEMINI_MODEL);
      setTestResult(result);
    } catch (err) {
      setTestResult({
        valid: false,
        error: err instanceof Error ? err.message : 'Connection test failed',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleFinish = async () => {
    setSaving(true);
    try {
      if (apiKey.trim()) {
        await window.electronAPI.saveApiKey(apiKey.trim());
      }
      await window.electronAPI.setOnboardingCompleted(true);
      if (onFinish) {
        onFinish();
      } else {
        // Toggle overlay window and close onboarding
        await window.electronAPI.toggleOverlay();
        window.close();
      }
    } catch (err) {
      console.error('Failed to complete onboarding:', err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 select-none p-6 font-sans justify-between">
      {/* Top Progress Bar */}
      <div className="flex items-center justify-between pb-4 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-cyan-500/20 text-cyan-400 flex items-center justify-center font-bold text-xs border border-cyan-500/30">
            A
          </div>
          <span className="text-xs font-semibold text-white">Answerify Setup</span>
        </div>

        {/* Step Indicators */}
        <div className="flex items-center gap-1.5">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`h-1.5 rounded-full transition-all ${
                s === step
                  ? 'w-6 bg-cyan-400'
                  : s < step
                  ? 'w-3 bg-cyan-600'
                  : 'w-3 bg-slate-800'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="my-auto py-4">
        {step === 1 && (
          <div className="space-y-4 max-w-md mx-auto text-center animate-in fade-in zoom-in-95 duration-200">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-cyan-500/20 to-indigo-500/20 text-cyan-400 border border-cyan-500/30 mx-auto flex items-center justify-center shadow-lg shadow-cyan-500/10">
              <Sparkles className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-white">Meet Your Windows AI Assistant</h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Answerify sits discreetly on your screen as a lightweight floating overlay. Whenever you have questions about what you're working on, it offers instant, focused insights powered by Google Gemini.
              </p>
            </div>

            <div className="p-3 bg-slate-900/70 border border-slate-800 rounded-xl text-left space-y-2 text-xs">
              <div className="flex items-start gap-2">
                <span className="text-cyan-400 font-bold">•</span>
                <span className="text-slate-300">
                  <strong className="text-white">Floating Overlay:</strong> Compact (~320×150), draggable, always-on-top, and resizable.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-cyan-400 font-bold">•</span>
                <span className="text-slate-300">
                  <strong className="text-white">Global Hotkey:</strong> Press <kbd className="px-1.5 py-0.5 rounded bg-slate-800 font-mono text-[10px] text-cyan-300 border border-slate-700">Ctrl + Shift + Space</kbd> anytime to summon or dismiss.
                </span>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4 max-w-md mx-auto text-center animate-in fade-in zoom-in-95 duration-200">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 mx-auto flex items-center justify-center shadow-lg shadow-emerald-500/10">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-white">Your Privacy & Consent</h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Answerify is built for personal use with zero telemetry, no user accounts, and strict privacy boundaries.
              </p>
            </div>

            <div className="p-3.5 bg-slate-900/80 border border-slate-800 rounded-xl text-left space-y-2.5 text-xs">
              <div className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                <span className="text-slate-300">
                  <strong className="text-white">Permission-Gated Screen Monitoring:</strong> Screen capture only starts after you explicitly choose a display or window.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                <span className="text-slate-300">
                  <strong className="text-white">Local In-Memory Frames:</strong> Sampled frames stay locally in RAM. No frames are written to disk or sent to servers.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                <span className="text-slate-300">
                  <strong className="text-white">User-Triggered AI:</strong> Gemini only receives a screenshot when you explicitly click "Ask" with screen context enabled.
                </span>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4 max-w-md mx-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="text-center space-y-1">
              <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 mx-auto flex items-center justify-center shadow-lg shadow-cyan-500/10 mb-2">
                <Key className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-bold text-white">Google Gemini API Setup</h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Enter your personal API key. It will be encrypted using Windows Credential DPAPI.
              </p>
            </div>

            <div className="space-y-2">
              <div className="relative flex items-center">
                <input
                  type={showKey ? 'text' : 'password'}
                  placeholder="AIzaSy..."
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500 font-mono pr-20"
                />
                <div className="absolute right-2 flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setShowKey(!showKey)}
                    className="p-1 rounded text-slate-400 hover:text-slate-200"
                  >
                    {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <button
                  type="button"
                  onClick={handleTestKey}
                  disabled={!apiKey.trim() || isTesting}
                  className="flex items-center gap-1 text-cyan-400 hover:underline disabled:opacity-40"
                >
                  <RotateCw className={`w-3 h-3 ${isTesting ? 'animate-spin' : ''}`} />
                  <span>{isTesting ? 'Validating key...' : 'Test Key'}</span>
                </button>

                <button
                  onClick={() => window.electronAPI.openExternal('https://aistudio.google.com/apikey')}
                  className="text-slate-400 hover:text-slate-200 hover:underline flex items-center gap-0.5"
                >
                  <span>Get API Key</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>

              {testResult && (
                <div
                  className={`p-2.5 rounded-lg text-xs border flex items-center gap-2 ${
                    testResult.valid
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  }`}
                >
                  {testResult.valid ? (
                    <CheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0" />
                  )}
                  <span>
                    {testResult.valid
                      ? `Key verified successfully! (Latency: ${testResult.latencyMs}ms)`
                      : testResult.error}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer Navigation */}
      <div className="flex items-center justify-between pt-4 border-t border-slate-800">
        {step > 1 ? (
          <button
            onClick={() => setStep(step - 1)}
            className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 px-3 py-1.5 rounded-lg hover:bg-slate-900 transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
        ) : (
          <div />
        )}

        {step < 3 ? (
          <button
            onClick={() => setStep(step + 1)}
            className="flex items-center gap-1 text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 px-4 py-1.5 rounded-lg shadow-md shadow-cyan-500/20 transition-all"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            onClick={handleFinish}
            disabled={saving}
            className="flex items-center gap-1 text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 px-5 py-1.5 rounded-lg shadow-md shadow-cyan-500/20 transition-all disabled:opacity-50"
          >
            <span>{saving ? 'Completing...' : 'Get Started'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
