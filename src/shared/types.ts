import type { Lang } from './i18n';
/**
 * Shared Type Definitions for Answerify
 * Enforces strong contracts across Main, Preload, and Renderer
 */

export type CaptureStatus = 'IDLE' | 'STARTING' | 'CAPTURING' | 'PAUSED' | 'STOPPED' | 'ERROR';

export interface CaptureSource {
  id: string;
  name: string;
  thumbnail: string; // JPEG Data URL
  appIcon?: string | null;
  isScreen: boolean;
  displayId?: string;
}

export interface SampledFrame {
  timestamp: number;
  dataUrl: string; // JPEG data URL for display
  base64: string;  // Base64 without data URI prefix for API
  width: number;
  height: number;
  isDuplicate: boolean;
  hash: string;
}

export interface AppSettings {
  geminiModel: string;
  captureIntervalSec: number;
  captureQuality: 'low' | 'medium' | 'high';
  overlayOpacity: number;
  alwaysOnTop: boolean;
  onboardingCompleted: boolean;
  hasStoredApiKey: boolean;
  maskedApiKey?: string;
  overlayWidth: number;
  overlayHeight: number;
  captureStartDelaySec: number;
  autoAnswerEnabled: boolean;
  language: Lang;
}

export type PartialAppSettings = Partial<Omit<AppSettings, 'hasStoredApiKey' | 'maskedApiKey'>>;

export interface AutoAnswerPayload {
  answer: string;
  durationMs: number;
  modelUsed: string;
  timestamp: number;
}

export interface AutoScanStatus {
  scanning: boolean;
  statusText?: string;
  isError?: boolean;
  timestamp: number;
}

export interface AskQuestionPayload {
  question: string;
  includeScreenshot: boolean;
  customScreenshotBase64?: string;
  sessionContext?: string[];
}

export type AIErrorCode =
  | 'API_KEY_INVALID'
  | 'RATE_LIMIT'
  | 'QUOTA_EXHAUSTED'
  | 'NETWORK_ERROR'
  | 'MODEL_NOT_FOUND'
  | 'PERMISSION_DENIED'
  | 'REQUEST_CANCELLED'
  | 'UNKNOWN';

export interface AIErrorDetails {
  code: AIErrorCode;
  message: string;
  details?: string;
  retryable: boolean;
}

export interface AskQuestionResult {
  success: boolean;
  answer?: string;
  error?: AIErrorDetails;
  durationMs?: number;
  modelUsed?: string;
  screenshotIncluded?: boolean;
}

export interface TestApiKeyResult {
  valid: boolean;
  error?: string;
  model?: string;
  latencyMs?: number;
}

export interface CaptureStateInfo {
  status: CaptureStatus;
  selectedSourceId: string | null;
  selectedSourceName: string | null;
  hasFrame: boolean;
  lastSampleTime: number | null;
  frameCount: number;
  duplicateCount: number;
  sampleIntervalSec: number;
  errorMessage?: string;
}

export type UpdateStatus =
  | 'IDLE'
  | 'CHECKING'
  | 'AVAILABLE'
  | 'NOT_AVAILABLE'
  | 'DOWNLOADING'
  | 'DOWNLOADED'
  | 'ERROR';

export interface UpdateInfo {
  status: UpdateStatus;
  currentVersion: string;
  latestVersion?: string;
  releaseNotes?: string;
  downloadUrl?: string;
  progressPercent?: number;
  errorMessage?: string;
}

/** Options for AI-driven mouse movement */
export interface MouseMoveOptions {
  /** Normalized X in [0, 1] relative to primary screen width */
  xNorm?: number;
  /** Normalized Y in [0, 1] relative to primary screen height */
  yNorm?: number;
  /** Absolute pixel X (overrides xNorm if set) */
  x?: number;
  /** Absolute pixel Y (overrides yNorm if set) */
  y?: number;
  /** Perform a left-click after moving */
  click?: boolean;
  /** Delay in ms before clicking (default 80) */
  clickDelayMs?: number;
}

export interface MouseControlResult {
  success: boolean;
  x: number;
  y: number;
  clicked: boolean;
  error?: string;
}

export interface AnalyzeForClickResult {
  found: boolean;
  xNorm?: number;
  yNorm?: number;
  description?: string;
  durationMs?: number;
  /** Absolute pixel coords resolved after moving (only present when autoClick=true) */
  clickX?: number;
  clickY?: number;
  error?: string;
}

/**
 * Public Preload API contract exposed to React via contextBridge
 */
export interface ElectronAPI {
  // Onboarding
  getOnboardingCompleted: () => Promise<boolean>;
  setOnboardingCompleted: (completed: boolean) => Promise<boolean>;

  // Settings & Secrets
  getSettings: () => Promise<AppSettings>;
  updateSettings: (partial: PartialAppSettings) => Promise<AppSettings>;
  saveApiKey: (apiKey: string) => Promise<boolean>;
  clearApiKey: () => Promise<boolean>;
  testApiKey: (apiKey?: string, model?: string) => Promise<TestApiKeyResult>;

  // Screen Capture
  getCaptureSources: () => Promise<CaptureSource[]>;
  startCapture: (sourceId: string) => Promise<boolean>;
  pauseCapture: () => Promise<boolean>;
  resumeCapture: () => Promise<boolean>;
  stopCapture: () => Promise<boolean>;
  getCaptureState: () => Promise<CaptureStateInfo>;
  onCaptureStateChanged: (callback: (state: CaptureStateInfo) => void) => () => void;
  onFrameSampled: (callback: (frame: { timestamp: number; isDuplicate: boolean; previewUrl: string }) => void) => () => void;

  // Gemini AI Pipeline
  askQuestion: (payload: AskQuestionPayload) => Promise<AskQuestionResult>;
  cancelQuestion: () => Promise<boolean>;
  onAutoAnswer: (callback: (payload: AutoAnswerPayload) => void) => () => void;
  onAutoScanStatus: (callback: (status: AutoScanStatus) => void) => () => void;
  onSettingsChanged: (callback: (settings: AppSettings) => void) => () => void;

  // Window Controls & Dynamic Sizing
  setOverlayOpacity: (opacity: number) => Promise<boolean>;
  setAlwaysOnTop: (alwaysOnTop: boolean) => Promise<boolean>;
  toggleOverlay: () => Promise<void>;
  hideOverlay: () => Promise<void>;
  minimizeOverlay: () => Promise<void>;
  startAssistant: () => Promise<void>;
  openSettingsWindow: () => Promise<void>;
  openExternal: (url: string) => Promise<boolean>;
  expandForPicker: () => Promise<void>;
  restoreOverlaySize: () => Promise<void>;
  setOverlaySize: (width: number, height: number) => Promise<void>;

  // App Updater
  checkForUpdates: () => Promise<UpdateInfo>;
  downloadUpdate: () => Promise<boolean>;
  installUpdate: () => Promise<void>;
  getUpdateStatus: () => Promise<UpdateInfo>;
  onUpdateStatusChanged: (callback: (info: UpdateInfo) => void) => () => void;

  // AI-driven Mouse Control
  /** Move mouse cursor (and optionally click) to given normalized or absolute coordinates */
  mouseMoveTo: (options: MouseMoveOptions) => Promise<MouseControlResult>;
  /** Get current mouse cursor position in pixels */
  mouseGetPosition: () => Promise<{ x: number; y: number }>;
  /**
   * Full AI pipeline: capture latest screen frame → send to Gemini → move to the identified
   * click target → optionally perform click.
   * @param autoClick If true, performs a left-click at the resolved target (default: true)
   */
  aiAnalyzeAndClick: (autoClick?: boolean) => Promise<AnalyzeForClickResult>;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
