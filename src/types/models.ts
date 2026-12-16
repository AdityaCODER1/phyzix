export type ExamSource =
  | 'NEET'
  | 'JEE_MAIN'
  | 'JEE_ADV'
  | 'AI_GENERATED'
  | 'CUSTOM';

export type QuestionFormat = 'mcq' | 'numerical';

export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export type CognitiveFocus =
  | 'concept'
  | 'calculation'
  | 'application'
  | 'diagram_graph'
  | 'formula_trap';

export type OptionKey = 'A' | 'B' | 'C' | 'D';

export interface QuestionDiagram {
  id: string;
  source: 'static_url' | 'indexeddb_blob' | 'inline_svg';
  url?: string;
  blobKey?: string;
  svg?: string;
  caption?: string;
  mimeType?: string;
}

export interface QuestionOption {
  key: OptionKey;
  markdown: string;
  diagram?: QuestionDiagram;
}

export interface NumericalAnswer {
  value: number;
  tolerance?: number;
  unit?: string;
}

export interface PhysicsQuestion {
  id: string;
  exam: ExamSource;
  year?: number;
  shiftOrPaper?: string;
  chapterId: string;
  subtopic?: string;
  originalSubtopic?: string;
  format: QuestionFormat;
  difficulty: DifficultyLevel;
  focusTags?: CognitiveFocus[];
  stemMarkdown: string;
  options?: QuestionOption[];
  correctOption?: OptionKey;
  numericalAnswer?: NumericalAnswer;
  questionDiagrams?: QuestionDiagram[];
  officialHint?: string;
  createdAt: string;
  sourcePack?: string;
}

export type DiagramType =
  | 'fbd'
  | 'circuit'
  | 'ray'
  | 'graph'
  | 'geometry'
  | 'vectors';

export interface SolutionDiagramSpec {
  title: string;
  diagramType: DiagramType;
  caption: string;
  imagePrompt: string;
  fallbackSvg?: string;
}

export interface GeneratedSolutionDiagram {
  id: string;
  title: string;
  diagramType: DiagramType;
  caption: string;
  renderKind: 'image_blob' | 'inline_svg';
  blobKey?: string;
  mimeType?: string;
  svg?: string;
  promptUsed?: string;
  modelUsed?: string;
  fallbackNotice?: string;
}

export interface CachedGeminiSolution {
  questionId: string;
  modelUsed: string;
  finalAnswer: string;
  conceptSummary: string;
  solutionMarkdown: string;
  diagrams: GeneratedSolutionDiagram[];
  diagramSpecs?: SolutionDiagramSpec[];
  keyFormulas: string[];
  commonTrap?: string;
  generatedAt: string;
}

export type QuestionAttemptStatus = 'unattempted' | 'correct' | 'wrong';

export interface QuestionUserState {
  questionId: string;
  status: QuestionAttemptStatus;
  lastAttemptedAt?: string;
  attemptsCount: number;
  lastSelectedOption?: OptionKey;
  lastNumericalInput?: string;
  lastTimeSpentSec?: number;
  isDoubt: boolean;
  doubtNote?: string;
  doubtResolved?: boolean;
  isForReview: boolean;
  reviewReason?: string;
  isConceptLearned: boolean;
  conceptTitle?: string;
  conceptNoteMarkdown?: string;
  updatedAt: string;
}

export type TestMode = 'bank_custom' | 'ai_generated';

export interface MarkingScheme {
  label: string;
  correct: number;
  wrong: number;
}

export type BankPoolFilter = 'all' | 'unsolved' | 'wrong_and_doubts';

export interface TestConfig {
  mode: TestMode;
  title: string;
  chapterIds: string[];
  subtopics?: string[];
  exams: ExamSource[];
  poolFilter?: BankPoolFilter;
  questionCount: number;
  durationMinutes: number;
  markingScheme: MarkingScheme;
  focusDimensions?: CognitiveFocus[];
  difficultyMix: DifficultyLevel | 'exam_mix';
}

export interface TestQuestionResponse {
  questionId: string;
  selectedOption?: OptionKey;
  numericalInput?: string;
  markedForReview: boolean;
  visited: boolean;
  timeSpentSec: number;
}

export interface ChapterScoreBreakdown {
  chapterId: string;
  total: number;
  attempted: number;
  correct: number;
  wrong: number;
  accuracyPercent: number;
}

export interface TestAttempt {
  id: string;
  config: TestConfig;
  questionIds: string[];
  responses: Record<string, TestQuestionResponse>;
  startedAt: string;
  submittedAt?: string;
  score?: number;
  maxScore: number;
  correctCount?: number;
  wrongCount?: number;
  unattemptedCount?: number;
  accuracyPercent?: number;
  totalTimeSec?: number;
  chapterBreakdown?: ChapterScoreBreakdown[];
}

export interface MediaBlobRecord {
  blobKey: string;
  mimeType: string;
  blob: Blob;
  kind: 'question_diagram' | 'solution_diagram';
  createdAt: string;
}

export type DiagramRenderMode = 'image' | 'svg';

export interface ModelPreset {
  id: string;
  label: string;
  description: string;
}

export const CUSTOM_MODEL_SENTINEL = '__custom__';

export const SOLVER_MODEL_PRESETS: readonly ModelPreset[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen — Default · Fast & Smart',
    description: 'Balanced speed and multi-step physics reasoning.',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon — Frontier Reasoning',
    description: 'Deeper derivation power for JEE Advanced problems.',
  },
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash — Fast Everyday',
    description: 'Low-latency everyday solver & quick vision checks.',
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon — Max Reasoning',
    description: 'Maximum deliberation for multi-concept Olympiad/Adv derivations.',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite — Ultra-Fast',
    description: 'Lowest latency and token cost.',
  },
  {
    id: CUSTOM_MODEL_SENTINEL,
    label: 'Custom Model ID...',
    description: 'Enter any Gemini text/multimodal model ID manually.',
  },
];

export const FAST_MODEL_PRESETS: readonly ModelPreset[] = [
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash — Default · Fast Utility',
    description: 'Fast concept extraction and lightweight notes.',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    description: 'Balanced smart utility model.',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon — Frontier Reasoning',
    description: 'Frontier reasoning for nuanced concept synthesis.',
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon — Max Reasoning',
    description: 'Maximum reasoning depth.',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite — Ultra-Fast',
    description: 'Fastest & lightest utility extraction.',
  },
  {
    id: CUSTOM_MODEL_SENTINEL,
    label: 'Custom Model ID...',
    description: 'Enter any Gemini model ID manually.',
  },
];

export const IMAGE_MODEL_PRESETS: readonly ModelPreset[] = [
  {
    id: 'gemini-nano-banana-3',
    label: 'Nano Banana 3 — Best for Labeled Diagrams',
    description: 'Flagship FBD, circuit, ray diagram & math typography.',
  },
  {
    id: 'gemini-nano-banana-2.1',
    label: 'Nano Banana 2.1 — Fast Technical Diagrams',
    description: 'Quick crisp technical illustrations.',
  },
  {
    id: 'gemini-3-pro-image',
    label: 'Nano Banana Pro — Complex Text-Heavy Layouts',
    description: 'Best for multi-panel and heavily annotated diagrams.',
  },
  {
    id: 'gemini-3.1-flash-lite-image',
    label: 'Nano Banana 2 Lite — Ultra-Fast Low Cost',
    description: 'Fastest low-cost diagram generation.',
  },
  {
    id: CUSTOM_MODEL_SENTINEL,
    label: 'Custom Image Model ID...',
    description: 'Enter any Gemini image model ID manually.',
  },
];

export interface AppSettings {
  geminiApiKey: string;
  solverModelPreset: string;
  solverCustomModel: string;
  fastModelPreset: string;
  fastCustomModel: string;
  imageModelPreset: string;
  imageCustomModel: string;
  diagramMode: DiagramRenderMode;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  geminiApiKey: '',
  solverModelPreset: 'gemini-4-hydrogen',
  solverCustomModel: '',
  fastModelPreset: 'gemini-3.8-flash',
  fastCustomModel: '',
  imageModelPreset: 'gemini-nano-banana-3',
  imageCustomModel: '',
  diagramMode: 'image',
};

export function resolveEffectiveModelId(
  preset: string,
  customId: string,
  fallback: string,
): string {
  if (preset === CUSTOM_MODEL_SENTINEL) {
    const cleaned = customId.trim();
    return cleaned.length > 0 ? cleaned : fallback;
  }
  const trimmed = preset.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

export function getEffectiveSolverModel(settings: AppSettings): string {
  return resolveEffectiveModelId(
    settings.solverModelPreset,
    settings.solverCustomModel,
    'gemini-4-hydrogen',
  );
}

export function getEffectiveFastModel(settings: AppSettings): string {
  return resolveEffectiveModelId(
    settings.fastModelPreset,
    settings.fastCustomModel,
    'gemini-3.8-flash',
  );
}

export function getEffectiveImageModel(settings: AppSettings): string {
  return resolveEffectiveModelId(
    settings.imageModelPreset,
    settings.imageCustomModel,
    'gemini-nano-banana-3',
  );
}

export const EXAM_LABELS: Record<ExamSource, string> = {
  NEET: 'NEET',
  JEE_MAIN: 'JEE Main',
  JEE_ADV: 'JEE Adv',
  AI_GENERATED: 'AI Custom',
  CUSTOM: 'Custom',
};

export const COGNITIVE_FOCUS_LABELS: Record<CognitiveFocus, string> = {
  concept: 'Conceptual',
  calculation: 'Calculation',
  application: 'Application',
  diagram_graph: 'Diagram / FBD / Graph',
  formula_trap: 'Formula Traps',
};

export const MARKING_SCHEMES: Record<'exam' | 'practice', MarkingScheme> = {
  exam: { label: '+4 / -1 Exam', correct: 4, wrong: -1 },
  practice: { label: '+1 / 0 Practice', correct: 1, wrong: 0 },
};

export function createDefaultQuestionState(
  questionId: string,
): QuestionUserState {
  return {
    questionId,
    status: 'unattempted',
    attemptsCount: 0,
    isDoubt: false,
    doubtResolved: false,
    isForReview: false,
    isConceptLearned: false,
    updatedAt: new Date().toISOString(),
  };
}
