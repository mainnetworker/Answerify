import { describe, it, expect, beforeEach } from 'vitest';
import { AIService, getThinkingConfig } from '@main/services/ai-service';
import { CredentialStorageService } from '@main/services/credential-storage';
import { CaptureService } from '@main/services/capture-service';
import { SettingsService } from '@main/services/settings-service';

describe('AI Service Error Handling and Validation', () => {
  let aiService: AIService;

  beforeEach(() => {
    const credMock = {} as CredentialStorageService;
    const capMock = {} as CaptureService;
    const setMock = {} as SettingsService;
    aiService = new AIService(credMock, capMock, setMock);
  });

  describe('categorizeError', () => {
    it('should categorize 401 / 403 / API key errors as API_KEY_INVALID', () => {
      const err1 = new Error('API_KEY_INVALID: The provided API key is expired or invalid');
      const cat1 = aiService.categorizeError(err1);
      expect(cat1.code).toBe('API_KEY_INVALID');
      expect(cat1.retryable).toBe(false);

      const err2 = new Error('HTTP status 403: Forbidden - Unauthenticated request');
      const cat2 = aiService.categorizeError(err2);
      expect(cat2.code).toBe('API_KEY_INVALID');
    });

    it('should categorize 429 / resource exhausted as QUOTA_EXHAUSTED', () => {
      const err = new Error('429 Too Many Requests: RESOURCE_EXHAUSTED - Quota exceeded for quota metric');
      const cat = aiService.categorizeError(err);
      expect(cat.code).toBe('QUOTA_EXHAUSTED');
      expect(cat.retryable).toBe(true);
    });

    it('should categorize network/socket errors as NETWORK_ERROR', () => {
      const err1 = new Error('Fetch failed: ENOTFOUND generativelanguage.googleapis.com');
      const cat1 = aiService.categorizeError(err1);
      expect(cat1.code).toBe('NETWORK_ERROR');
      expect(cat1.retryable).toBe(true);

      const err2 = new Error('Connection timed out after 30000ms (ETIMEDOUT)');
      const cat2 = aiService.categorizeError(err2);
      expect(cat2.code).toBe('NETWORK_ERROR');
    });

    it('should categorize unknown models as MODEL_NOT_FOUND', () => {
      const err = new Error('Model "gemini-nonexistent" not found');
      const cat = aiService.categorizeError(err);
      expect(cat.code).toBe('MODEL_NOT_FOUND');
      expect(cat.retryable).toBe(false);
    });
  });

  describe('askQuestion Validation', () => {
    it('should reject empty or whitespace questions immediately', async () => {
      const res1 = await aiService.askQuestion({ question: '', includeScreenshot: false });
      expect(res1.success).toBe(false);
      expect(res1.error?.message).toBe("Savol bo'sh bo'lmasligi kerak."); // Uzbek when no language is set

      const res2 = await aiService.askQuestion({ question: '   ', includeScreenshot: false });
      expect(res2.success).toBe(false);
    });
  });

  describe('Auto-Answer Question Detection', () => {
    it('should reject empty or missing base64 frame', async () => {
      const res1 = await aiService.detectAndAnswerAutoQuestion('');
      expect(res1.detected).toBe(false);

      const res2 = await aiService.detectAndAnswerAutoQuestion('   ');
      expect(res2.detected).toBe(false);
    });

    it('should return error if no API key is saved', async () => {
      const credMock = {
        getApiKey: async () => null,
      } as unknown as CredentialStorageService;
      const capMock = {} as CaptureService;
      const setMock = {} as SettingsService;
      const service = new AIService(credMock, capMock, setMock);

      const res = await service.detectAndAnswerAutoQuestion('data:image/jpeg;base64,dummy');
      expect(res.detected).toBe(false);
      expect(res.error).toBe('NO_API_KEY');
    });

    it('should skip evaluation if autoAnswerEnabled is false in settings', async () => {
      const credMock = {
        getApiKey: async () => 'AIzaSyFakeKey',
      } as unknown as CredentialStorageService;
      const capMock = {} as CaptureService;
      const setMock = {
        getSettings: async () => ({ autoAnswerEnabled: false, geminiModel: 'gemini-2.5-flash' }),
      } as unknown as SettingsService;
      const service = new AIService(credMock, capMock, setMock);

      const res = await service.detectAndAnswerAutoQuestion('data:image/jpeg;base64,dummy');
      expect(res.detected).toBe(false);
    });

    it('should correctly report isBusy state', () => {
      expect(aiService.isBusy()).toBe(false);
    });
  });
});

describe('getThinkingConfig', () => {
  it('keeps thinking minimal so short output limits still produce answer text', () => {
    expect(getThinkingConfig('gemini-2.5-flash')).toEqual({ thinkingBudget: 0 });
    expect(getThinkingConfig('gemini-2.5-flash-lite')).toEqual({ thinkingBudget: 0 });
    expect(getThinkingConfig('gemini-2.5-pro')).toEqual({ thinkingBudget: 128 });
    expect(getThinkingConfig('gemini-3.1-flash-lite')).toEqual({ thinkingLevel: 'LOW' });
    expect(getThinkingConfig('gemini-2.0-flash')).toBeUndefined();
  });
});

describe('isRetiredGeminiModel', () => {
  it('flags models the Gemini API no longer serves', async () => {
    const { isRetiredGeminiModel, DEFAULT_GEMINI_MODEL } = await import('@shared/constants');
    expect(isRetiredGeminiModel('gemini-2.5-flash')).toBe(true);
    expect(isRetiredGeminiModel('gemini-2.0-flash')).toBe(true);
    expect(isRetiredGeminiModel('gemini-3-flash')).toBe(true);
    expect(isRetiredGeminiModel('gemini-3.1-flash-lite')).toBe(false);
    expect(isRetiredGeminiModel(DEFAULT_GEMINI_MODEL)).toBe(false);
  });

  it('maps 404 "no longer available" errors to MODEL_NOT_FOUND', () => {
    const service = new AIService({} as CredentialStorageService, {} as CaptureService, {} as SettingsService);
    const err = new Error('{"error":{"code":404,"message":"This model models/gemini-2.5-flash is no longer available to new users.","status":"NOT_FOUND"}}');
    expect(service.categorizeError(err).code).toBe('MODEL_NOT_FOUND');
  });
});

describe('Gemini API / Vertex AI key fallback', () => {
  const ok = { text: 'READY' } as never;
  const authErr = new Error('403 PERMISSION_DENIED: API key not valid');

  function makeService(behavior: Record<'gemini' | 'vertex', () => unknown>, language = 'uz') {
    const calls: string[] = [];
    const service = new (class extends AIService {
      protected createClient(_key: string, backend: 'gemini' | 'vertex') {
        return {
          models: {
            generateContent: async () => {
              calls.push(backend);
              return behavior[backend]();
            },
          },
        } as never;
      }
    })({} as CredentialStorageService, {} as CaptureService, {
      getSettings: async () => ({ geminiModel: 'gemini-3.8-flash' }),
      getCachedSettings: () => ({ language }),
    } as unknown as SettingsService);
    return { service, calls };
  }

  it('falls back to Vertex AI when the Gemini API rejects a Cloud Console key, then remembers it', async () => {
    const { service, calls } = makeService({ gemini: () => { throw authErr; }, vertex: () => ok });
    expect((await service.testApiKey('AQ.cloudKey')).valid).toBe(true);
    expect((await service.testApiKey('AQ.cloudKey')).valid).toBe(true);
    expect(calls).toEqual(['gemini', 'vertex', 'vertex']);
  });

  it('does not try Vertex for non-auth errors', async () => {
    const { service, calls } = makeService({ gemini: () => { throw new Error('429 RESOURCE_EXHAUSTED'); }, vertex: () => ok });
    const res = await service.testApiKey('AIzaStudioKey');
    expect(res.valid).toBe(false);
    expect(calls).toEqual(['gemini']);
  });

  it('reports invalid key when both backends reject it', async () => {
    const { service } = makeService({ gemini: () => { throw authErr; }, vertex: () => { throw authErr; } }, 'en');
    const res = await service.testApiKey('bad');
    expect(res.valid).toBe(false);
    expect(res.error).toContain('Invalid or unauthorized');
  });

  it('writes error messages in the interface language', async () => {
    const reject = { gemini: () => { throw authErr; }, vertex: () => { throw authErr; } };
    expect((await makeService(reject, 'ru').service.testApiKey('bad')).error).toContain('API-ключ неверный');
    expect((await makeService(reject, 'uz').service.testApiKey('bad')).error).toContain("API kalit noto'g'ri");
  });

  it('tells the user to enable Vertex AI when the Cloud project has the API turned off', async () => {
    const disabled = new Error(
      '403 PERMISSION_DENIED: Vertex AI API has not been used in project 123 before or it is disabled. reason: SERVICE_DISABLED, aiplatform.googleapis.com'
    );
    const { service } = makeService({ gemini: () => { throw authErr; }, vertex: () => { throw disabled; } });
    const res = await service.testApiKey('AQ.cloudKey');
    expect(res.valid).toBe(false);
    expect(res.error).toContain('Vertex AI API yoqilmagan');
  });
});
