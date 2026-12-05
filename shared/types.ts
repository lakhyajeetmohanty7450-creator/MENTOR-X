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

export type SolutionLanguage = 'python' | 'java' | 'cpp' | 'c' | 'javascript';

export interface SolutionTemplate {
  language: SolutionLanguage;
  label: string;
  code: string;
  explanation: string;
  timeComplexity: 'O(log n)';
  spaceComplexity: 'O(1)';
}

export type AssessmentPhase = 'pre' | 'post';

export type LearningObjectiveId =
  | 'initial_boundaries'
  | 'mid_calculation'
  | 'comparison_logic'
  | 'boundary_updates'
  | 'final_index'
  | 'sorted_rationale';

export interface AssessmentQuestionPublic {
  id: LearningObjectiveId;
  objectiveLabel: string;
  prompt: string;
  options: { id: string; text: string }[];
}

export interface AssessmentSubmission {
  phase: AssessmentPhase;
  answers: Partial<Record<LearningObjectiveId, string>>;
  durationSeconds?: number | null;
}

export interface SessionEvaluationContext {
  hintsUsed: number;
  misconceptionsDetected: number;
  completedWithoutSolution: boolean;
  sessionCompleted: boolean;
}

export interface LearningEvaluationResult {
  evalSessionId: string;
  phase: AssessmentPhase;
  score: number;
  totalObjectives: 6;
  answeredCount: number;
  complete: boolean;
  objectiveResults: Record<LearningObjectiveId, boolean>;
  preScore?: number;
  postScore?: number;
  learningGain?: number | null;
  normalizedGain?: number | null;
  hintsUsed: number;
  misconceptionsDetected: number;
  completedWithoutSolution: boolean;
  sessionCompleted: boolean;
  completionTimeSeconds: number | null;
  privacyNotice: string;
}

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

export type PracticeMode = 'official' | 'custom';

export interface CustomExerciseState {
  array: number[];
  target: number;
}

export interface PublicRunState {
  mode: PracticeMode;
  customExercise?: CustomExerciseState;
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
  revealedTraceStep: number;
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
  solutionTemplates?: SolutionTemplate[];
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
