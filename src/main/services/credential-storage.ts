/**
 * Windows Credential Storage Service
 * Uses Windows DPAPI (CryptProtectData) via Electron's safeStorage API.
 * Keeps API keys encrypted at rest and never writes plaintext keys to disk or ordinary config files.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { maskApiKeyForDisplay } from '@shared/redaction';
import { createLogger } from '@main/utils/logger';

const logger = createLogger('CredentialStorage');

export interface ICredentialStorage {
  saveApiKey(apiKey: string): Promise<boolean>;
  getApiKey(): Promise<string | null>;
  hasApiKey(): Promise<boolean>;
  clearApiKey(): Promise<boolean>;
  getMaskedApiKey(): Promise<string | null>;
}

export class CredentialStorageService implements ICredentialStorage {
  private filePath: string;
  private safeStorage: typeof import('electron').safeStorage | null = null;
  private isTestMode: boolean;
  private embeddedApiKey: string;

  constructor(
    storageDir: string,
    safeStorageOverride?: typeof import('electron').safeStorage,
    isTestMode = false,
    embeddedApiKey = ''
  ) {
    this.filePath = path.join(storageDir, 'credentials.enc');
    this.isTestMode = isTestMode;
    // Build-time fallback key (see vite.main.config.ts); a key saved by the user always wins
    this.embeddedApiKey = embeddedApiKey.trim();

    if (safeStorageOverride) {
      this.safeStorage = safeStorageOverride;
    } else {
      try {
        // Attempt to load electron safeStorage if running in Electron environment
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const electron = require('electron');
        if (electron && electron.safeStorage) {
          this.safeStorage = electron.safeStorage;
        }
      } catch {
        this.safeStorage = null;
      }
    }
  }

  /**
   * Encrypts and stores the Google Gemini API key using Windows DPAPI.
   */
  async saveApiKey(apiKey: string): Promise<boolean> {
    const trimmed = (apiKey || '').trim();
    if (!trimmed) {
      throw new Error('API key cannot be empty');
    }

    try {
      const parentDir = path.dirname(this.filePath);
      if (!fs.existsSync(parentDir)) {
        fs.mkdirSync(parentDir, { recursive: true });
      }

      let encryptedBuffer: Buffer;

      if (this.safeStorage && this.safeStorage.isEncryptionAvailable() && !this.isTestMode) {
        // Windows DPAPI via Electron
        encryptedBuffer = this.safeStorage.encryptString(trimmed);
      } else {
        // Fallback for test runner or when safeStorage is unavailable
        encryptedBuffer = this.fallbackEncrypt(trimmed);
      }

      await fs.promises.writeFile(this.filePath, encryptedBuffer);
      logger.info('Gemini API key successfully encrypted and stored using Windows security mechanism.');
      return true;
    } catch (err) {
      logger.error('Failed to encrypt and save API key:', err);
      throw new Error('Failed to securely store credential in Windows storage');
    }
  }

  /**
   * Returns the user's stored key, falling back to the key embedded at build time.
   */
  async getApiKey(): Promise<string | null> {
    const stored = await this.getStoredApiKey();
    return stored || this.embeddedApiKey || null;
  }

  /**
   * Whether this build ships with an embedded API key.
   */
  hasEmbeddedApiKey(): boolean {
    return this.embeddedApiKey.length > 0;
  }

  /**
   * Retrieves and decrypts the stored Google Gemini API key.
   */
  private async getStoredApiKey(): Promise<string | null> {
    if (!fs.existsSync(this.filePath)) {
      return null;
    }

    try {
      const encryptedBuffer = await fs.promises.readFile(this.filePath);
      if (!encryptedBuffer || encryptedBuffer.length === 0) {
        return null;
      }

      if (this.safeStorage && this.safeStorage.isEncryptionAvailable() && !this.isTestMode) {
        // Windows DPAPI decryption
        return this.safeStorage.decryptString(encryptedBuffer);
      } else {
        return this.fallbackDecrypt(encryptedBuffer);
      }
    } catch (err) {
      logger.error('Failed to decrypt stored API key:', err);
      return null;
    }
  }

  /**
   * Checks whether an encrypted API key exists.
   */
  async hasApiKey(): Promise<boolean> {
    const key = await this.getApiKey();
    return Boolean(key && key.trim().length > 0);
  }

  /**
   * Clears the stored encrypted credential.
   */
  async clearApiKey(): Promise<boolean> {
    try {
      if (fs.existsSync(this.filePath)) {
        await fs.promises.unlink(this.filePath);
      }
      logger.info('Stored API key has been cleared.');
      return true;
    } catch (err) {
      logger.error('Failed to remove stored credentials:', err);
      return false;
    }
  }

  /**
   * Returns a masked preview of the API key for UI settings display.
   */
  async getMaskedApiKey(): Promise<string | null> {
    const key = await this.getApiKey();
    if (!key) return null;
    return maskApiKeyForDisplay(key);
  }

  /**
   * Deterministic fallback encryption for non-Electron test execution
   */
  private fallbackEncrypt(plainText: string): Buffer {
    const algorithm = 'aes-256-gcm';
    const key = crypto.scryptSync('answerify-test-salt-fallback', 'salt', 32);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(algorithm, key, iv);
    const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    // Format: IV(12) + TAG(16) + ENCRYPTED
    return Buffer.concat([iv, tag, encrypted]);
  }

  private fallbackDecrypt(buffer: Buffer): string {
    const algorithm = 'aes-256-gcm';
    const key = crypto.scryptSync('answerify-test-salt-fallback', 'salt', 32);
    const iv = buffer.subarray(0, 12);
    const tag = buffer.subarray(12, 28);
    const encrypted = buffer.subarray(28);

    const decipher = crypto.createDecipheriv(algorithm, key, iv);
    decipher.setAuthTag(tag);
    return decipher.update(encrypted) + decipher.final('utf8');
  }
}
