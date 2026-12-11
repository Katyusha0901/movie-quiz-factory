import type { buildGroqQuizPrompt } from '../prompts/groq-quiz-generation.ts';
import { isRecord } from './tmdb.ts';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b';
const REQUEST_TIMEOUT_MS = 120_000;
const MAX_COMPLETION_TOKENS = 4_500;
const RATE_LIMIT_HEADERS = [
  'retry-after',
  'x-ratelimit-limit-requests', 'x-ratelimit-remaining-requests', 'x-ratelimit-reset-requests',
  'x-ratelimit-limit-tokens', 'x-ratelimit-remaining-tokens', 'x-ratelimit-reset-tokens',
  'x-ratelimit-limit-input-tokens', 'x-ratelimit-remaining-input-tokens', 'x-ratelimit-reset-input-tokens',
  'x-ratelimit-limit-output-tokens', 'x-ratelimit-remaining-output-tokens', 'x-ratelimit-reset-output-tokens',
] as const;

const ERROR_MESSAGES = {
  GROQ_NOT_CONFIGURED: 'The Groq API key is not configured.',
  GROQ_AUTH_ERROR: 'Groq rejected the API credentials or permissions.',
  GROQ_MODEL_NOT_FOUND: 'The configured Groq model is unavailable for this request.',
  GROQ_INVALID_REQUEST: 'Groq rejected the request parameters or JSON schema.',
  GROQ_RATE_LIMITED: 'The Groq API limit was reached. Please try generating the quizzes again after the limit resets.',
  GROQ_UNAVAILABLE: 'Groq is temporarily unavailable.',
  GROQ_HTTP_ERROR: 'Groq returned an unexpected HTTP error.',
  GROQ_NETWORK_ERROR: 'A network error interrupted the Groq request or response.',
  GROQ_TIMEOUT: 'The Groq request timed out.',
  GROQ_CANCELLED: 'The Groq request was cancelled.',
  GROQ_INVALID_RESPONSE: 'Groq returned an invalid API response.',
  GROQ_INCOMPLETE: 'Groq did not return a completed response.',
  GROQ_NO_TEXT: 'The completed Groq response did not contain text.',
  GROQ_INVALID_JSON: 'The generated text is not valid JSON.',
};

export type GroqErrorCode = keyof typeof ERROR_MESSAGES;
type RateLimits = Partial<Record<typeof RATE_LIMIT_HEADERS[number], string>>;

interface GroqMetadata {
  model: string;
  inputTokens?: number;
  outputTokens?: number;
  reasoningTokens?: number;
  totalTokens?: number;
  durationMs: number;
  requestBytes: number;
  httpStatus: number;
  rateLimits: RateLimits;
}

export interface GroqStructuredResult {
  data: unknown;
  metadata: GroqMetadata;
}

export class GroqError extends Error {
  readonly code: GroqErrorCode;
  readonly metadata?: GroqMetadata;

  constructor(code: GroqErrorCode, metadata?: GroqMetadata) {
    super(ERROR_MESSAGES[code]);
    this.name = 'GroqError';
    this.code = code;
    this.metadata = metadata;
  }
}

function safeModel(value: unknown, apiKey: string): value is string {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9._/-]{0,127}$/i.test(value) &&
    !value.includes(apiKey) && !value.toLowerCase().startsWith('gsk_');
}

function readRateLimits(headers: Headers): RateLimits {
  const limits: RateLimits = {};
  for (const name of RATE_LIMIT_HEADERS) {
    const value = headers.get(name)?.trim();
    if (!value) {
      continue;
    }
    if (name === 'retry-after') {
      if (/^\d{1,10}$/.test(value) || (value.length === 29 && new Date(value).toUTCString() === value)) {
        limits[name] = value;
      }
    } else if (/^\d{1,12}$/.test(value) || /^(?:\d+(?:\.\d+)?(?:ms|s|m|h|d))+$/.test(value) && value.length <= 30) {
      limits[name] = value;
    }
  }
  return limits;
}

function httpErrorCode(status: number, body: unknown): GroqErrorCode {
  const code = isRecord(body) && isRecord(body.error) ? body.error.code : undefined;
  if (status === 404 || code === 'model_not_found' || code === 'model_decommissioned') {
    return 'GROQ_MODEL_NOT_FOUND';
  }
  switch (status) {
    case 400:
    case 413:
    case 422:
      return 'GROQ_INVALID_REQUEST';
    case 401:
    case 403:
      return 'GROQ_AUTH_ERROR';
    case 408:
    case 504:
      return 'GROQ_TIMEOUT';
    case 429:
      return 'GROQ_RATE_LIMITED';
    default:
      return status >= 500 ? 'GROQ_UNAVAILABLE' : 'GROQ_HTTP_ERROR';
  }
}

function readTokenCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

function parseGeneratedJson(body: unknown, metadata: GroqMetadata): unknown {
  if (!isRecord(body) || !Array.isArray(body.choices) || !isRecord(body.choices[0])) {
    throw new GroqError('GROQ_INVALID_RESPONSE', metadata);
  }
  const choice = body.choices[0];
  if (choice.finish_reason !== 'stop') {
    throw new GroqError('GROQ_INCOMPLETE', metadata);
  }
  const content = isRecord(choice.message) ? choice.message.content : undefined;
  if (typeof content !== 'string' || !content.trim()) {
    throw new GroqError('GROQ_NO_TEXT', metadata);
  }
  try {
    return JSON.parse(content);
  } catch {
    throw new GroqError('GROQ_INVALID_JSON', metadata);
  }
}

export async function generateGroqStructuredContent(
  request: ReturnType<typeof buildGroqQuizPrompt>,
  cancellation?: AbortSignal,
): Promise<GroqStructuredResult> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new GroqError('GROQ_NOT_CONFIGURED');
  }
  const model = process.env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;
  if (!safeModel(model, apiKey)) {
    throw new GroqError('GROQ_INVALID_REQUEST');
  }

  const body = JSON.stringify({
    model,
    reasoning_effort: 'low',
    max_completion_tokens: MAX_COMPLETION_TOKENS,
    messages: [
      { role: 'system', content: request.systemInstruction },
      { role: 'user', content: request.prompt },
    ],
    response_format: {
      type: 'json_schema',
      json_schema: { name: 'quiz_questions', strict: true, schema: request.responseJsonSchema },
    },
  });
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const signal = cancellation ? AbortSignal.any([cancellation, timeout]) : timeout;
  const startedAt = performance.now();
  let metadata: GroqMetadata | undefined;
  try {
    signal.throwIfAborted();
    const response = await fetch(GROQ_URL, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body,
      redirect: 'error',
      signal,
    });
    metadata = {
      model,
      durationMs: 0,
      requestBytes: Buffer.byteLength(body),
      httpStatus: response.status,
      rateLimits: readRateLimits(response.headers),
    };
    let envelope: unknown;
    try {
      envelope = await response.json();
    } catch (error) {
      if (!(error instanceof SyntaxError)) {
        throw error;
      }
    }
    signal.throwIfAborted();
    metadata.durationMs = Math.round(performance.now() - startedAt);
    if (!response.ok) {
      throw new GroqError(httpErrorCode(response.status, envelope), metadata);
    }
    if (isRecord(envelope)) {
      if (safeModel(envelope.model, apiKey)) {
        metadata.model = envelope.model;
      }
      if (isRecord(envelope.usage)) {
        const usage = envelope.usage;
        metadata.inputTokens = readTokenCount(usage.prompt_tokens);
        metadata.outputTokens = readTokenCount(usage.completion_tokens);
        metadata.totalTokens = readTokenCount(usage.total_tokens);
        if (isRecord(usage.completion_tokens_details)) {
          metadata.reasoningTokens = readTokenCount(usage.completion_tokens_details.reasoning_tokens);
        }
      }
    }
    return { data: parseGeneratedJson(envelope, metadata), metadata };
  } catch (error) {
    if (error instanceof GroqError) {
      throw error;
    }
    if (metadata) {
      metadata.durationMs = Math.round(performance.now() - startedAt);
    }
    if (signal.aborted) {
      const timedOut = timeout.aborted && signal.reason === timeout.reason;
      throw new GroqError(timedOut ? 'GROQ_TIMEOUT' : 'GROQ_CANCELLED', metadata);
    }
    throw new GroqError('GROQ_NETWORK_ERROR', metadata);
  }
}
