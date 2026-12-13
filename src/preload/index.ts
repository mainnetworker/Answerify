/**
 * Secure Preload Script
 * Exposes a tightly scoped, strictly typed API to the sandboxed React renderer.
 * Never exposes raw ipcRenderer, Node.js APIs, or filesystem primitives.
 */

import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron';
import { IPC_CHANNELS } from '@shared/constants';
import {
  AnalyzeForClickResult,
  AppSettings,
  AskQuestionPayload,
  AskQuestionResult,
  AutoAnswerPayload,
  AutoScanStatus,
  CaptureSource,
  CaptureStateInfo,
  ElectronAPI,
  MouseControlResult,
  MouseMoveOptions,
  PartialAppSettings,
  TestApiKeyResult,
} from '@shared/types';

const api: ElectronAPI = {
  // Onboarding
  getOnboardingCompleted: (): Promise<boolean> => {
    return ipcRenderer.invoke(IPC_CHANNELS.ONBOARDING_GET);
  },
  setOnboardingCompleted: (completed: boolean): Promise<boolean> => {
    return ipcRenderer.invoke(IPC_CHANNELS.ONBOARDING_SET, completed);
  },

  // Settings & Secrets
  getSettings: (): Promise<AppSettings> => {
    return ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET);
  },
  updateSettings: (partial: PartialAppSettings): Promise<AppSettings> => {
    return ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_UPDATE, partial);
  },
  saveApiKey: (apiKey: string): Promise<boolean> => {
    return ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_SAVE_API_KEY, apiKey);
  },
  clearApiKey: (): Promise<boolean> => {
    return ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_CLEAR_API_KEY);
  },
  testApiKey: (apiKey?: string, model?: string): Promise<TestApiKeyResult> => {
    return ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_TEST_API_KEY, apiKey, model);
  },

  // Desktop Screen Capture
  getCaptureSources: (): Promise<CaptureSource[]> => {
    return ipcRenderer.invoke(IPC_CHANNELS.CAPTURE_GET_SOURCES);
  },
  startCapture: (sourceId: string): Promise<boolean> => {
    return ipcRenderer.invoke(IPC_CHANNELS.CAPTURE_START, sourceId);
  },
  pauseCapture: (): Promise<boolean> => {
    return ipcRenderer.invoke(IPC_CHANNELS.CAPTURE_PAUSE);
  },
  resumeCapture: (): Promise<boolean> => {
    return ipcRenderer.invoke(IPC_CHANNELS.CAPTURE_RESUME);
  },
  stopCapture: (): Promise<boolean> => {
    return ipcRenderer.invoke(IPC_CHANNELS.CAPTURE_STOP);
  },
  getCaptureState: (): Promise<CaptureStateInfo> => {
    return ipcRenderer.invoke(IPC_CHANNELS.CAPTURE_GET_STATE);
  },
  onCaptureStateChanged: (callback: (state: CaptureStateInfo) => void): (() => void) => {
    const handler = (_event: IpcRendererEvent, state: CaptureStateInfo) => {
      callback(state);
    };
    ipcRenderer.on(IPC_CHANNELS.CAPTURE_STATE_CHANGED_EVENT, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.CAPTURE_STATE_CHANGED_EVENT, handler);
    };
  },
  onFrameSampled: (
    callback: (frame: { timestamp: number; isDuplicate: boolean; previewUrl: string }) => void
  ): (() => void) => {
    const handler = (
      _event: IpcRendererEvent,
      frame: { timestamp: number; isDuplicate: boolean; previewUrl: string }
    ) => {
      callback(frame);
    };
    ipcRenderer.on(IPC_CHANNELS.CAPTURE_FRAME_SAMPLED_EVENT, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.CAPTURE_FRAME_SAMPLED_EVENT, handler);
    };
  },

  // Gemini AI Request Pipeline
  askQuestion: (payload: AskQuestionPayload): Promise<AskQuestionResult> => {
    return ipcRenderer.invoke(IPC_CHANNELS.AI_ASK_QUESTION, payload);
  },
  cancelQuestion: (): Promise<boolean> => {
    return ipcRenderer.invoke(IPC_CHANNELS.AI_CANCEL_QUESTION);
  },
  onAutoAnswer: (callback: (payload: AutoAnswerPayload) => void): (() => void) => {
    const handler = (_event: IpcRendererEvent, payload: AutoAnswerPayload) => {
      callback(payload);
    };
    ipcRenderer.on(IPC_CHANNELS.AI_AUTO_ANSWER_EVENT, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.AI_AUTO_ANSWER_EVENT, handler);
    };
  },
  onSettingsChanged: (callback) => {
    const handler = (_event: IpcRendererEvent, settings: AppSettings) => {
      callback(settings);
    };
    ipcRenderer.on(IPC_CHANNELS.SETTINGS_CHANGED_EVENT, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.SETTINGS_CHANGED_EVENT, handler);
    };
  },

  onAutoScanStatus: (callback: (status: AutoScanStatus) => void): (() => void) => {
    const handler = (_event: IpcRendererEvent, status: AutoScanStatus) => {
      callback(status);
    };
    ipcRenderer.on(IPC_CHANNELS.AI_AUTO_SCAN_STATUS_EVENT, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.AI_AUTO_SCAN_STATUS_EVENT, handler);
    };
  },

  // Window Controls
  setOverlayOpacity: (opacity: number): Promise<boolean> => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_SET_OPACITY, opacity);
  },
  setAlwaysOnTop: (alwaysOnTop: boolean): Promise<boolean> => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_SET_ALWAYS_ON_TOP, alwaysOnTop);
  },
  toggleOverlay: (): Promise<void> => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_TOGGLE_OVERLAY);
  },
  hideOverlay: (): Promise<void> => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_HIDE_OVERLAY);
  },
  minimizeOverlay: (): Promise<void> => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_MINIMIZE_OVERLAY);
  },
  startAssistant: (): Promise<void> => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_START);
  },
  openSettingsWindow: (): Promise<void> => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_OPEN_SETTINGS);
  },
  openExternal: (url: string): Promise<boolean> => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_OPEN_EXTERNAL, url);
  },
  expandForPicker: (): Promise<void> => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_EXPAND_FOR_PICKER);
  },
  restoreOverlaySize: (): Promise<void> => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_RESTORE_SIZE);
  },
  setOverlaySize: (width: number, height: number): Promise<void> => {
    return ipcRenderer.invoke(IPC_CHANNELS.WINDOW_SET_SIZE, { width, height });
  },

  // App Updater
  checkForUpdates: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.UPDATER_CHECK);
  },
  downloadUpdate: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.UPDATER_DOWNLOAD);
  },
  installUpdate: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.UPDATER_INSTALL);
  },
  getUpdateStatus: () => {
    return ipcRenderer.invoke(IPC_CHANNELS.UPDATER_GET_STATUS);
  },
  onUpdateStatusChanged: (callback) => {
    const handler = (_event: IpcRendererEvent, info: any) => {
      callback(info);
    };
    ipcRenderer.on(IPC_CHANNELS.UPDATER_STATUS_CHANGED_EVENT, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.UPDATER_STATUS_CHANGED_EVENT, handler);
    };
  },

  // AI-driven Mouse Control
  mouseMoveTo: (options: MouseMoveOptions): Promise<MouseControlResult> => {
    return ipcRenderer.invoke(IPC_CHANNELS.MOUSE_MOVE_TO, options);
  },
  mouseGetPosition: (): Promise<{ x: number; y: number }> => {
    return ipcRenderer.invoke(IPC_CHANNELS.MOUSE_GET_POSITION);
  },
  aiAnalyzeAndClick: (autoClick = true): Promise<AnalyzeForClickResult> => {
    return ipcRenderer.invoke(IPC_CHANNELS.AI_ANALYZE_FOR_CLICK, autoClick);
  },
};

contextBridge.exposeInMainWorld('electronAPI', api);
