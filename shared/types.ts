export type Classification =
  | 'correct'
  | 'partial'
  | 'incorrect'
  | 'clarification_needed'
  | 'off_topic'
  | 'injection'
  | 'show_solution';

export type StepEvaluation = 'correct' | 'incorrect' | 'missing' | 'not_applicable';

export interface ReasoningEvaluation {
  initial_boundaries: StepEvaluation;
  mid_calculation: StepEvaluation;
  comparison_logic: StepEvaluation;
  boundary_updates: StepEvaluation;
  final_index: StepEvaluation;
  inspection_count: StepEvaluation;
}

export type ResponseType = 'hint' | 'clarification' | 'redirect' | 'solution' | 'summary';

export type UnderstandingLabel =
  | 'Demonstrated Understanding'
  | 'Developing'
  | 'Getting Started';

export interface TutorAIOutput {
  classification: Classification;
  reasoning_evaluation: ReasoningEvaluation;
  misconception: string;
  response_type: ResponseType;
  tutor_message: string;
  understanding_label: UnderstandingLabel | null;
  next_step: string | null;
}

export interface ConversationTurn {
  role: 'learner' | 'tutor';
  message: string;
  turn: number;
  responseType?: ResponseType;
  classification?: Classification;
  misconception?: string;
}

export type RunStatus = 'active' | 'completed';

export interface PublicRunState {
  runId: string;
  turnCount: number;
  maxTurns: 3;
  hintCount: number;
  maxHints: number;
  clarificationUsed: boolean;
  solutionRevealed: boolean;
  runStatus: RunStatus;
  understandingLabel: UnderstandingLabel | null;
  nextStep: string | null;
  evidenceSummary: string | null;
  revealedTraceStep: 0 | 1 | 2 | 3;
  conversationHistory: ConversationTurn[];
  previousMisconceptions: string[];
}

export interface EvaluateResponse {
  ok: true;
  runToken: string;
  runState: PublicRunState;
  tutorResponse: {
    classification: Classification;
    reasoningEvaluation: ReasoningEvaluation;
    misconception: string;
    responseType: ResponseType;
    tutorMessage: string;
    understandingLabel: UnderstandingLabel | null;
    nextStep: string | null;
    isFallback: boolean;
    fallbackReason?: string;
  };
}

export interface ErrorResponse {
  ok: false;
  error: string;
  code:
    | 'INVALID_REQUEST'
    | 'INVALID_RUN_TOKEN'
    | 'RUN_COMPLETED'
    | 'PROVIDER_ERROR'
    | 'INVALID_AI_OUTPUT'
    | 'INTERNAL_ERROR';
  retryable: boolean;
}
