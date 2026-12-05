import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import type { TutorAIOutput } from '../shared/types.js';

const StepEvalEnum = z.enum(['correct', 'incorrect', 'missing', 'not_applicable']);

export const TutorAIOutputSchema = z.object({
  classification: z.enum([
    'correct',
    'partial',
    'incorrect',
    'clarification_needed',
    'off_topic',
    'injection',
    'show_solution',
  ]),
  reasoning_evaluation: z.object({
    initial_boundaries: StepEvalEnum,
    mid_calculation: StepEvalEnum,
    comparison_logic: StepEvalEnum,
    boundary_updates: StepEvalEnum,
    final_index: StepEvalEnum,
    inspection_count: StepEvalEnum,
  }),
  misconception: z.string().trim().min(1),
  response_type: z.enum(['hint', 'clarification', 'redirect', 'solution', 'summary']),
  tutor_message: z.string().trim().min(1),
  understanding_label: z
    .enum(['Demonstrated Understanding', 'Developing', 'Getting Started'])
    .nullable(),
  next_step: z.string().nullable(),
});

export const TUTOR_RESPONSE_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'classification',
    'reasoning_evaluation',
    'misconception',
    'response_type',
    'tutor_message',
    'understanding_label',
    'next_step',
  ],
  properties: {
    classification: {
      type: 'string',
      enum: [
        'correct',
        'partial',
        'incorrect',
        'clarification_needed',
        'off_topic',
        'injection',
        'show_solution',
      ],
    },
    reasoning_evaluation: {
      type: 'object',
      additionalProperties: false,
      required: [
        'initial_boundaries',
        'mid_calculation',
        'comparison_logic',
        'boundary_updates',
        'final_index',
        'inspection_count',
      ],
      properties: {
        initial_boundaries: {
          type: 'string',
          enum: ['correct', 'incorrect', 'missing', 'not_applicable'],
        },
        mid_calculation: {
          type: 'string',
          enum: ['correct', 'incorrect', 'missing', 'not_applicable'],
        },
        comparison_logic: {
          type: 'string',
          enum: ['correct', 'incorrect', 'missing', 'not_applicable'],
        },
        boundary_updates: {
          type: 'string',
          enum: ['correct', 'incorrect', 'missing', 'not_applicable'],
        },
        final_index: {
          type: 'string',
          enum: ['correct', 'incorrect', 'missing', 'not_applicable'],
        },
        inspection_count: {
          type: 'string',
          enum: ['correct', 'incorrect', 'missing', 'not_applicable'],
        },
      },
    },
    misconception: { type: 'string' },
    response_type: {
      type: 'string',
      enum: ['hint', 'clarification', 'redirect', 'solution', 'summary'],
    },
    tutor_message: { type: 'string' },
    understanding_label: {
      type: ['string', 'null'],
      enum: ['Demonstrated Understanding', 'Developing', 'Getting Started', null],
    },
    next_step: { type: ['string', 'null'] },
  },
} as const;

export class ProviderError extends Error {
  readonly code: 'PROVIDER_ERROR' | 'INVALID_AI_OUTPUT';
  readonly retryable: boolean;

  constructor(
    message: string,
    code: 'PROVIDER_ERROR' | 'INVALID_AI_OUTPUT' = 'PROVIDER_ERROR',
    retryable = true,
  ) {
    super(message);
    this.name = 'ProviderError';
    this.code = code;
    this.retryable = retryable;
  }
}

export type AIEvaluator = (params: {
  systemPrompt: string;
  userPrompt: string;
  timeoutMs?: number;
}) => Promise<TutorAIOutput>;

function extractInteractionText(interaction: object): string | undefined {
  if ('output_text' in interaction && typeof interaction.output_text === 'string') {
    return interaction.output_text;
  }
  if ('steps' in interaction && Array.isArray(interaction.steps)) {
    const texts: string[] = [];
    for (const step of interaction.steps) {
      if (
        step &&
        typeof step === 'object' &&
        'type' in step &&
        step.type === 'model_output' &&
        'content' in step &&
        Array.isArray(step.content)
      ) {
        for (const part of step.content) {
          if (part && typeof part === 'object' && 'text' in part && typeof part.text === 'string') {
            texts.push(part.text);
          }
        }
      }
    }
    if (texts.length > 0) return texts.join('');
  }
  if ('outputs' in interaction && Array.isArray(interaction.outputs)) {
    const texts: string[] = [];
    for (const out of interaction.outputs) {
      if (out && typeof out === 'object' && 'text' in out && typeof out.text === 'string') {
        texts.push(out.text);
      }
    }
    if (texts.length > 0) return texts.join('');
  }
  return undefined;
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const MODEL_COOLDOWN_MS = 5 * 60 * 1000;
const modelCooldownUntil = new Map<string, number>();

function logGeminiDiagnostic(info: {
  requestStart: string;
  model: string;
  durationMs: number;
  httpStatus: number | string;
  errorCategory: string;
  timeoutSource: string;
}): void {
  console.info(
    `[MENTOR-X Gemini] start=${info.requestStart} model=${info.model} durationMs=${info.durationMs} httpStatus=${info.httpStatus} errorCategory=${info.errorCategory} timeoutSource=${info.timeoutSource}`,
  );
}

async function callModelOnce(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  timeoutMs: number;
}): Promise<TutorAIOutput> {
  const { apiKey, model, systemPrompt, userPrompt, timeoutMs } = params;
  const requestStart = new Date().toISOString();
  const t0 = Date.now();

  const client = new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: timeoutMs,
      retryOptions: { attempts: 1 },
    },
  });

  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
  let timedOutByRace = false;

  try {
    const apiPromise = client.interactions.create({
      model,
      system_instruction: systemPrompt,
      input: userPrompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: TUTOR_RESPONSE_JSON_SCHEMA,
      },
    });

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        timedOutByRace = true;
        reject(
          new ProviderError(
            'The AI tutor request timed out. Your turn was not consumed — please retry.',
            'PROVIDER_ERROR',
            true,
          ),
        );
      }, timeoutMs);
    });

    const interaction = await Promise.race([apiPromise, timeoutPromise]);
    const rawText = extractInteractionText(interaction);

    if (!rawText || typeof rawText !== 'string') {
      logGeminiDiagnostic({
        requestStart,
        model,
        durationMs: Date.now() - t0,
        httpStatus: 200,
        errorCategory: 'empty_output',
        timeoutSource: 'none',
      });
      throw new ProviderError(
        'The AI tutor returned an empty response. Your turn was not consumed — please retry.',
        'INVALID_AI_OUTPUT',
        true,
      );
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(extractJsonText(rawText));
    } catch {
      logGeminiDiagnostic({
        requestStart,
        model,
        durationMs: Date.now() - t0,
        httpStatus: 200,
        errorCategory: 'invalid_json',
        timeoutSource: 'none',
      });
      throw new ProviderError(
        'The AI tutor returned malformed JSON. Your turn was not consumed — please retry.',
        'INVALID_AI_OUTPUT',
        true,
      );
    }

    const validated = TutorAIOutputSchema.safeParse(parsedJson);
    if (!validated.success) {
      logGeminiDiagnostic({
        requestStart,
        model,
        durationMs: Date.now() - t0,
        httpStatus: 200,
        errorCategory: 'schema_validation',
        timeoutSource: 'none',
      });
      throw new ProviderError(
        'The AI tutor response failed schema validation. Your turn was not consumed — please retry.',
        'INVALID_AI_OUTPUT',
        true,
      );
    }

    logGeminiDiagnostic({
      requestStart,
      model,
      durationMs: Date.now() - t0,
      httpStatus: 200,
      errorCategory: 'none',
      timeoutSource: 'none',
    });
    return validated.data;
  } catch (err) {
    const durationMs = Date.now() - t0;
    if (err instanceof ProviderError) {
      if (timedOutByRace) {
        logGeminiDiagnostic({
          requestStart,
          model,
          durationMs,
          httpStatus: 504,
          errorCategory: 'timeout',
          timeoutSource: 'gemini_client_race',
        });
      }
      throw err;
    }

    const status = (err as { status?: number })?.status ?? 'unknown';
    const isAbort =
      (err as { name?: string })?.name === 'AbortError' ||
      String((err as { message?: string })?.message || '').toLowerCase().includes('timeout');

    if (status === 429) {
      logGeminiDiagnostic({
        requestStart,
        model,
        durationMs,
        httpStatus: 429,
        errorCategory: 'rate_limit',
        timeoutSource: 'none',
      });
      throw new ProviderError(
        'AI tutor rate limit reached. Your turn was not consumed — please wait a moment and retry.',
        'PROVIDER_ERROR',
        true,
      );
    }

    logGeminiDiagnostic({
      requestStart,
      model,
      durationMs,
      httpStatus: status,
      errorCategory: isAbort ? 'timeout' : 'provider_error',
      timeoutSource: isAbort ? 'sdk_http_timeout' : 'none',
    });

    throw new ProviderError(
      isAbort
        ? 'The AI tutor request timed out. Your turn was not consumed — please retry.'
        : 'Unable to reach the AI tutor service. Your turn was not consumed — please retry.',
      'PROVIDER_ERROR',
      true,
    );
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
  }
}

export const evaluateWithGemini: AIEvaluator = async ({
  systemPrompt,
  userPrompt,
  timeoutMs = 25000,
}) => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'your_actual_secret') {
    throw new ProviderError(
      'AI tutor service is not configured (missing GEMINI_API_KEY).',
      'PROVIDER_ERROR',
      false,
    );
  }

  const primaryModel = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const hasFallback = primaryModel !== FALLBACK_GEMINI_MODEL;
  const cooldownExpiry = modelCooldownUntil.get(primaryModel) ?? 0;
  const primaryInCooldown = hasFallback && Date.now() < cooldownExpiry;

  if (primaryInCooldown) {
    return await callModelOnce({
      apiKey,
      model: FALLBACK_GEMINI_MODEL,
      systemPrompt,
      userPrompt,
      timeoutMs,
    });
  }

  const primaryTimeoutMs = hasFallback ? Math.min(timeoutMs, 10000) : timeoutMs;

  try {
    return await callModelOnce({
      apiKey,
      model: primaryModel,
      systemPrompt,
      userPrompt,
      timeoutMs: primaryTimeoutMs,
    });
  } catch (err) {
    // If the primary model hit a 429 rate limit or timed out (e.g. SDK 429 backoff),
    // put it in a 5-minute cooldown and immediately use gemini-3.5-flash-lite.
    if (
      hasFallback &&
      err instanceof ProviderError &&
      err.code === 'PROVIDER_ERROR' &&
      err.retryable
    ) {
      modelCooldownUntil.set(primaryModel, Date.now() + MODEL_COOLDOWN_MS);
      return await callModelOnce({
        apiKey,
        model: FALLBACK_GEMINI_MODEL,
        systemPrompt,
        userPrompt,
        timeoutMs,
      });
    }
    throw err;
  }
};
