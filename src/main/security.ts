/**
 * Electron Security Enforcement Module
 * Implements official Electron Security Checklist:
 * - IPC sender validation
 * - Navigation restrictions
 * - Window creation guards
 * - Safe external link handler
 * - Permission request denial
 */

import { BrowserWindow, IpcMainInvokeEvent, shell } from 'electron';
import { createLogger } from './utils/logger';

const logger = createLogger('Security');

export class SecurityManager {
  private allowedOrigins: Set<string> = new Set();

  constructor(isDev: boolean) {
    if (isDev) {
      this.allowedOrigins.add('http://localhost:5173');
      this.allowedOrigins.add('http://127.0.0.1:5173');
    }
  }

  /**
   * Validates that an incoming IPC message originates from our trusted local renderer frame.
   */
  validateSender(event: IpcMainInvokeEvent): boolean {
    const frame = event.senderFrame;
    if (!frame) {
      logger.warn('Rejected IPC message: missing senderFrame');
      return false;
    }

    const frameUrl = frame.url;
    if (!frameUrl) {
      logger.warn('Rejected IPC message: empty senderFrame URL');
      return false;
    }

    try {
      const parsed = new URL(frameUrl);

      // In production, renderer must be loaded from local files inside app dist
      if (parsed.protocol === 'file:') {
        const normalized = parsed.pathname.toLowerCase().replace(/\\/g, '/');
        if (normalized.includes('dist/renderer/index.html') || normalized.endsWith('.html')) {
          return true;
        }
      }

      // In development, renderer is served from local Vite server
      if (this.allowedOrigins.has(parsed.origin)) {
        return true;
      }
    } catch (err) {
      logger.warn(`Failed to parse senderFrame URL "${frameUrl}":`, err);
    }

    logger.warn(`Unauthorized IPC sender blocked from URL: ${frameUrl}`);
    return false;
  }

  /**
   * Enforces security constraints on newly created BrowserWindow instances.
   */
  applyWindowSecurity(win: BrowserWindow): void {
    // 1. Prevent navigation away from the local app
    win.webContents.on('will-navigate', (event, navigationUrl) => {
      try {
        const parsed = new URL(navigationUrl);
        if (parsed.protocol === 'file:') return;
        if (this.allowedOrigins.has(parsed.origin)) return;
      } catch {
        // Fall through to block
      }

      event.preventDefault();
      logger.warn(`Blocked in-app navigation to: ${navigationUrl}`);
      this.openExternalSafely(navigationUrl);
    });

    // 2. Deny opening child windows or popups, redirect to default browser if safe
    win.webContents.setWindowOpenHandler(({ url }) => {
      logger.info(`Blocked child window open for: ${url}`);
      this.openExternalSafely(url);
      return { action: 'deny' };
    });

    // 3. Block unauthorized web permission requests (mic, geo, notifications, etc.)
    win.webContents.session.setPermissionRequestHandler((webContents, permission, callback) => {
      logger.warn(`Denied web permission request for "${permission}"`);
      callback(false);
    });
  }

  /**
   * Opens external URLs safely in user's default browser after strict protocol validation.
   */
  openExternalSafely(url: string): boolean {
    if (!url || typeof url !== 'string') {
      return false;
    }

    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        void shell.openExternal(url);
        return true;
      }
      logger.warn(`Refused to open external URL with unsafe protocol: ${parsed.protocol}`);
      return false;
    } catch {
      logger.warn(`Invalid URL provided to openExternal: ${url}`);
      return false;
    }
  }
}
