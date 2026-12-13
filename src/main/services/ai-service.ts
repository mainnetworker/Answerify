/**
 * Google Gemini AI Service
 * Integrates official @google/genai SDK with cancellation, screenshot attachment,
 * secure credential handling, and comprehensive error categorization.
 * Also provides AI-driven screen coordinate analysis for autonomous mouse control.
 */

import {
  GenerateContentParameters,
  GenerateContentResponse,
  GoogleGenAI,
  ThinkingConfig,
  ThinkingLevel,
} from '@google/genai';
import {
  AIErrorCode,
  AIErrorDetails,
  AskQuestionPayload,
  AskQuestionResult,
  TestApiKeyResult,
} from '@shared/types';
import { DEFAULT_GEMINI_MODEL } from '@shared/constants';
import { Lang, translate } from '@shared/i18n';
import { CredentialStorageService } from './credential-storage';
import { CaptureService } from './capture-service';
import { SettingsService } from './settings-service';
import { createLogger } from '@main/utils/logger';

const logger = createLogger('AIService');

/**
 * Gemini 2.5+/3.x "thinking" models spend thinking tokens out of maxOutputTokens.
 * With a small output limit the whole budget can go to thoughts and response.text
 * comes back empty, so keep thinking minimal for these fast overlay answers.
 */
export function getThinkingConfig(model: string): ThinkingConfig | undefined {
  const id = model.toLowerCase();
  if (id.startsWith('gemini-3')) {
    return { thinkingLevel: ThinkingLevel.LOW };
  }
  if (id.startsWith('gemini-2.5-pro')) {
    return { thinkingBudget: 128 }; // Pro cannot disable thinking; 128 is the minimum
  }
  if (id.startsWith('gemini-2.5')) {
    return { thinkingBudget: 0 };
  }
  return undefined;
}

/** Output token cap that leaves room for any remaining thinking tokens. */
const MAX_OUTPUT_TOKENS = 2048;

/** Explains why a response carried no text (safety block, token limit, etc.). */
function describeEmptyResponse(response: GenerateContentResponse, lang: Lang): string {
  const blockReason = response.promptFeedback?.blockReason;
  if (blockReason) {
    return translate(lang, 'empty_blocked', { r: blockReason });
  }
  const finishReason = response.candidates?.[0]?.finishReason;
  if (finishReason === 'MAX_TOKENS') {
    return translate(lang, 'empty_max_tokens');
  }
  if (finishReason === 'SAFETY' || finishReason === 'PROHIBITED_CONTENT') {
    return translate(lang, 'empty_safety', { r: finishReason });
  }
  return translate(lang, 'empty_generic', { r: finishReason ? ` (${finishReason})` : '' });
}

/** True when Vertex AI rejected the call because the Cloud project lacks the API or billing. */
export function isVertexSetupError(err: unknown): boolean {
  const lower = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    lower.includes('service_disabled') ||
    lower.includes('billing_disabled') ||
    (lower.includes('aiplatform.googleapis.com') && (lower.includes('disabled') || lower.includes('has not been used')))
  );
}

export class AIService {
  private credentialStorage: CredentialStorageService;
  private captureService: CaptureService;
  private settingsService: SettingsService;
  private activeAbortController: AbortController | null = null;
  private activeRequestPromise: Promise<AskQuestionResult> | null = null;

  constructor(
    credentialStorage: CredentialStorageService,
    captureService: CaptureService,
    settingsService: SettingsService
  ) {
    this.credentialStorage = credentialStorage;
    this.captureService = captureService;
    this.settingsService = settingsService;
  }

  /** Interface language for user-facing messages and the short-answer wording. */
  private lang(): Lang {
    return this.settingsService.getCachedSettings?.().language ?? 'uz';
  }

  /** Which backend each API key works with, learned on first successful call. */
  private keyBackend = new Map<string, 'gemini' | 'vertex'>();

  /** Overridable in tests. */
  protected createClient(apiKey: string, backend: 'gemini' | 'vertex'): Pick<GoogleGenAI, 'models'> {
    return new GoogleGenAI({ apiKey, vertexai: backend === 'vertex' });
  }

  /**
   * AI Studio keys work with the Gemini API, Google Cloud Console keys with Vertex AI
   * (express mode). Try the remembered backend first; if the key is rejected, try the other.
   */
  private async generate(apiKey: string, params: GenerateContentParameters): Promise<GenerateContentResponse> {
    const key = apiKey.trim();
    const first = this.keyBackend.get(key) ?? 'gemini';
    try {
      const response = await this.createClient(key, first).models.generateContent(params);
      this.keyBackend.set(key, first);
      return response;
    } catch (firstErr) {
      if (this.categorizeError(firstErr).code !== 'API_KEY_INVALID') throw firstErr;
      const second = first === 'gemini' ? 'vertex' : 'gemini';
      try {
        const response = await this.createClient(key, second).models.generateContent(params);
        this.keyBackend.set(key, second);
        logger.info(`API key accepted by ${second === 'vertex' ? 'Vertex AI' : 'Gemini API'}`);
        return response;
      } catch (secondErr) {
        if (this.categorizeError(secondErr).code !== 'API_KEY_INVALID') throw secondErr;
        // Rejected by both: a Vertex setup error (API off, no billing) says more than a bare auth error
        throw isVertexSetupError(secondErr) ? secondErr : firstErr;
      }
    }
  }

  /**
   * Tests whether an API key is valid and responsive against the Gemini API.
   */
  async testApiKey(apiKeyOverride?: string, modelOverride?: string): Promise<TestApiKeyResult> {
    const key = apiKeyOverride || (await this.credentialStorage.getApiKey());
    if (!key || key.trim().length === 0) {
      return {
        valid: false,
        error: translate(this.lang(), 'err_no_key'),
      };
    }

    const settings = await this.settingsService.getSettings();
    const model = modelOverride || settings.geminiModel || DEFAULT_GEMINI_MODEL;
    const startTime = Date.now();

    try {
      const response = await this.generate(key, {
        model,
        contents: [
          { text: 'Respond with the single word "READY" to verify API connection.' },
        ],
        config: {
          maxOutputTokens: 256,
          thinkingConfig: getThinkingConfig(model),
        },
      });

      const latencyMs = Date.now() - startTime;
      const text = response.text || '';
      logger.info(`Test connection successful for model ${model} in ${latencyMs}ms`);

      return {
        valid: true,
        model,
        latencyMs,
      };
    } catch (err: unknown) {
      const latencyMs = Date.now() - startTime;
      const categorized = this.categorizeError(err);
      logger.error('Test connection failed:', categorized.message, categorized.details ?? '');

      return {
        valid: false,
        error:
          categorized.code === 'UNKNOWN' && categorized.details
            ? `${categorized.message} ${categorized.details}`
            : categorized.message,
        model,
        latencyMs,
      };
    }
  }

  /**
   * Submits a user question to Gemini with optional screen context.
   */
  async askQuestion(payload: AskQuestionPayload): Promise<AskQuestionResult> {
    const { question, includeScreenshot, customScreenshotBase64, sessionContext } = payload;

    if (!question || question.trim().length === 0) {
      return {
        success: false,
        error: {
          code: 'UNKNOWN',
          message: translate(this.lang(), 'err_empty_question'),
          retryable: false,
        },
      };
    }

    // Cancel any ongoing in-flight request to avoid overlap
    if (this.activeAbortController) {
      this.cancelActiveRequest();
    }

    const abortController = new AbortController();
    this.activeAbortController = abortController;

    const apiKey = await this.credentialStorage.getApiKey();
    if (!apiKey) {
      this.activeAbortController = null;
      return {
        success: false,
        error: {
          code: 'API_KEY_INVALID',
          message: translate(this.lang(), 'err_no_key'),
          retryable: false,
        },
      };
    }

    const settings = await this.settingsService.getSettings();
    const model = settings.geminiModel || DEFAULT_GEMINI_MODEL;
    const startTime = Date.now();

    try {

      // Build content parts
      const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];

      let screenshotIncluded = false;

      // Handle screen context if requested
      if (includeScreenshot) {
        let base64Image: string | null = null;

        if (customScreenshotBase64) {
          base64Image = customScreenshotBase64.replace(/^data:image\/[a-z]+;base64,/, '');
        } else {
          const latestFrame = await this.captureService.captureFreshFrame();
          if (latestFrame && latestFrame.base64) {
            base64Image = latestFrame.base64;
          }
        }

        if (base64Image) {
          parts.push({
            inlineData: {
              mimeType: 'image/jpeg',
              data: base64Image,
            },
          });
          screenshotIncluded = true;
        } else {
          logger.warn('Screenshot requested but no frame available or capture not active.');
        }
      }

      // Format user prompt with context guidance
      let fullPrompt = question.trim();
      if (sessionContext && sessionContext.length > 0) {
        const recentContext = sessionContext.slice(-3).join('\n---\n');
        fullPrompt = `[Recent Context]:\n${recentContext}\n\n[Current Question]:\n${fullPrompt}`;
      }

      parts.push({ text: fullPrompt });

      // Check for cancellation before API call
      if (abortController.signal.aborted) {
        return {
          success: false,
          error: {
            code: 'REQUEST_CANCELLED',
            message: translate(this.lang(), 'err_cancelled'),
            retryable: true,
          },
        };
      }

      const { q, a } = this.answerWords();
      const systemInstruction =
        'You are Answerify, an ultra-concise, precision-focused Windows AI desktop assistant.\n' +
        'CRITICAL RULES:\n' +
        '1. Brevity & Precision: Provide ONLY the exact, essential answer in 1-3 short sentences or concise bullet points. Be as short as possible while 100% accurate.\n' +
        '2. Zero Fluff: Never include greetings, conversational filler, polite preamble ("Sure!", "Here is..."), or repetitive conclusions.\n' +
        '3. Language Matching: ALWAYS reply in the exact language the user wrote their question in (e.g. if the user asks in Uzbek, reply in natural concise Uzbek; if in Russian, reply in Russian; if in English, reply in English).\n' +
        '4. Screen Context: When an image is provided, pinpoint the exact answer, button, line of code, error, or data immediately without describing the whole window.\n' +
        '5. Small Screen Format: Optimize output for a compact floating desktop overlay.\n' +
        '6. Multiple-Choice Questions: If the question (typed or visible in the image) has answer options labeled with letters or numbers (A/B/C/D, 1/2/3/4, etc.), ' +
        `reply with ONLY one line in exactly this format: "${a}: <letter>" (e.g. "${a}: B"). ` +
        `Do not add the option text, explanation, reasoning or any other words. If several options are correct, list the letters separated by commas (e.g. "${a}: A, C"). ` +
        `If the question has a visible number or ID (e.g. "3", "5.", "#1024", "Q12"), prefix it: "${q} <ID> — ${a}: <letter>" (e.g. "${q} 3 — ${a}: B"). ` +
        'Only give an explanation if the user explicitly asks why.';

      const response = await this.generate(apiKey, {
        model,
        contents: parts as any,
        config: {
          systemInstruction,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          thinkingConfig: getThinkingConfig(model),
        },
      });

      if (abortController.signal.aborted) {
        return {
          success: false,
          error: {
            code: 'REQUEST_CANCELLED',
            message: translate(this.lang(), 'err_cancelled'),
            retryable: true,
          },
        };
      }

      const durationMs = Date.now() - startTime;
      const answer = response.text?.trim();
      if (!answer) {
        const reason = describeEmptyResponse(response, this.lang());
        logger.warn(`Empty answer from ${model}: ${reason}`);
        return {
          success: false,
          error: { code: 'UNKNOWN', message: reason, retryable: true },
          durationMs,
          modelUsed: model,
        };
      }

      logger.info(`Question answered successfully using ${model} in ${durationMs}ms (screenshot: ${screenshotIncluded})`);

      return {
        success: true,
        answer,
        durationMs,
        modelUsed: model,
        screenshotIncluded,
      };
    } catch (err: unknown) {
      if (abortController.signal.aborted) {
        return {
          success: false,
          error: {
            code: 'REQUEST_CANCELLED',
            message: translate(this.lang(), 'err_cancelled'),
            retryable: true,
          },
        };
      }

      const durationMs = Date.now() - startTime;
      const categorized = this.categorizeError(err);
      logger.error('Gemini question request failed:', categorized.message);

      return {
        success: false,
        error: categorized,
        durationMs,
        modelUsed: model,
      };
    } finally {
      if (this.activeAbortController === abortController) {
        this.activeAbortController = null;
      }
    }
  }

  /** The words used in short answers, e.g. "Savol 3 — Javob: B" / "Question 3 — Answer: B". */
  private answerWords(): { q: string; a: string } {
    const lang = this.lang();
    return { q: translate(lang, 'fmt_question'), a: translate(lang, 'fmt_answer') };
  }

  /**
   * Cancels any active in-flight Gemini request.
   */
  cancelActiveRequest(): boolean {
    if (this.activeAbortController) {
      this.activeAbortController.abort();
      this.activeAbortController = null;
      logger.info('Active Gemini request cancelled by user');
      return true;
    }
    return false;
  }

  /**
   * Returns whether an AI request is currently in-flight.
   */
  isBusy(): boolean {
    return this.activeAbortController !== null;
  }

  /**
   * Auto-detects if an exam/quiz/problem question is visible on screen and answers it.
   * Returns { detected: false } if no question is visible (or if busy / no key).
   */
  async detectAndAnswerAutoQuestion(base64Image: string): Promise<{
    detected: boolean;
    answer?: string;
    modelUsed?: string;
    durationMs?: number;
    error?: string;
  }> {
    if (!base64Image || base64Image.trim().length === 0) {
      return { detected: false };
    }

    if (this.isBusy()) {
      return { detected: false };
    }

    const apiKey = await this.credentialStorage.getApiKey();
    if (!apiKey) {
      return { detected: false, error: 'NO_API_KEY' };
    }

    const settings = await this.settingsService.getSettings();
    if (!settings.autoAnswerEnabled) {
      return { detected: false };
    }

    const model = settings.geminiModel || DEFAULT_GEMINI_MODEL;
    const startTime = Date.now();
    const abortController = new AbortController();
    this.activeAbortController = abortController;

    try {
      const cleanBase64 = base64Image.replace(/^data:image\/[a-z]+;base64,/, '');

      const { q, a } = this.answerWords();
      const systemInstruction =
        'You are Answerify Auto-Question Solver, an ultra-fast, precision-oriented AI exam and problem solver for Windows.\n' +
        'TASK:\n' +
        'Inspect the provided screen capture image very carefully. Determine if there is an active question, quiz, test problem, exam problem, coding task, or question prompt visible on the screen.\n\n' +
        'CRITICAL OUTPUT RULES:\n' +
        '1. If NO question, test problem, or question prompt is clearly visible on the screen:\n' +
        'Respond ONLY with the exact single token:\n' +
        'NO_QUESTION_DETECTED\n\n' +
        '2. If an active question, test problem, or question prompt IS visible on the screen:\n' +
        'Solve it carefully, then output ONLY the answer:\n' +
        `- Multiple-choice (options labeled A/B/C/D, 1/2/3/4, etc.): exactly one line "${a}: <letter>" (e.g. "${a}: B"); ` +
        `several correct options → "${a}: A, C".\n` +
        `- Any other question: "${a}: " followed by the shortest correct answer (a value, word, phrase or code only).\n` +
        `- Question number / ID: if the question shows a number or ID (e.g. "3", "5.", "#1024", "Q12"), prefix the line with it: ` +
        `"${q} <ID> — ${a}: <answer>" (e.g. "${q} 3 — ${a}: B"). If several questions are visible, output one such line per question.\n\n` +
        'IMPORTANT GUIDELINES:\n' +
        '- Never restate the question, never repeat the option text, never explain.\n' +
        '- No emojis, no Markdown, no greeting or filler text.';

      const promptText = 'Inspect this screen for any question, test, or problem. If present, solve it now according to instructions. If no question is present, respond with NO_QUESTION_DETECTED.';

      const response = await this.generate(apiKey, {
        model,
        contents: [
          {
            inlineData: {
              mimeType: 'image/jpeg',
              data: cleanBase64,
            },
          },
          { text: promptText },
        ] as any,
        config: {
          systemInstruction,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          thinkingConfig: getThinkingConfig(model),
        },
      });

      if (abortController.signal.aborted) {
        return { detected: false };
      }

      const text = response.text?.trim() || '';
      const durationMs = Date.now() - startTime;

      if (!text) {
        // Not the same as "no question": surface why the model returned nothing
        const reason = describeEmptyResponse(response, this.lang());
        logger.warn(`Auto-scan: empty response from ${model}: ${reason}`);
        return { detected: false, durationMs, modelUsed: model, error: reason };
      }

      if (text.includes('NO_QUESTION_DETECTED')) {
        logger.debug(`Auto-scan: No question detected on screen (${durationMs}ms)`);
        return { detected: false, durationMs, modelUsed: model };
      }

      logger.info(`Auto-scan: Question successfully detected and answered in ${durationMs}ms`);
      return {
        detected: true,
        answer: text,
        modelUsed: model,
        durationMs,
      };
    } catch (err: unknown) {
      if (abortController.signal.aborted) {
        return { detected: false };
      }
      const categorized = this.categorizeError(err);
      logger.error('Auto-scan Gemini evaluation error:', categorized.message, categorized.details ?? '');
      return {
        detected: false,
        error:
          categorized.code === 'UNKNOWN' && categorized.details
            ? `${categorized.message} ${categorized.details}`
            : categorized.message,
      };
    } finally {
      if (this.activeAbortController === abortController) {
        this.activeAbortController = null;
      }
    }
  }

  /**
   * Analyzes the screen and returns the best click target coordinates.
   * Gemini inspects the screenshot and identifies WHERE to click (e.g. the correct answer button).
   * Returns normalized [0,1] x/y values relative to the image dimensions.
   */
  async analyzeScreenForClick(base64Image: string): Promise<{
    found: boolean;
    xNorm?: number;
    yNorm?: number;
    description?: string;
    durationMs?: number;
    error?: string;
  }> {
    if (!base64Image || base64Image.trim().length === 0) {
      return { found: false, error: 'No image provided' };
    }

    const apiKey = await this.credentialStorage.getApiKey();
    if (!apiKey) {
      return { found: false, error: 'NO_API_KEY' };
    }

    const settings = await this.settingsService.getSettings();
    const model = settings.geminiModel || DEFAULT_GEMINI_MODEL;
    const startTime = Date.now();

    try {
      const cleanBase64 = base64Image.replace(/^data:image\/[a-z]+;base64,/, '');

      const systemInstruction =
        'You are an AI mouse controller. Your ONLY job is to find the best element to click on screen.\n' +
        'You MUST respond with ONLY a single JSON object — no markdown, no code blocks, no explanation.\n' +
        'The JSON must have exactly these fields:\n' +
        '{\n' +
        '  "found": true | false,\n' +
        '  "xNorm": <float 0.0–1.0>,\n' +
        '  "yNorm": <float 0.0–1.0>,\n' +
        '  "description": "<brief label of what you are clicking>"\n' +
        '}\n' +
        'xNorm and yNorm are the NORMALIZED coordinates (0=left/top, 1=right/bottom) of the CENTER of the target element.\n' +
        'If no actionable target exists set found=false and omit xNorm/yNorm.\n' +
        'NEVER include any other text outside the JSON.';

      const promptText =
        'Look at this screenshot. Find the most important element to click — the correct answer button, ' +
        'the most relevant option, the primary action button, or the answer to any visible question. ' +
        'Return its center as normalized coordinates.';

      const response = await this.generate(apiKey, {
        model,
        contents: [
          {
            inlineData: {
              mimeType: 'image/jpeg',
              data: cleanBase64,
            },
          },
          { text: promptText },
        ] as any,
        config: {
          systemInstruction,
          maxOutputTokens: 512,
          thinkingConfig: getThinkingConfig(model),
        },
      });

      const durationMs = Date.now() - startTime;
      const raw = response.text?.trim() || '';

      // Strip any accidental markdown fences before parsing
      const jsonStr = raw.replace(/^```[a-z]*\n?/i, '').replace(/```$/i, '').trim();

      let parsed: { found: boolean; xNorm?: number; yNorm?: number; description?: string };
      try {
        parsed = JSON.parse(jsonStr);
      } catch {
        logger.warn('analyzeScreenForClick: Gemini returned non-JSON response:', raw);
        return { found: false, error: 'Invalid JSON from Gemini', durationMs };
      }

      if (!parsed.found) {
        logger.debug(`analyzeScreenForClick: No target found (${durationMs}ms)`);
        return { found: false, durationMs };
      }

      const xNorm = parsed.xNorm ?? 0.5;
      const yNorm = parsed.yNorm ?? 0.5;
      logger.info(`analyzeScreenForClick: Target at (${xNorm.toFixed(3)}, ${yNorm.toFixed(3)}) — "${parsed.description}" (${durationMs}ms)`);

      return {
        found: true,
        xNorm,
        yNorm,
        description: parsed.description,
        durationMs,
      };
    } catch (err) {
      const durationMs = Date.now() - startTime;
      const msg = err instanceof Error ? err.message : String(err);
      logger.error('analyzeScreenForClick error:', msg);
      return { found: false, error: msg, durationMs };
    }
  }

  /**
   * Categorizes low-level errors into safe, user-actionable error descriptors.
   */
  categorizeError(err: unknown): AIErrorDetails {
    const rawMessage = err instanceof Error ? err.message : String(err);
    const lower = rawMessage.toLowerCase();
    const lang = this.lang();

    // 0. Vertex AI key is valid but the Cloud project is not set up for it
    if (isVertexSetupError(err)) {
      return {
        code: 'API_KEY_INVALID',
        message: translate(lang, 'err_vertex_setup'),
        details: rawMessage,
        retryable: false,
      };
    }

    // 1. Invalid or missing API key
    if (
      lower.includes('api_key_invalid') ||
      lower.includes('api key not valid') ||
      lower.includes('invalid api key') ||
      lower.includes('unauthenticated') ||
      lower.includes('401') ||
      lower.includes('403')
    ) {
      return {
        code: 'API_KEY_INVALID',
        message: translate(lang, 'err_key_invalid'),
        details: translate(lang, 'err_key_invalid_details'),
        retryable: false,
      };
    }

    // 2. Rate limit / Quota exceeded
    if (
      lower.includes('429') ||
      lower.includes('resource_exhausted') ||
      lower.includes('quota') ||
      lower.includes('rate limit')
    ) {
      return {
        code: 'QUOTA_EXHAUSTED',
        message: translate(lang, 'err_quota'),
        details: translate(lang, 'err_quota_details'),
        retryable: true,
      };
    }

    // 3. Network / Timeout issues
    if (
      lower.includes('enotfound') ||
      lower.includes('econnrefused') ||
      lower.includes('etimedout') ||
      lower.includes('fetch failed') ||
      lower.includes('network') ||
      lower.includes('timeout')
    ) {
      return {
        code: 'NETWORK_ERROR',
        message: translate(lang, 'err_network'),
        details: translate(lang, 'err_network_details'),
        retryable: true,
      };
    }

    // 4. Model not found or unavailable
    if (
      lower.includes('not found') ||
      lower.includes('not_found') ||
      lower.includes('404') ||
      lower.includes('no longer available') ||
      lower.includes('is not supported')
    ) {
      return {
        code: 'MODEL_NOT_FOUND',
        message: translate(lang, 'err_model'),
        details: translate(lang, 'err_model_details', { model: DEFAULT_GEMINI_MODEL }),
        retryable: false,
      };
    }

    // 5. Generic/unknown fallback
    return {
      code: 'UNKNOWN',
      message: translate(lang, 'err_unknown'),
      details: rawMessage,
      retryable: true,
    };
  }
}
