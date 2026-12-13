import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { CredentialStorageService } from '@main/services/credential-storage';
import { SettingsService } from '@main/services/settings-service';
import { DEFAULT_SETTINGS } from '@shared/constants';

describe('Settings & Credential Storage Services', () => {
  let tempDir: string;
  let credentialStorage: CredentialStorageService;
  let settingsService: SettingsService;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'answerify-test-'));
    credentialStorage = new CredentialStorageService(tempDir, undefined, true);
    settingsService = new SettingsService(tempDir, credentialStorage);
  });

  afterEach(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  });

  describe('Interface language', () => {
    it('uses the Windows language on a fresh install', async () => {
      const fresh = new SettingsService(tempDir, credentialStorage, 'ru');
      expect((await fresh.getSettings()).language).toBe('ru');
    });

    it('keeps Uzbek for existing users whose settings predate the language option', async () => {
      fs.writeFileSync(path.join(tempDir, 'settings.json'), JSON.stringify({ captureIntervalSec: 5 }));
      const existing = new SettingsService(tempDir, credentialStorage, 'en');
      expect((await existing.getSettings()).language).toBe('uz');
    });

    it('remembers the chosen language', async () => {
      await settingsService.updateSettings({ language: 'en' });
      const reloaded = new SettingsService(tempDir, credentialStorage, 'ru');
      expect((await reloaded.getSettings()).language).toBe('en');
    });
  });

  describe('Credential Storage', () => {
    it('should encrypt, save, and decrypt API keys without storing plaintext', async () => {
      const apiKey = 'AIzaSyTestKey_1234567890abcdefghijklmnopqrstuvwxyz';
      await credentialStorage.saveApiKey(apiKey);

      // Verify file exists
      const credPath = path.join(tempDir, 'credentials.enc');
      expect(fs.existsSync(credPath)).toBe(true);

      // Verify stored file is NOT raw plaintext
      const rawEncrypted = fs.readFileSync(credPath, 'utf8');
      expect(rawEncrypted).not.toContain(apiKey);

      // Decrypt and verify
      const decrypted = await credentialStorage.getApiKey();
      expect(decrypted).toBe(apiKey);
      expect(await credentialStorage.hasApiKey()).toBe(true);
    });

    it('should reject empty or whitespace API keys', async () => {
      await expect(credentialStorage.saveApiKey('')).rejects.toThrow();
      await expect(credentialStorage.saveApiKey('   ')).rejects.toThrow();
    });

    it('should clear stored credentials on request', async () => {
      await credentialStorage.saveApiKey('AIzaSyValidKey_12345');
      expect(await credentialStorage.hasApiKey()).toBe(true);

      await credentialStorage.clearApiKey();
      expect(await credentialStorage.hasApiKey()).toBe(false);
      expect(await credentialStorage.getApiKey()).toBeNull();
    });
  });

  describe('Settings Service', () => {
    it('should initialize with default settings', async () => {
      const s = await settingsService.getSettings();
      expect(s.geminiModel).toBe(DEFAULT_SETTINGS.geminiModel);
      expect(s.captureIntervalSec).toBe(3);
      expect(s.alwaysOnTop).toBe(true);
      expect(s.onboardingCompleted).toBe(false);
      expect(s.hasStoredApiKey).toBe(false);
      expect(s.autoAnswerEnabled).toBe(true);
    });

    it('should allow toggling autoAnswerEnabled setting', async () => {
      await settingsService.updateSettings({ autoAnswerEnabled: false });
      expect((await settingsService.getSettings()).autoAnswerEnabled).toBe(false);

      await settingsService.updateSettings({ autoAnswerEnabled: true });
      expect((await settingsService.getSettings()).autoAnswerEnabled).toBe(true);
    });

    it('should enforce bounds on opacity, interval, and start delay', async () => {
      await settingsService.updateSettings({
        overlayOpacity: 1.5, // > 1.0
        captureIntervalSec: 750, // > 600 (10 min)
        captureStartDelaySec: 45, // > 20
      });

      const s = await settingsService.getSettings();
      expect(s.overlayOpacity).toBe(1.0);
      expect(s.captureIntervalSec).toBe(600);
      expect(s.captureStartDelaySec).toBe(20);

      await settingsService.updateSettings({
        captureStartDelaySec: -5, // < 0
      });
      expect((await settingsService.getSettings()).captureStartDelaySec).toBe(0);
    });

    it('should persist settings to settings.json without secret credentials', async () => {
      await credentialStorage.saveApiKey('AIzaSySecretApiKey_9999');
      await settingsService.updateSettings({
        geminiModel: 'gemini-2.5-pro',
        captureIntervalSec: 5,
      });

      const settingsFile = path.join(tempDir, 'settings.json');
      expect(fs.existsSync(settingsFile)).toBe(true);

      const content = fs.readFileSync(settingsFile, 'utf8');
      expect(content).toContain('gemini-2.5-pro');
      expect(content).not.toContain('AIzaSySecretApiKey_9999');
      expect(content).not.toContain('hasStoredApiKey');
    });

    it('should toggle onboarding completion', async () => {
      expect((await settingsService.getSettings()).onboardingCompleted).toBe(false);
      await settingsService.setOnboardingCompleted(true);
      expect((await settingsService.getSettings()).onboardingCompleted).toBe(true);
    });
  });
});

describe('Embedded API key fallback', () => {
  it('uses the build-time key when no key is stored, and prefers a stored key', async () => {
    
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'answerify-embedded-'));
    const storage = new CredentialStorageService(dir, undefined, true, 'AIzaEmbeddedTestKey123');

    expect(storage.hasEmbeddedApiKey()).toBe(true);
    expect(await storage.hasApiKey()).toBe(true);
    expect(await storage.getApiKey()).toBe('AIzaEmbeddedTestKey123');

    await storage.saveApiKey('AIzaUserSavedKey456');
    expect(await storage.getApiKey()).toBe('AIzaUserSavedKey456');

    await storage.clearApiKey();
    expect(await storage.getApiKey()).toBe('AIzaEmbeddedTestKey123');
  });

  it('reports no key when nothing is stored or embedded', async () => {
    
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'answerify-embedded-'));
    const storage = new CredentialStorageService(dir, undefined, true);
    expect(storage.hasEmbeddedApiKey()).toBe(false);
    expect(await storage.hasApiKey()).toBe(false);
  });
});
