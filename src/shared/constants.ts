/**
 * Shared Constants for Answerify
 */

import { AppSettings } from './types';

export const IPC_CHANNELS = {
  // Onboarding
  ONBOARDING_GET: 'answerify:onboarding:get',
  ONBOARDING_SET: 'answerify:onboarding:set',

  // Settings
  SETTINGS_GET: 'answerify:settings:get',
  SETTINGS_UPDATE: 'answerify:settings:update',
  SETTINGS_SAVE_API_KEY: 'answerify:settings:save-api-key',
  SETTINGS_CLEAR_API_KEY: 'answerify:settings:clear-api-key',
  SETTINGS_TEST_API_KEY: 'answerify:settings:test-api-key',
  SETTINGS_CHANGED_EVENT: 'answerify:settings:changed',

  // Capture
  CAPTURE_GET_SOURCES: 'answerify:capture:get-sources',
  CAPTURE_START: 'answerify:capture:start',
  CAPTURE_PAUSE: 'answerify:capture:pause',
  CAPTURE_RESUME: 'answerify:capture:resume',
  CAPTURE_STOP: 'answerify:capture:stop',
  CAPTURE_GET_STATE: 'answerify:capture:get-state',
  CAPTURE_STATE_CHANGED_EVENT: 'answerify:capture:state-changed',
  CAPTURE_FRAME_SAMPLED_EVENT: 'answerify:capture:frame-sampled',

  // AI Pipeline
  AI_ASK_QUESTION: 'answerify:ai:ask-question',
  AI_CANCEL_QUESTION: 'answerify:ai:cancel-question',
  AI_AUTO_ANSWER_EVENT: 'answerify:ai:auto-answer',
  AI_AUTO_SCAN_STATUS_EVENT: 'answerify:ai:auto-scan-status',

  // Window Management
  WINDOW_SET_OPACITY: 'answerify:window:set-opacity',
  WINDOW_SET_ALWAYS_ON_TOP: 'answerify:window:set-always-on-top',
  WINDOW_TOGGLE_OVERLAY: 'answerify:window:toggle-overlay',
  WINDOW_HIDE_OVERLAY: 'answerify:window:hide-overlay',
  WINDOW_MINIMIZE_OVERLAY: 'answerify:window:minimize-overlay',
  WINDOW_OPEN_SETTINGS: 'answerify:window:open-settings',
  WINDOW_START: 'answerify:window:start',
  WINDOW_OPEN_EXTERNAL: 'answerify:window:open-external',
  WINDOW_EXPAND_FOR_PICKER: 'answerify:window:expand-picker',
  WINDOW_RESTORE_SIZE: 'answerify:window:restore-size',
  WINDOW_SET_SIZE: 'answerify:window:set-size',

  // App Updater
  UPDATER_CHECK: 'answerify:updater:check',
  UPDATER_DOWNLOAD: 'answerify:updater:download',
  UPDATER_INSTALL: 'answerify:updater:install',
  UPDATER_GET_STATUS: 'answerify:updater:get-status',
  UPDATER_STATUS_CHANGED_EVENT: 'answerify:updater:status-changed',

  // Mouse Control (AI-driven)
  MOUSE_MOVE_TO: 'answerify:mouse:move-to',
  MOUSE_GET_POSITION: 'answerify:mouse:get-position',
  AI_ANALYZE_FOR_CLICK: 'answerify:ai:analyze-for-click',
} as const;

// Verified against the Gemini API (Nov 2026): the 2.0 / 2.5 families now return 404
// "no longer available", so only 3.x models are offered.
export const SUPPORTED_MODELS = [
  {
    id: 'gemini-3.8-flash',
    name: 'Gemini 3.8 Flash',
    description: 'Eng yangi, aniq va tez multimodal model',
    badge: 'RECOMMENDED',
    badgeColor: 'emerald',
    capabilities: ['Vision', 'Fast', 'Thinking', 'Multimodal'],
    contextWindow: '1M tokens',
  },
  {
    id: 'gemini-3.1-flash-lite',
    name: 'Gemini 3.1 Flash-Lite',
    description: 'Ultra-tezkor, minimal kechikish va tejamkor model',
    badge: 'ULTRA FAST',
    badgeColor: 'sky',
    capabilities: ['Ultra Fast', 'Lightweight', 'Low Latency'],
    contextWindow: '1M tokens',
  },
  {
    id: 'gemini-3.1-pro-preview',
    name: 'Gemini 3.1 Pro (Preview)',
    description: 'Chuqur mantiqiy fikrlash, murakkab kod va STEM yechimlari',
    badge: 'BEST REASONING',
    badgeColor: 'violet',
    capabilities: ['Vision', 'Deep Thinking', 'Complex Code'],
    contextWindow: '1M tokens',
  },
  {
    id: 'gemini-3-flash-preview',
    name: 'Gemini 3 Flash (Preview)',
    description: '3-avlod yuqori tezlikdagi Flash modeli',
    badge: 'STABLE 3.0',
    badgeColor: 'cyan',
    capabilities: ['Vision', 'Fast', 'Multimodal'],
    contextWindow: '1M tokens',
  },
  {
    id: 'gemini-flash-latest',
    name: 'Gemini Flash (Latest)',
    description: "Har doim Googlening eng so'nggi Flash modeliga ishora qiladi",
    badge: 'AUTO',
    badgeColor: 'slate',
    capabilities: ['Vision', 'Fast', 'Auto-Updated'],
    contextWindow: '1M tokens',
  },
] as const;

export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';

/**
 * Model IDs that the Gemini API no longer serves (or never existed); saved settings
 * pointing at them are migrated to DEFAULT_GEMINI_MODEL.
 */
export function isRetiredGeminiModel(model: string | undefined): boolean {
  if (!model) return true;
  return /^gemini-(1\.|2\.)/i.test(model) || model === 'gemini-3-flash' || model === 'gemini-3.1-pro';
}

export const TIMER_PRESETS = [
  { label: '3s', seconds: 3, description: '3 seconds (Continuous)' },
  { label: '10s', seconds: 10, description: '10 seconds' },
  { label: '30s', seconds: 30, description: '30 seconds' },
  { label: '1m', seconds: 60, description: '1 minute' },
  { label: '2m', seconds: 120, description: '2 minutes' },
  { label: '5m', seconds: 300, description: '5 minutes' },
  { label: '10m', seconds: 600, description: '10 minutes (Max timer)' },
] as const;

export const PREPARATION_DELAY_PRESETS = [
  { label: '0s (Darhol)', seconds: 0 },
  { label: '3s', seconds: 3 },
  { label: '5s', seconds: 5 },
  { label: '10s', seconds: 10 },
  { label: '15s', seconds: 15 },
  { label: '20s (Maksimal)', seconds: 20 },
] as const;

export const DEFAULT_SETTINGS: AppSettings = {
  geminiModel: DEFAULT_GEMINI_MODEL,
  captureIntervalSec: 3,
  captureQuality: 'medium',
  overlayOpacity: 0.85,
  alwaysOnTop: true,
  onboardingCompleted: false,
  hasStoredApiKey: false,
  overlayWidth: 280,
  overlayHeight: 85,
  captureStartDelaySec: 3,
  autoAnswerEnabled: true,
  language: 'uz',
};

export const GLOBAL_SHORTCUT_TOGGLE = 'CommandOrControl+Shift+Space';

export const OVERLAY_CONSTRAINTS = {
  minWidth: 240,
  minHeight: 75,
  defaultWidth: 280,
  defaultHeight: 85,
  maxWidth: 800,
  maxHeight: 650,
};
