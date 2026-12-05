import crypto from 'node:crypto';
import { z } from 'zod';
import type {
  ConversationTurn,
  EvaluateResponse,
  PublicRunState,
  UnderstandingLabel,
} from '../shared/types.js';

const ConversationTurnSchema = z.object({
  role: z.enum(['learner', 'tutor']),
  message: z.string(),
  turn: z.number().int().min(0).max(3),
  responseType: z
    .enum(['hint', 'clarification', 'redirect', 'solution', 'summary'])
    .optional(),
  classification: z
    .enum([
      'correct',
      'partial',
      'incorrect',
      'clarification_needed',
      'off_topic',
      'injection',
      'show_solution',
    ])
    .optional(),
  misconception: z.string().optional(),
});

const InternalRunStateSchema = z.object({
  runId: z.string().min(1),
  turnCount: z.number().int().min(0).max(3),
  hintCount: z.number().int().min(0).max(2),
  clarificationUsed: z.boolean(),
  solutionRevealed: z.boolean(),
  runStatus: z.enum(['active', 'completed']),
  understandingLabel: z
    .enum(['Demonstrated Understanding', 'Developing', 'Getting Started'])
    .nullable(),
  nextStep: z.string().nullable(),
  evidenceSummary: z.string().nullable(),
  revealedTraceStep: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  conversationHistory: z.array(ConversationTurnSchema),
  previousMisconceptions: z.array(z.string()),
  lastProcessedSubmissionId: z.string().nullable(),
  expiresAt: z.number().int().optional(),
});

export interface InternalRunState {
  runId: string;
  turnCount: number;
  hintCount: number;
  clarificationUsed: boolean;
  solutionRevealed: boolean;
  runStatus: 'active' | 'completed';
  understandingLabel: UnderstandingLabel | null;
  nextStep: string | null;
  evidenceSummary: string | null;
  revealedTraceStep: 0 | 1 | 2 | 3;
  conversationHistory: ConversationTurn[];
  previousMisconceptions: string[];
  lastProcessedSubmissionId: string | null;
  expiresAt?: number;
}

const TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const highestTurnByRunId = new Map<string, { turnCount: number; completed: boolean }>();

export function recordRunProgress(
  runId: string,
  turnCount: number,
  completed: boolean,
): void {
  if (highestTurnByRunId.size > 500) {
    const firstKey = highestTurnByRunId.keys().next().value;
    if (firstKey) highestTurnByRunId.delete(firstKey);
  }
  highestTurnByRunId.set(runId, { turnCount, completed });
}

function getSigningSecret(): string {
  const configured = process.env.RUN_STATE_SECRET?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (configured && configured !== 'your_actual_secret') {
    return configured;
  }
  if (process.env.VERCEL === '1' || process.env.NODE_ENV === 'production') {
    throw new Error('RUN_STATE_SECRET or GEMINI_API_KEY must be set in production.');
  }
  return 'mentor-x-local-dev-secret-do-not-use-in-prod';
}

export function createInitialRunState(runId?: string): InternalRunState {
  return {
    runId: runId && runId.trim().length > 0 ? runId.trim() : crypto.randomUUID(),
    turnCount: 0,
    hintCount: 0,
    clarificationUsed: false,
    solutionRevealed: false,
    runStatus: 'active',
    understandingLabel: null,
    nextStep: null,
    evidenceSummary: null,
    revealedTraceStep: 0,
    conversationHistory: [],
    previousMisconceptions: [],
    lastProcessedSubmissionId: null,
    expiresAt: Date.now() + TOKEN_TTL_MS,
  };
}

export function signRunToken(state: InternalRunState): string {
  const withExpiry: InternalRunState = {
    ...state,
    expiresAt: Date.now() + TOKEN_TTL_MS,
  };
  const payload = Buffer.from(JSON.stringify(withExpiry), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyRunToken(token: string): InternalRunState | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const parsed = InternalRunStateSchema.safeParse(decoded);
    if (!parsed.success) return null;
    if (parsed.data.expiresAt && Date.now() > parsed.data.expiresAt) {
      return null;
    }
    const progress = highestTurnByRunId.get(parsed.data.runId);
    if (progress) {
      if (parsed.data.turnCount < progress.turnCount) return null;
      if (progress.completed && parsed.data.runStatus !== 'completed') return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

export function toPublicRunState(state: InternalRunState): PublicRunState {
  return {
    runId: state.runId,
    turnCount: state.turnCount,
    maxTurns: 3,
    hintCount: state.hintCount,
    maxHints: state.clarificationUsed ? 1 : 2,
    clarificationUsed: state.clarificationUsed,
    solutionRevealed: state.solutionRevealed,
    runStatus: state.runStatus,
    understandingLabel: state.understandingLabel,
    nextStep: state.nextStep,
    evidenceSummary: state.evidenceSummary,
    revealedTraceStep: state.revealedTraceStep,
    conversationHistory: state.conversationHistory,
    previousMisconceptions: state.previousMisconceptions,
  };
}

// In-memory short-lived idempotency cache for duplicate submissionIds within the same instance
const idempotencyCache = new Map<string, EvaluateResponse>();

export function getCachedSubmission(
  runId: string,
  submissionId: string,
): EvaluateResponse | undefined {
  return idempotencyCache.get(`${runId}:${submissionId}`);
}

export function setCachedSubmission(
  runId: string,
  submissionId: string,
  response: EvaluateResponse,
): void {
  if (idempotencyCache.size > 500) {
    const firstKey = idempotencyCache.keys().next().value;
    if (firstKey) idempotencyCache.delete(firstKey);
  }
  idempotencyCache.set(`${runId}:${submissionId}`, response);
}
