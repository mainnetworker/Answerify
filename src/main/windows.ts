/**
 * Window Management Module
 * Creates and coordinates the floating answer overlay, settings, and onboarding windows.
 */

import { BrowserWindow, screen } from 'electron';
import path from 'path';
import { OVERLAY_CONSTRAINTS } from '@shared/constants';
import { SecurityManager } from './security';
import { createLogger } from './utils/logger';

const logger = createLogger('WindowManager');

export class WindowManager {
  private overlayWindow: BrowserWindow | null = null;
  private settingsWindow: BrowserWindow | null = null;
  private onboardingWindow: BrowserWindow | null = null;
  private prePickerBounds: { x: number; y: number; width: number; height: number } | null = null;
  private preloadPath: string;
  private rendererUrl: string;
  private isDev: boolean;
  private securityManager: SecurityManager;
  private iconPath: string;

  constructor(
    preloadPath: string,
    rendererUrl: string,
    isDev: boolean,
    securityManager: SecurityManager,
    iconPath: string
  ) {
    this.preloadPath = preloadPath;
    this.rendererUrl = rendererUrl;
    this.isDev = isDev;
    this.securityManager = securityManager;
    this.iconPath = iconPath;
  }

  private loadWindowView(win: BrowserWindow, hash: string): void {
    win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
      logger.error(`[Renderer:${hash}] did-fail-load: ${errorCode} - ${errorDescription} (${validatedURL})`);
    });
    // Recover from renderer crashes/hangs instead of leaving an invisible, frozen window
    win.webContents.on('render-process-gone', (_event, details) => {
      logger.error(`[Renderer:${hash}] render process gone: ${details.reason} (exit ${details.exitCode})`);
      if (details.reason !== 'clean-exit' && !win.isDestroyed()) {
        win.webContents.reload();
      }
    });
    win.on('unresponsive', () => {
      logger.warn(`[Renderer:${hash}] window became unresponsive; reloading`);
      if (!win.isDestroyed()) {
        // render-process-gone above reloads the page after the crash
        win.webContents.forcefullyCrashRenderer();
      }
    });
    win.webContents.on('console-message', (_event, _level, message, line, sourceId) => {
      logger.info(`[Renderer:${hash}] ${message} (${sourceId}:${line})`);
    });

    if (this.rendererUrl.startsWith('http://') || this.rendererUrl.startsWith('https://')) {
      void win.loadURL(`${this.rendererUrl}#${hash}`);
    } else {
      void win.loadFile(this.rendererUrl, { hash });
    }
  }

  /**
   * Creates or returns the compact floating overlay window.
   */
  createOverlayWindow(initialOpacity = 0.95, alwaysOnTop = true): BrowserWindow {
    if (this.overlayWindow && !this.overlayWindow.isDestroyed()) {
      this.overlayWindow.show();
      this.overlayWindow.focus();
      return this.overlayWindow;
    }

    const primaryDisplay = screen.getPrimaryDisplay();
    const { width: screenWidth, height: screenHeight } = primaryDisplay.workAreaSize;

    // Position in bottom-right corner by default with padding
    const width = OVERLAY_CONSTRAINTS.defaultWidth;
    const height = OVERLAY_CONSTRAINTS.defaultHeight;
    const x = Math.max(0, screenWidth - width - 30);
    const y = Math.max(0, screenHeight - height - 40);

    const win = new BrowserWindow({
      width,
      height,
      minWidth: OVERLAY_CONSTRAINTS.minWidth,
      minHeight: OVERLAY_CONSTRAINTS.minHeight,
      maxWidth: OVERLAY_CONSTRAINTS.maxWidth,
      maxHeight: OVERLAY_CONSTRAINTS.maxHeight,
      x,
      y,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      alwaysOnTop,
      resizable: true,
      hasShadow: true,
      skipTaskbar: false,
      title: 'Answerify',
      icon: this.iconPath,
      opacity: Math.max(0.2, Math.min(1.0, initialOpacity)),
      webPreferences: {
        preload: this.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
      },
    });

    // Enforce top-level z-order above normal windows
    if (alwaysOnTop) {
      try {
        win.setAlwaysOnTop(true, 'screen-saver', 1);
        win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
        win.moveTop();
      } catch (err) {
        logger.warn('Failed to set always-on-top:', err);
      }
    }

    this.securityManager.applyWindowSecurity(win);

    this.loadWindowView(win, 'overlay');

    win.show();
    win.focus();
    win.moveTop();

    win.on('closed', () => {
      this.overlayWindow = null;
    });

    this.overlayWindow = win;
    return win;
  }

  /**
   * Opens or focuses the settings window.
   */
  createSettingsWindow(): BrowserWindow {
    if (this.settingsWindow && !this.settingsWindow.isDestroyed()) {
      if (this.settingsWindow.isMinimized()) this.settingsWindow.restore();
      this.settingsWindow.show();
      this.settingsWindow.focus();
      return this.settingsWindow;
    }

    const win = new BrowserWindow({
      width: 880,
      height: 720,
      minWidth: 680,
      minHeight: 520,
      center: true,
      show: true,
      resizable: true,
      frame: true,
      title: 'Answerify — Windows AI Assistant',
      icon: this.iconPath,
      backgroundColor: '#0b101c',
      autoHideMenuBar: true,
      webPreferences: {
        preload: this.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
      },
    });

    this.securityManager.applyWindowSecurity(win);

    this.loadWindowView(win, 'settings');

    win.on('closed', () => {
      this.settingsWindow = null;
    });

    this.settingsWindow = win;
    win.show();
    win.focus();
    return win;
  }

  /**
   * Opens the onboarding walkthrough window.
   */
  createOnboardingWindow(): BrowserWindow {
    if (this.onboardingWindow && !this.onboardingWindow.isDestroyed()) {
      this.onboardingWindow.show();
      this.onboardingWindow.focus();
      return this.onboardingWindow;
    }

    const win = new BrowserWindow({
      width: 620,
      height: 580,
      minWidth: 500,
      minHeight: 450,
      frame: true,
      title: 'Answerify - Welcome',
      icon: this.iconPath,
      backgroundColor: '#0b101c',
      autoHideMenuBar: true,
      webPreferences: {
        preload: this.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
      },
    });

    this.securityManager.applyWindowSecurity(win);

    this.loadWindowView(win, 'onboarding');

    win.on('closed', () => {
      this.onboardingWindow = null;
    });

    this.onboardingWindow = win;
    return win;
  }

  getOverlayWindow(): BrowserWindow | null {
    return this.overlayWindow;
  }

  toggleOverlay(): void {
    if (!this.overlayWindow || this.overlayWindow.isDestroyed()) {
      this.createOverlayWindow();
      return;
    }

    if (this.overlayWindow.isVisible()) {
      if (this.overlayWindow.isFocused()) {
        this.overlayWindow.hide();
      } else {
        this.overlayWindow.focus();
        this.overlayWindow.moveTop();
      }
    } else {
      this.overlayWindow.show();
      this.overlayWindow.focus();
      this.overlayWindow.moveTop();
    }
  }

  setOverlayOpacity(opacity: number): boolean {
    if (this.overlayWindow && !this.overlayWindow.isDestroyed()) {
      this.overlayWindow.setOpacity(Math.max(0.2, Math.min(1.0, opacity)));
      return true;
    }
    return false;
  }

  setAlwaysOnTop(val: boolean): boolean {
    if (this.overlayWindow && !this.overlayWindow.isDestroyed()) {
      if (val) {
        this.overlayWindow.setAlwaysOnTop(true, 'screen-saver', 1);
        this.overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
        this.overlayWindow.moveTop();
      } else {
        this.overlayWindow.setAlwaysOnTop(false);
      }
      return true;
    }
    return false;
  }

  /**
   * Expands the overlay window into a centered modal dialog when choosing a screen capture source.
   */
  expandForPicker(): void {
    if (this.overlayWindow && !this.overlayWindow.isDestroyed()) {
      this.prePickerBounds = this.overlayWindow.getBounds();
      const primaryDisplay = screen.getPrimaryDisplay();
      const { width: screenWidth, height: screenHeight } = primaryDisplay.workAreaSize;
      const width = 640;
      const height = 520;
      const x = Math.max(0, Math.floor((screenWidth - width) / 2));
      const y = Math.max(0, Math.floor((screenHeight - height) / 2));
      this.overlayWindow.setBounds({ width, height, x, y }, true);
      this.overlayWindow.moveTop();
    }
  }

  /**
   * Restores overlay to compact floating bottom-right dimensions after source is selected.
   */
  restoreOverlaySize(): void {
    if (this.overlayWindow && !this.overlayWindow.isDestroyed()) {
      if (this.prePickerBounds) {
        this.overlayWindow.setBounds(this.prePickerBounds, true);
        this.prePickerBounds = null;
      } else {
        const primaryDisplay = screen.getPrimaryDisplay();
        const { width: screenWidth, height: screenHeight } = primaryDisplay.workAreaSize;
        const width = OVERLAY_CONSTRAINTS.defaultWidth;
        const height = OVERLAY_CONSTRAINTS.defaultHeight;
        const x = Math.max(0, screenWidth - width - 30);
        const y = Math.max(0, screenHeight - height - 40);
        this.overlayWindow.setBounds({ width, height, x, y }, true);
      }
      this.overlayWindow.moveTop();
    }
  }

  /**
   * Dynamically adjusts overlay width and height while keeping it onscreen.
   */
  setOverlaySize(width: number, height: number): void {
    if (this.overlayWindow && !this.overlayWindow.isDestroyed()) {
      const primaryDisplay = screen.getDisplayMatching(this.overlayWindow.getBounds());
      const { height: screenHeight, y: screenY } = primaryDisplay.workArea;
      const bounds = this.overlayWindow.getBounds();
      const targetWidth = Math.max(OVERLAY_CONSTRAINTS.minWidth, Math.min(OVERLAY_CONSTRAINTS.maxWidth, width));
      const targetHeight = Math.max(OVERLAY_CONSTRAINTS.minHeight, Math.min(OVERLAY_CONSTRAINTS.maxHeight, height));

      let targetY = bounds.y;
      if (targetY + targetHeight > screenY + screenHeight) {
        targetY = Math.max(screenY, screenY + screenHeight - targetHeight - 20);
      }

      this.overlayWindow.setBounds({
        x: bounds.x,
        y: targetY,
        width: targetWidth,
        height: targetHeight,
      }, true);
    }
  }

  destroyAllWindows(): void {
    if (this.overlayWindow && !this.overlayWindow.isDestroyed()) {
      this.overlayWindow.close();
    }
    if (this.settingsWindow && !this.settingsWindow.isDestroyed()) {
      this.settingsWindow.close();
    }
    if (this.onboardingWindow && !this.onboardingWindow.isDestroyed()) {
      this.onboardingWindow.close();
    }
  }
}
