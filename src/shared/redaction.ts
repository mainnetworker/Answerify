/**
 * Redaction utility to scrub API keys, tokens, and credentials from all logs and messages.
 */

// Matches Google API keys: classic "AIzaSy..." and the newer "AQ." format (AI Studio / Cloud Console)
const GEMINI_API_KEY_REGEX = /\b(?:AIzaSy[A-Za-z0-9_-]{28,45}|AQ\.[A-Za-z0-9_-]{30,})/g;

// Generic Bearer tokens
const BEARER_TOKEN_REGEX = /Bearer\s+([A-Za-z0-9._~+/-]+=*)/gi;

// Key-value pairs in URLs or JSON or logs
const KEY_VALUE_SECRET_REGEX = /("?(?:apiKey|api_key|secret|password|credential|token)"?\s*[:=]\s*["']?)([^"'\s&,]{6,})(["']?)/gi;

/**
 * Scans an input string or error message and redacts any recognized secrets or API keys.
 */
export function redactSensitiveInfo(input: unknown): string {
  if (input === null || input === undefined) {
    return '';
  }

  let text: string;
  if (typeof input === 'string') {
    text = input;
  } else if (input instanceof Error) {
    text = `${input.name}: ${input.message}${input.stack ? '\n' + input.stack : ''}`;
  } else {
    try {
      text = JSON.stringify(input);
    } catch {
      text = String(input);
    }
  }

  // 1. Redact specific Google Gemini API key format
  text = text.replace(GEMINI_API_KEY_REGEX, '[REDACTED_GEMINI_KEY]');

  // 2. Redact Bearer tokens
  text = text.replace(BEARER_TOKEN_REGEX, 'Bearer [REDACTED_TOKEN]');

  // 3. Redact key-value secrets
  text = text.replace(KEY_VALUE_SECRET_REGEX, '$1[REDACTED_SECRET]$3');

  return text;
}

/**
 * Returns a safe, masked representation of an API key for UI display (e.g., ••••••••abcd)
 */
export function maskApiKeyForDisplay(apiKey: string | null | undefined): string {
  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim().length === 0) {
    return '';
  }
  const trimmed = apiKey.trim();
  if (trimmed.length <= 8) {
    return '••••••••';
  }
  const lastFour = trimmed.slice(-4);
  return `${'•'.repeat(Math.min(trimmed.length - 4, 12))}${lastFour}`;
}
