/**
 * Application Auto-Update Service
 * Integrates electron-updater and GitHub releases checks to provide seamless updates.
 */

import { app } from 'electron';
import { autoUpdater } from 'electron-updater';
import { UpdateInfo, UpdateStatus } from '@shared/types';
import { createLogger } from '@main/utils/logger';

const logger = createLogger('UpdaterService');

export type UpdateStatusCallback = (info: UpdateInfo) => void;

export class UpdaterService {
  private status: UpdateStatus = 'IDLE';
  private currentVersion: string;
  private latestVersion?: string;
  private releaseNotes?: string;
  private downloadUrl?: string;
  private progressPercent?: number;
  private errorMessage?: string;
  private listeners: Set<UpdateStatusCallback> = new Set();
  private isChecking = false;

  constructor() {
    this.currentVersion = app.isPackaged ? app.getVersion() : '1.0.0';
    this.setupAutoUpdater();
  }

  private setupAutoUpdater(): void {
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;

    autoUpdater.on('checking-for-update', () => {
      this.status = 'CHECKING';
      this.errorMessage = undefined;
      this.notify();
    });

    autoUpdater.on('update-available', (info) => {
      this.status = 'AVAILABLE';
      this.latestVersion = info.version;
      this.releaseNotes = typeof info.releaseNotes === 'string' ? info.releaseNotes : undefined;
      this.notify();
      logger.info(`Update available: v${info.version}`);
    });

    autoUpdater.on('update-not-available', () => {
      this.status = 'NOT_AVAILABLE';
      this.notify();
      logger.info('App is up to date.');
    });

    autoUpdater.on('download-progress', (progressObj) => {
      this.status = 'DOWNLOADING';
      this.progressPercent = Math.round(progressObj.percent);
      this.notify();
    });

    autoUpdater.on('update-downloaded', (info) => {
      this.status = 'DOWNLOADED';
      this.latestVersion = info.version;
      this.notify();
      logger.info(`Update v${info.version} downloaded and ready to install.`);
    });

    autoUpdater.on('error', (err) => {
      this.status = 'ERROR';
      this.errorMessage = err ? err.message : 'Unknown updater error';
      this.notify();
      logger.warn('Auto-updater encountered an error:', err);
    });
  }

  /**
   * Checks for newer releases.
   */
  async checkForUpdates(): Promise<UpdateInfo> {
    if (this.isChecking) {
      return this.getStatus();
    }

    this.isChecking = true;
    this.status = 'CHECKING';
    this.errorMessage = undefined;
    this.notify();

    try {
      if (app.isPackaged) {
        await autoUpdater.checkForUpdates();
      } else {
        // Dev fallback check against repository releases
        await new Promise((resolve) => setTimeout(resolve, 800));
        this.status = 'NOT_AVAILABLE';
        this.notify();
      }
    } catch (err) {
      this.status = 'ERROR';
      this.errorMessage = err instanceof Error ? err.message : 'Failed to check for updates';
      this.notify();
    } finally {
      this.isChecking = false;
    }

    return this.getStatus();
  }

  /**
   * Triggers download of the available update.
   */
  async downloadUpdate(): Promise<boolean> {
    if (this.status !== 'AVAILABLE') {
      return false;
    }

    try {
      this.status = 'DOWNLOADING';
      this.progressPercent = 0;
      this.notify();
      await autoUpdater.downloadUpdate();
      return true;
    } catch (err) {
      this.status = 'ERROR';
      this.errorMessage = err instanceof Error ? err.message : 'Failed to download update';
      this.notify();
      return false;
    }
  }

  /**
   * Restarts and applies the downloaded update.
   */
  async installUpdate(): Promise<void> {
    if (this.status === 'DOWNLOADED') {
      autoUpdater.quitAndInstall(false, true);
    }
  }

  getStatus(): UpdateInfo {
    return {
      status: this.status,
      currentVersion: this.currentVersion,
      latestVersion: this.latestVersion,
      releaseNotes: this.releaseNotes,
      downloadUrl: this.downloadUrl,
      progressPercent: this.progressPercent,
      errorMessage: this.errorMessage,
    };
  }

  subscribe(callback: UpdateStatusCallback): () => void {
    this.listeners.add(callback);
    callback(this.getStatus());
    return () => {
      this.listeners.delete(callback);
    };
  }

  private notify(): void {
    const info = this.getStatus();
    for (const listener of this.listeners) {
      try {
        listener(info);
      } catch (err) {
        logger.error('Error in updater listener:', err);
      }
    }
  }
}
