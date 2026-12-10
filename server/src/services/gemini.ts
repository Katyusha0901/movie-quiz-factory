const GEMINI_MODELS_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const REQUEST_TIMEOUT_MS = 120_000;

const BLOCKED_FINISH_REASONS = new Set([
  'SAFETY',
  'RECITATION',
  'BLOCKLIST',
  'PROHIBITED_CONTENT',
  'SPII',
  'IMAGE_SAFETY',
  'IMAGE_PROHIBITED_CONTENT',
  'IMAGE_RECITATION',
  'ESCALATION',
  'PUP_LIMITED_DISABLED',
]);

const INCOMPLETE_FINISH_REASONS = new Set([
  'FINISH_REASON_UNSPECIFIED',
  'MAX_TOKENS',
  'LANGUAGE',
  'OTHER',
  'MALFORMED_FUNCTION_CALL',
  'IMAGE_OTHER',
  'NO_IMAGE',
  'UNEXPECTED_TOOL_CALL',
  'TOO_MANY_TOOL_CALLS',
  'MISSING_THOUGHT_SIGNATURE',
  'MALFORMED_RESPONSE',
  'CONTINUATION',
]);

const ERROR_MESSAGES = {
  GEMINI_NOT_CONFIGURED: 'The Gemini API key is not configured.',
  GEMINI_AUTH_ERROR: 'Gemini rejected the API credentials or permissions.',
  GEMINI_MODEL_NOT_FOUND: 'The configured Gemini model is unavailable for this request.',
  GEMINI_INVALID_REQUEST: 'Gemini request parameters or the JSON schema are invalid or unsupported.',
  GEMINI_RATE_LIMITED: 'The Gemini API request limit or quota was reached.',
  GEMINI_UNAVAILABLE: 'The Gemini API is temporarily unavailable.',
  GEMINI_HTTP_ERROR: 'Gemini returned an unexpected HTTP error.',
  GEMINI_NETWORK_ERROR: 'A network error interrupted the Gemini request or response.',
  GEMINI_TIMEOUT: 'The Gemini request timed out.',
  GEMINI_CANCELLED: 'The Gemini request was cancelled.',
  GEMINI_INVALID_RESPONSE: 'Gemini returned an invalid API response.',
  GEMINI_NO_CANDIDATES: 'Gemini returned no response candidates.',
  GEMINI_PROMPT_BLOCKED: 'Gemini blocked the prompt.',
  GEMINI_BLOCKED: 'Gemini blocked the response candidate.',
  GEMINI_INCOMPLETE: 'Gemini did not return a completed response candidate.',
  GEMINI_NO_TEXT: 'The completed Gemini candidate did not contain response text.',
  GEMINI_INVALID_JSON: 'The generated text is not valid JSON.',
};

export type GeminiErrorCode = keyof typeof ERROR_MESSAGES;

export class GeminiError extends Error {
  readonly code: GeminiErrorCode;
  readonly httpStatus?: number;
  readonly finishReason?: string;

  constructor(code: GeminiErrorCode, details?: { httpStatus?: number; finishReason?: string }) {
    super(ERROR_MESSAGES[code]);
    this.name = 'GeminiError';
    this.code = code;
    this.httpStatus = details?.httpStatus;
    this.finishReason = details?.finishReason;
  }
}

type JsonValue = string | number | boolean | null | readonly JsonValue[] | GeminiJsonSchema;

export interface GeminiJsonSchema {
  readonly [keyword: string]: JsonValue;
}

export interface GeminiStructuredRequest {
  prompt: string;
  responseJsonSchema: GeminiJsonSchema;
  systemInstruction?: string;
  maxOutputTokens?: number;
  signal?: AbortSignal;
}

export interface GeminiStructuredResult {
  data: unknown;
  metadata: {
    model: string;
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
    durationMs: number;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isApiKeyError(body: unknown): boolean {
  if (!isRecord(body) || !isRecord(body.error)) {
    return false;
  }

  const { status, details } = body.error;
  return status === 'UNAUTHENTICATED' || status === 'PERMISSION_DENIED' || (
    Array.isArray(details) &&
    details.some(detail =>
      isRecord(detail) && typeof detail.reason === 'string' && detail.reason.startsWith('API_KEY_')
    )
  );
}

async function getHttpError(response: Response, signal: AbortSignal): Promise<GeminiError> {
  const details = { httpStatus: response.status };
  if (response.status === 400) {
    const body: unknown = await response.json().catch(() => null);
    signal.throwIfAborted();
    return new GeminiError(
      isApiKeyError(body) ? 'GEMINI_AUTH_ERROR' : 'GEMINI_INVALID_REQUEST',
      details,
    );
  }

  await response.body?.cancel().catch(() => {});
  switch (response.status) {
    case 401:
    case 403:
      return new GeminiError('GEMINI_AUTH_ERROR', details);
    case 404:
      return new GeminiError('GEMINI_MODEL_NOT_FOUND', details);
    case 408:
    case 504:
      return new GeminiError('GEMINI_TIMEOUT', details);
    case 413:
    case 422:
      return new GeminiError('GEMINI_INVALID_REQUEST', details);
    case 429:
      return new GeminiError('GEMINI_RATE_LIMITED', details);
    default:
      return new GeminiError(
        response.status >= 500 ? 'GEMINI_UNAVAILABLE' : 'GEMINI_HTTP_ERROR',
        details,
      );
  }
}

function buildRequestBody(request: GeminiStructuredRequest): string {
  try {
    return JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: request.prompt }] }],
      systemInstruction: request.systemInstruction === undefined
        ? undefined
        : { parts: [{ text: request.systemInstruction }] },
      generationConfig: {
        candidateCount: 1,
        responseMimeType: 'application/json',
        responseJsonSchema: request.responseJsonSchema,
        maxOutputTokens: request.maxOutputTokens,
      },
    });
  } catch {
    throw new GeminiError('GEMINI_INVALID_REQUEST');
  }
}

function parseGeneratedJson(response: Record<string, unknown>): unknown {
  const { promptFeedback, candidates } = response;
  if (isRecord(promptFeedback)) {
    const { blockReason } = promptFeedback;
    if (typeof blockReason === 'string' && blockReason && blockReason !== 'BLOCK_REASON_UNSPECIFIED') {
      throw new GeminiError('GEMINI_PROMPT_BLOCKED');
    }
  }

  if (candidates === undefined || (Array.isArray(candidates) && candidates.length === 0)) {
    throw new GeminiError('GEMINI_NO_CANDIDATES');
  }
  if (!Array.isArray(candidates) || !isRecord(candidates[0])) {
    throw new GeminiError('GEMINI_INVALID_RESPONSE');
  }

  const { finishReason, content } = candidates[0];
  if (finishReason !== 'STOP') {
    if (typeof finishReason === 'string' && BLOCKED_FINISH_REASONS.has(finishReason)) {
      throw new GeminiError('GEMINI_BLOCKED', { finishReason });
    }
    const knownReason = typeof finishReason === 'string' && INCOMPLETE_FINISH_REASONS.has(finishReason);
    throw new GeminiError('GEMINI_INCOMPLETE', { finishReason: knownReason ? finishReason : undefined });
  }

  const parts = isRecord(content) && Array.isArray(content.parts) ? content.parts : [];
  const text = parts.flatMap(part => {
    if (isRecord(part) && part.thought !== true && typeof part.text === 'string') {
      return [part.text];
    }
    return [];
  }).join('');

  if (!text.trim()) {
    throw new GeminiError('GEMINI_NO_TEXT');
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new GeminiError('GEMINI_INVALID_JSON');
  }
}

function readTokenCount(count: unknown): number | undefined {
  if (typeof count === 'number' && Number.isSafeInteger(count) && count >= 0) {
    return count;
  }
  return undefined;
}

export async function generateStructuredContent(request: GeminiStructuredRequest): Promise<GeminiStructuredResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiError('GEMINI_NOT_CONFIGURED');
  }

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(model) || model.includes(apiKey)) {
    throw new GeminiError('GEMINI_INVALID_REQUEST');
  }

  const body = buildRequestBody(request);
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const signal = request.signal ? AbortSignal.any([request.signal, timeout]) : timeout;
  const startedAt = performance.now();
  let responseBody: unknown;

  try {
    signal.throwIfAborted();
    const response = await fetch(`${GEMINI_MODELS_URL}/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body,
      redirect: 'error',
      signal,
    });
    if (!response.ok) {
      throw await getHttpError(response, signal);
    }
    responseBody = await response.json();
    signal.throwIfAborted();
  } catch (error) {
    if (signal.aborted) {
      const timedOut = timeout.aborted && signal.reason === timeout.reason;
      throw new GeminiError(timedOut ? 'GEMINI_TIMEOUT' : 'GEMINI_CANCELLED');
    }
    if (error instanceof GeminiError) {
      throw error;
    }
    if (error instanceof SyntaxError) {
      throw new GeminiError('GEMINI_INVALID_RESPONSE');
    }
    throw new GeminiError('GEMINI_NETWORK_ERROR');
  }

  if (!isRecord(responseBody)) {
    throw new GeminiError('GEMINI_INVALID_RESPONSE');
  }
  const data = parseGeneratedJson(responseBody);
  const { modelVersion, usageMetadata } = responseBody;
  const usage = isRecord(usageMetadata) ? usageMetadata : {};
  const safeVersion = typeof modelVersion === 'string' &&
    /^gemini-[a-z0-9._-]+$/i.test(modelVersion) &&
    !modelVersion.includes(apiKey);

  return {
    data,
    metadata: {
      model: safeVersion ? modelVersion : model,
      inputTokens: readTokenCount(usage.promptTokenCount),
      outputTokens: readTokenCount(usage.candidatesTokenCount),
      totalTokens: readTokenCount(usage.totalTokenCount),
      durationMs: Math.round(performance.now() - startedAt),
    },
  };
}
