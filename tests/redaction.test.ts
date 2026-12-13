import { describe, it, expect } from 'vitest';
import { redactSensitiveInfo, maskApiKeyForDisplay } from '@shared/redaction';

describe('Redaction & Secret Scrubbing Utility', () => {
  it('should redact Google Gemini API keys in log strings', () => {
    const rawLog = 'Calling Gemini with key AIzaSyB1234567890abcdefghijKLMNOPQR_S and model gemini-2.5-flash';
    const redacted = redactSensitiveInfo(rawLog);

    expect(redacted).not.toContain('AIzaSyB1234567890abcdefghijKLMNOPQR_S');
    expect(redacted).toContain('[REDACTED_GEMINI_KEY]');
    expect(redacted).toContain('gemini-2.5-flash');
  });

  it('should redact Bearer authorization headers', () => {
    const rawLog = 'Header Authorization: Bearer ya29.a0AfH6SMDh_fake_secret_token_12345';
    const redacted = redactSensitiveInfo(rawLog);

    expect(redacted).not.toContain('ya29.a0AfH6SMDh_fake_secret_token_12345');
    expect(redacted).toContain('Bearer [REDACTED_TOKEN]');
  });

  it('should redact apiKey key-value properties in json or url query', () => {
    const jsonString = '{"apiKey": "secret123456", "status": "ok"}';
    const redacted = redactSensitiveInfo(jsonString);

    expect(redacted).not.toContain('secret123456');
    expect(redacted).toContain('"apiKey": "[REDACTED_SECRET]"');
  });

  it('should scrub credentials inside Error objects and stack traces', () => {
    const err = new Error('HTTP 401: Invalid API key AIzaSyD9876543210zyxwvutsrqponMLKJIHGF_E for project');
    const redacted = redactSensitiveInfo(err);

    expect(redacted).not.toContain('AIzaSyD9876543210zyxwvutsrqponMLKJIHGF_E');
    expect(redacted).toContain('[REDACTED_GEMINI_KEY]');
  });

  it('should mask API keys for safe display in UI settings', () => {
    expect(maskApiKeyForDisplay('AIzaSyB1234567890abcdefghijKLMNOPQR_S')).toBe('••••••••••••QR_S');
    expect(maskApiKeyForDisplay('short123')).toBe('••••••••');
    expect(maskApiKeyForDisplay('')).toBe('');
    expect(maskApiKeyForDisplay(null as any)).toBe('');
  });
});

describe('AQ. key redaction', () => {
  it('redacts the newer AQ. Google API key format', async () => {
    const { redactSensitiveInfo } = await import('@shared/redaction');
    const out = redactSensitiveInfo('key=AQ.FakeTestKey0000000000000000000000000000 failed');
    expect(out).not.toContain('FakeTestKey0000000000000000000000000000');
  });
});
