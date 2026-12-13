/**
 * Settings Service
 * Manages local user preferences and integrates with CredentialStorageService.
 * Keeps plain settings separate from encrypted credentials.
 */

import fs from 'fs';
import path from 'path';
import { AppSettings, PartialAppSettings } from '@shared/types';
import { DEFAULT_GEMINI_MODEL, DEFAULT_SETTINGS, isRetiredGeminiModel } from '@shared/constants';
import { isLang, Lang } from '@shared/i18n';
import { CredentialStorageService } from './credential-storage';
import { createLogger } from '@main/utils/logger';

const logger = createLogger('SettingsService');

export class SettingsService {
  private settingsFilePath: string;
  private credentialStorage: CredentialStorageService;
  private inMemorySettings: AppSettings;

  /** `firstRunLanguage` applies only to a fresh install; existing users keep Uzbek until they change it. */
  constructor(userDataDir: string, credentialStorage: CredentialStorageService, firstRunLanguage: Lang = 'uz') {
    this.settingsFilePath = path.join(userDataDir, 'settings.json');
    this.credentialStorage = credentialStorage;
    this.inMemorySettings = { ...DEFAULT_SETTINGS, language: firstRunLanguage };
    this.load();
  }

  /**
   * Loads settings from disk if available, applying defaults for missing keys.
   */
  private load(): void {
    try {
      if (fs.existsSync(this.settingsFilePath)) {
        const raw = fs.readFileSync(this.settingsFilePath, 'utf8');
        const parsed = JSON.parse(raw);
        this.inMemorySettings = {
          ...DEFAULT_SETTINGS,
          ...parsed,
        };
        if (!isLang(this.inMemorySettings.language)) {
          this.inMemorySettings.language = DEFAULT_SETTINGS.language;
        }
        if (isRetiredGeminiModel(this.inMemorySettings.geminiModel)) {
          logger.warn(
            `Saved model "${this.inMemorySettings.geminiModel}" is no longer available; switching to ${DEFAULT_GEMINI_MODEL}`
          );
          this.inMemorySettings.geminiModel = DEFAULT_GEMINI_MODEL;
          void this.persist();
        }
      }
    } catch (err) {
      logger.error('Failed to parse settings file, falling back to defaults:', err);
      this.inMemorySettings = { ...DEFAULT_SETTINGS };
    }
  }

  /**
   * Persists non-secret settings to JSON.
   */
  private async persist(): Promise<void> {
    try {
      const parentDir = path.dirname(this.settingsFilePath);
      if (!fs.existsSync(parentDir)) {
        fs.mkdirSync(parentDir, { recursive: true });
      }

      // Explicitly exclude credential properties from settings.json
      const { hasStoredApiKey, maskedApiKey, ...persistedSettings } = this.inMemorySettings;
      await fs.promises.writeFile(
        this.settingsFilePath,
        JSON.stringify(persistedSettings, null, 2),
        'utf8'
      );
    } catch (err) {
      logger.error('Failed to save settings to disk:', err);
    }
  }

  /**
   * Returns fast in-memory settings without asynchronous credential calls.
   */
  getCachedSettings(): AppSettings {
    return { ...this.inMemorySettings };
  }

  /**
   * Returns current settings merged with credential status.
   */
  async getSettings(): Promise<AppSettings> {
    const hasKey = await this.credentialStorage.hasApiKey();
    const maskedKey = await this.credentialStorage.getMaskedApiKey();

    return {
      ...this.inMemorySettings,
      hasStoredApiKey: hasKey,
      maskedApiKey: maskedKey || undefined,
    };
  }

  /**
   * Updates partial settings and persists.
   */
  async updateSettings(partial: PartialAppSettings): Promise<AppSettings> {
    this.inMemorySettings = {
      ...this.inMemorySettings,
      ...partial,
    };

    // Bounds checking
    if (this.inMemorySettings.overlayOpacity !== undefined) {
      this.inMemorySettings.overlayOpacity = Math.max(0.2, Math.min(1.0, this.inMemorySettings.overlayOpacity));
    }
    if (this.inMemorySettings.captureIntervalSec !== undefined) {
      this.inMemorySettings.captureIntervalSec = Math.max(1, Math.min(600, this.inMemorySettings.captureIntervalSec));
    }
    if (this.inMemorySettings.captureStartDelaySec !== undefined) {
      this.inMemorySettings.captureStartDelaySec = Math.max(0, Math.min(20, this.inMemorySettings.captureStartDelaySec));
    }

    await this.persist();
    return this.getSettings();
  }

  /**
   * Saves or clears onboarding state.
   */
  async setOnboardingCompleted(completed: boolean): Promise<boolean> {
    this.inMemorySettings.onboardingCompleted = completed;
    await this.persist();
    return true;
  }
}
