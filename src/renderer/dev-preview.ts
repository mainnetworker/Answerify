/**
 * Dev-only stand-in for the Electron bridge, so the renderer can be viewed in a plain
 * browser (`npm run dev:renderer`). Never bundled: main.tsx imports it only when
 * import.meta.env.DEV is set and window.electronAPI is missing.
 * URL options: ?key=0 (no saved key), ?answer=mc|multi|text|error, ?capture=1, ?lang=uz|ru|en
 */
import type { AppSettings, ElectronAPI } from '@shared/types';
import { DEFAULT_SETTINGS } from '@shared/constants';

const q = new URLSearchParams(location.search);
const noop = () => () => undefined;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let settings: AppSettings = {
  ...DEFAULT_SETTINGS,
  hasStoredApiKey: q.get('key') !== '0',
  language: (['uz', 'ru', 'en'].includes(q.get('lang') ?? '') ? q.get('lang') : 'uz') as AppSettings['language'],
  maskedApiKey: '••••••••••••Xk3Q',
};

const words = { uz: ['Savol', 'Javob'], ru: ['Вопрос', 'Ответ'], en: ['Question', 'Answer'] }[settings.language];
const answers: Record<string, string> = {
  mc: `${words[0]} 3 — ${words[1]}: B`,
  multi: [1, 2, 3].map((n, i) => `${words[0]} ${n} — ${words[1]}: ${'BDA'[i]}`).join('\n'),
  text: "Fotosintez — o'simliklar quyosh nuri yordamida karbonat angidrid va suvdan glyukoza hosil qilib, kislorod ajratadigan jarayon.",
};

const capturing = q.get('capture') === '1';
const settingsListeners = new Set<(s: AppSettings) => void>();

const api: Partial<ElectronAPI> = {
  getSettings: async () => settings,
  updateSettings: async (p) => {
    settings = { ...settings, ...p };
    settingsListeners.forEach((cb) => cb(settings));
    return settings;
  },
  onSettingsChanged: (cb) => {
    settingsListeners.add(cb);
    return () => settingsListeners.delete(cb);
  },
  saveApiKey: async () => {
    settings = { ...settings, hasStoredApiKey: true };
    return true;
  },
  clearApiKey: async () => {
    settings = { ...settings, hasStoredApiKey: false };
    return true;
  },
  testApiKey: async (_k, model) => {
    await sleep(700);
    return { valid: true, model, latencyMs: 412 };
  },
  getUpdateStatus: async () => ({ status: 'IDLE', currentVersion: '1.2.0' }),
  checkForUpdates: async () => {
    await sleep(600);
    return { status: 'NOT_AVAILABLE', currentVersion: '1.2.0' };
  },
  onUpdateStatusChanged: noop,
  getCaptureState: async () => ({
    status: capturing ? 'CAPTURING' : 'IDLE',
    selectedSourceId: capturing ? 's1' : null,
    selectedSourceName: capturing ? 'Test — Chrome' : null,
    hasFrame: capturing,
    lastSampleTime: null,
    frameCount: 0,
    duplicateCount: 0,
    sampleIntervalSec: 3,
  }),
  onCaptureStateChanged: noop,
  onAutoScanStatus: (cb) => {
    if (capturing && !q.get('answer')) setTimeout(() => cb({ scanning: true, statusText: 'Ekran tekshirilmoqda…', timestamp: Date.now() }), 200);
    return () => undefined;
  },
  onAutoAnswer: (cb) => {
    const a = answers[q.get('answer') ?? ''];
    if (a) setTimeout(() => cb({ answer: a, durationMs: 900, modelUsed: settings.geminiModel } as never), 200);
    return () => undefined;
  },
  askQuestion: async () => {
    await sleep(900);
    if (q.get('answer') === 'error')
      return { success: false, error: { code: 'QUOTA_EXHAUSTED', message: 'Gemini API limiti tugadi.', details: 'Bir daqiqa kutib, qayta urinib ko‘ring.', retryable: true } };
    return { success: true, answer: answers.mc };
  },
  cancelQuestion: async () => true,
  getCaptureSources: async () =>
    ['Ekran 1', 'Ekran 2', 'Test — Chrome', 'Word — Hujjat1', 'Telegram'].map((name, i) => ({
      id: `s${i}`,
      name,
      thumbnail: '',
      isScreen: i < 2,
    })),
  startCapture: async () => true,
  pauseCapture: async () => true,
  resumeCapture: async () => true,
  stopCapture: async () => true,
  setOverlaySize: async () => undefined,
  expandForPicker: async () => undefined,
  restoreOverlaySize: async () => undefined,
  setOverlayOpacity: async () => true,
  setAlwaysOnTop: async () => true,
  startAssistant: async () => alert('Boshlash → overlay'),
  openSettingsWindow: async () => undefined,
  hideOverlay: async () => undefined,
  openExternal: async (url) => {
    window.open(url);
    return true;
  },
};

(window as unknown as { electronAPI: ElectronAPI }).electronAPI = api as ElectronAPI;
