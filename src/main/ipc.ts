/**
 * Validated IPC Handlers Module
 * Enforces sender validation, payload constraints, and registers all main process listeners.
 */

import { BrowserWindow, ipcMain, IpcMainInvokeEvent } from 'electron';
import { IPC_CHANNELS } from '@shared/constants';
import { AppSettings, AskQuestionPayload, MouseMoveOptions, PartialAppSettings } from '@shared/types';
import { isLang, translate } from '@shared/i18n';
import { SecurityManager } from './security';
import { WindowManager } from './windows';
import { CaptureService } from './services/capture-service';
import { CredentialStorageService } from './services/credential-storage';
import { SettingsService } from './services/settings-service';
import { AIService } from './services/ai-service';
import { UpdaterService } from './services/updater-service';
import { MouseControlService } from './services/mouse-control-service';
import { createLogger } from './utils/logger';

const logger = createLogger('IPC');

export function registerIpcHandlers(
  securityManager: SecurityManager,
  windowManager: WindowManager,
  captureService: CaptureService,
  credentialStorage: CredentialStorageService,
  settingsService: SettingsService,
  aiService: AIService,
  updaterService: UpdaterService,
  mouseControlService: MouseControlService,
  onSettingsUpdated?: (settings: AppSettings) => void
): () => void {
  // Helper to wrap handlers with sender validation
  const handleSecure = <TArgs extends unknown[], TResult>(
    channel: string,
    handler: (event: IpcMainInvokeEvent, ...args: TArgs) => Promise<TResult> | TResult
  ) => {
    ipcMain.handle(channel, async (event, ...args: unknown[]) => {
      if (!securityManager.validateSender(event)) {
        logger.warn(`Blocked unauthorized IPC call to channel "${channel}"`);
        throw new Error('Access denied: unauthorized sender frame');
      }
      return handler(event, ...(args as TArgs));
    });
  };

  // 1. Onboarding
  handleSecure(IPC_CHANNELS.ONBOARDING_GET, async () => {
    const settings = await settingsService.getSettings();
    return settings.onboardingCompleted;
  });

  handleSecure(IPC_CHANNELS.ONBOARDING_SET, async (_event, completed: boolean) => {
    if (typeof completed !== 'boolean') {
      throw new Error('Invalid parameter for onboarding completion');
    }
    return settingsService.setOnboardingCompleted(completed);
  });

  // 2. Settings & Credentials
  handleSecure(IPC_CHANNELS.SETTINGS_GET, async () => {
    return settingsService.getSettings();
  });

  handleSecure(IPC_CHANNELS.SETTINGS_UPDATE, async (_event, partial: PartialAppSettings) => {
    if (!partial || typeof partial !== 'object') {
      throw new Error('Invalid settings payload');
    }
    if (partial.language !== undefined && !isLang(partial.language)) {
      throw new Error('Invalid language');
    }
    if (typeof partial.captureIntervalSec === 'number') {
      captureService.setIntervalSec(partial.captureIntervalSec);
    }
    const updated = await settingsService.updateSettings(partial);
    // Every window (settings, overlay) re-renders in the new language without a restart
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) win.webContents.send(IPC_CHANNELS.SETTINGS_CHANGED_EVENT, updated);
    }
    onSettingsUpdated?.(updated);
    return updated;
  });

  handleSecure(IPC_CHANNELS.SETTINGS_SAVE_API_KEY, async (_event, apiKey: string) => {
    if (typeof apiKey !== 'string' || apiKey.trim().length === 0) {
      throw new Error('API key must be a non-empty string');
    }
    return credentialStorage.saveApiKey(apiKey);
  });

  handleSecure(IPC_CHANNELS.SETTINGS_CLEAR_API_KEY, async () => {
    return credentialStorage.clearApiKey();
  });

  handleSecure(IPC_CHANNELS.SETTINGS_TEST_API_KEY, async (_event, apiKey?: string, model?: string) => {
    return aiService.testApiKey(apiKey, model);
  });

  // 3. Desktop Screen Capture
  handleSecure(IPC_CHANNELS.CAPTURE_GET_SOURCES, async () => {
    return captureService.getSources();
  });

  handleSecure(IPC_CHANNELS.CAPTURE_START, async (_event, sourceId: string) => {
    if (typeof sourceId !== 'string' || !sourceId.trim()) {
      throw new Error('Valid capture source ID required');
    }
    const settings = await settingsService.getSettings();
    return captureService.startCapture(sourceId, settings.captureIntervalSec);
  });

  handleSecure(IPC_CHANNELS.CAPTURE_PAUSE, async () => {
    return captureService.pauseCapture();
  });

  handleSecure(IPC_CHANNELS.CAPTURE_RESUME, async () => {
    return captureService.resumeCapture();
  });

  handleSecure(IPC_CHANNELS.CAPTURE_STOP, async () => {
    return captureService.stopCapture();
  });

  handleSecure(IPC_CHANNELS.CAPTURE_GET_STATE, async () => {
    return captureService.getState();
  });

  // Auto-Answer tracking state
  let lastAutoAnswerHash: string | null = null;
  let lastAutoEvaluationTime = 0;
  let isAutoEvaluating = false;

  // Wire capture service events to broadcast to overlay window
  const unsubState = captureService.subscribeStateChange((state) => {
    if (state.status === 'STOPPED') {
      lastAutoAnswerHash = null;
    }
    const win = windowManager.getOverlayWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC_CHANNELS.CAPTURE_STATE_CHANGED_EVENT, state);
    }
  });

  const unsubFrame = captureService.subscribeFrameSampled((frame) => {
    const win = windowManager.getOverlayWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC_CHANNELS.CAPTURE_FRAME_SAMPLED_EVENT, frame);
    }

    // Evaluate Auto-Answer if conditions met
    void (async () => {
      if (frame.isDuplicate || isAutoEvaluating || aiService.isBusy()) {
        return;
      }

      const now = Date.now();
      // Enforce at least 3500ms debounce between checks
      if (now - lastAutoEvaluationTime < 3500) {
        return;
      }

      // Fast in-memory check to prevent calling DPAPI / disk on every frame tick
      const cached = settingsService.getCachedSettings();
      if (!cached.autoAnswerEnabled) {
        return;
      }

      const settings = await settingsService.getSettings();
      if (!settings.hasStoredApiKey) {
        return;
      }

      const latest = captureService.getLatestFrame();
      if (!latest || !latest.base64 || latest.hash === lastAutoAnswerHash) {
        return;
      }

      isAutoEvaluating = true;
      lastAutoEvaluationTime = now;

      if (win && !win.isDestroyed()) {
        win.webContents.send(IPC_CHANNELS.AI_AUTO_SCAN_STATUS_EVENT, {
          scanning: true,
          statusText: translate(settings.language, 'scan_searching'),
          timestamp: Date.now(),
        });
      }

      try {
        const result = await aiService.detectAndAnswerAutoQuestion(latest.base64);
        if (result.detected && result.answer) {
          lastAutoAnswerHash = latest.hash;
          if (win && !win.isDestroyed()) {
            win.webContents.send(IPC_CHANNELS.AI_AUTO_ANSWER_EVENT, {
              answer: result.answer,
              durationMs: result.durationMs || 0,
              modelUsed: result.modelUsed || settings.geminiModel,
              timestamp: Date.now(),
            });
            win.webContents.send(IPC_CHANNELS.AI_AUTO_SCAN_STATUS_EVENT, {
              scanning: false,
              statusText: translate(settings.language, 'scan_answered'),
              timestamp: Date.now(),
            });
          }
        } else {
          if (win && !win.isDestroyed()) {
            win.webContents.send(IPC_CHANNELS.AI_AUTO_SCAN_STATUS_EVENT, {
              scanning: false,
              statusText: result.error
                ? translate(settings.language, 'scan_error', { e: result.error })
                : translate(settings.language, 'scan_none'),
              isError: Boolean(result.error),
              timestamp: Date.now(),
            });
          }
        }
      } catch (err) {
        logger.error('Auto answer evaluation error:', err);
        if (win && !win.isDestroyed()) {
          win.webContents.send(IPC_CHANNELS.AI_AUTO_SCAN_STATUS_EVENT, {
            scanning: false,
            statusText: translate(settings.language, 'scan_error', { e: err instanceof Error ? err.message : String(err) }),
            isError: true,
            timestamp: Date.now(),
          });
        }
      } finally {
        isAutoEvaluating = false;
      }
    })();
  });

  // 4. Gemini AI Request Pipeline
  handleSecure(IPC_CHANNELS.AI_ASK_QUESTION, async (_event, payload: AskQuestionPayload) => {
    if (!payload || typeof payload !== 'object' || typeof payload.question !== 'string') {
      throw new Error('Invalid question payload');
    }
    return aiService.askQuestion(payload);
  });

  handleSecure(IPC_CHANNELS.AI_CANCEL_QUESTION, async () => {
    return aiService.cancelActiveRequest();
  });

  // 5. Window Controls
  handleSecure(IPC_CHANNELS.WINDOW_SET_OPACITY, async (_event, opacity: number) => {
    if (typeof opacity !== 'number') {
      throw new Error('Opacity must be a number');
    }
    const success = windowManager.setOverlayOpacity(opacity);
    if (success) {
      await settingsService.updateSettings({ overlayOpacity: opacity });
    }
    return success;
  });

  handleSecure(IPC_CHANNELS.WINDOW_SET_ALWAYS_ON_TOP, async (_event, alwaysOnTop: boolean) => {
    if (typeof alwaysOnTop !== 'boolean') {
      throw new Error('alwaysOnTop must be a boolean');
    }
    const success = windowManager.setAlwaysOnTop(alwaysOnTop);
    if (success) {
      await settingsService.updateSettings({ alwaysOnTop });
    }
    return success;
  });

  handleSecure(IPC_CHANNELS.WINDOW_TOGGLE_OVERLAY, async () => {
    windowManager.toggleOverlay();
  });

  handleSecure(IPC_CHANNELS.WINDOW_HIDE_OVERLAY, async () => {
    windowManager.getOverlayWindow()?.hide();
  });

  handleSecure(IPC_CHANNELS.WINDOW_MINIMIZE_OVERLAY, async () => {
    windowManager.getOverlayWindow()?.minimize();
  });

  handleSecure(IPC_CHANNELS.WINDOW_OPEN_SETTINGS, async () => {
    windowManager.createSettingsWindow();
  });

  // Start: show the floating overlay with saved settings and close the settings window
  handleSecure(IPC_CHANNELS.WINDOW_START, async (event) => {
    const settings = await settingsService.getSettings();
    if (!settings.onboardingCompleted) await settingsService.setOnboardingCompleted(true);
    const overlay = windowManager.createOverlayWindow(settings.overlayOpacity, settings.alwaysOnTop);
    if (overlay.isMinimized()) overlay.restore();
    overlay.show();
    overlay.moveTop();
    BrowserWindow.fromWebContents(event.sender)?.close();
  });

  handleSecure(IPC_CHANNELS.WINDOW_OPEN_EXTERNAL, async (_event, url: string) => {
    return securityManager.openExternalSafely(url);
  });

  handleSecure(IPC_CHANNELS.WINDOW_EXPAND_FOR_PICKER, async () => {
    windowManager.expandForPicker();
  });

  handleSecure(IPC_CHANNELS.WINDOW_RESTORE_SIZE, async () => {
    windowManager.restoreOverlaySize();
  });

  handleSecure(IPC_CHANNELS.WINDOW_SET_SIZE, async (_event, payload: { width: number; height: number }) => {
    if (payload && typeof payload.width === 'number' && typeof payload.height === 'number') {
      windowManager.setOverlaySize(payload.width, payload.height);
    }
  });

  // 6. Application Auto-Updater
  handleSecure(IPC_CHANNELS.UPDATER_CHECK, async () => {
    return updaterService.checkForUpdates();
  });

  handleSecure(IPC_CHANNELS.UPDATER_DOWNLOAD, async () => {
    return updaterService.downloadUpdate();
  });

  handleSecure(IPC_CHANNELS.UPDATER_INSTALL, async () => {
    return updaterService.installUpdate();
  });

  handleSecure(IPC_CHANNELS.UPDATER_GET_STATUS, async () => {
    return updaterService.getStatus();
  });

  const unsubUpdater = updaterService.subscribe((info) => {
    const win = windowManager.getOverlayWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC_CHANNELS.UPDATER_STATUS_CHANGED_EVENT, info);
    }
  });

  // 7. AI-driven Mouse Control
  handleSecure(IPC_CHANNELS.MOUSE_MOVE_TO, async (_event, options: MouseMoveOptions) => {
    if (!options || typeof options !== 'object') {
      throw new Error('Invalid mouse move options');
    }
    return mouseControlService.moveTo(options);
  });

  handleSecure(IPC_CHANNELS.MOUSE_GET_POSITION, async () => {
    return mouseControlService.getPosition();
  });

  handleSecure(IPC_CHANNELS.AI_ANALYZE_FOR_CLICK, async (_event, autoClick: boolean = true) => {
    const frame = captureService.getLatestFrame();
    if (!frame || !frame.base64) {
      return { found: false, error: 'No screen frame available. Start screen capture first.' };
    }

    const analysis = await aiService.analyzeScreenForClick(frame.base64);
    if (!analysis.found || analysis.xNorm === undefined || analysis.yNorm === undefined) {
      return analysis;
    }

    const moveResult = await mouseControlService.moveTo({
      xNorm: analysis.xNorm,
      yNorm: analysis.yNorm,
      click: autoClick,
    });

    return {
      ...analysis,
      clickX: moveResult.x,
      clickY: moveResult.y,
    };
  });

  logger.info('Registered all validated IPC handlers');

  return () => {
    unsubState();
    unsubFrame();
    unsubUpdater();
    Object.values(IPC_CHANNELS).forEach((ch) => {
      ipcMain.removeHandler(ch);
    });
  };
}
