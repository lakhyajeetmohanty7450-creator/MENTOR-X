import crypto from 'node:crypto';
import { z } from 'zod';
import type {
  ConversationTurn,
  CustomExerciseState,
  PracticeMode,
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

const CustomExerciseSchema = z.object({
  array: z.array(z.number().int()).min(1).max(30),
  target: z.number().int(),
});

const InternalRunStateSchema = z.object({
  mode: z.enum(['official', 'custom']).default('official'),
  customExercise: CustomExerciseSchema.optional(),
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
  revealedTraceStep: z.number().int().min(0).max(10),
  conversationHistory: z.array(ConversationTurnSchema),
  previousMisconceptions: z.array(z.string()),
  lastProcessedSubmissionId: z.string().nullable(),
  expiresAt: z.number().int().positive(),
});

export interface InternalRunState {
  mode: PracticeMode;
  customExercise?: CustomExerciseState;
  runId: string;
  turnCount: number;
  hintCount: number;
  clarificationUsed: boolean;
  solutionRevealed: boolean;
  runStatus: 'active' | 'completed';
  understandingLabel: UnderstandingLabel | null;
  nextStep: string | null;
  evidenceSummary: string | null;
  revealedTraceStep: number;
  conversationHistory: ConversationTurn[];
  previousMisconceptions: string[];
  lastProcessedSubmissionId: string | null;
  expiresAt: number;
}

export const TOKEN_TTL_SECONDS = 2 * 60 * 60; // 2 hours
const TOKEN_TTL_MS = TOKEN_TTL_SECONDS * 1000;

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

export function createInitialRunState(
  runId?: string,
  mode: PracticeMode = 'official',
  customExercise?: CustomExerciseState,
): InternalRunState {
  const defaultId =
    mode === 'custom' ? `custom_${crypto.randomUUID()}` : crypto.randomUUID();
  return {
    mode,
    ...(customExercise ? { customExercise } : {}),
    runId: runId && runId.trim().length > 0 ? runId.trim() : defaultId,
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

export function signHmacPayload(data: unknown): string {
  const payload = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyHmacPayload(token: string): unknown | null {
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
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

export function signRunToken(state: InternalRunState): string {
  const withExpiry: InternalRunState = {
    ...state,
    expiresAt: Date.now() + TOKEN_TTL_MS,
  };
  return signHmacPayload(withExpiry);
}

export function verifyRunToken(token: string): InternalRunState | null {
  const decoded = verifyHmacPayload(token);
  if (!decoded) return null;
  const parsed = InternalRunStateSchema.safeParse(decoded);
  if (!parsed.success) return null;
  if (Date.now() > parsed.data.expiresAt) {
    return null;
  }
  return parsed.data;
}

export function toPublicRunState(state: InternalRunState): PublicRunState {
  return {
    mode: state.mode,
    ...(state.customExercise ? { customExercise: state.customExercise } : {}),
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
