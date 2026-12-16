import { CHAPTER_BY_ID, matchChapterId, PHYSICS_CHAPTERS } from '../data/physicsCatalog';
import {
  buildPresetSubtopicsPromptBlock,
  matchSubtopic,
} from '../data/subtopicMatcher';
import {
  AppSettings,
  CachedGeminiSolution,
  CognitiveFocus,
  COGNITIVE_FOCUS_LABELS,
  DiagramType,
  DifficultyLevel,
  EXAM_LABELS,
  ExamSource,
  GeneratedSolutionDiagram,
  getEffectiveFastModel,
  getEffectiveImageModel,
  getEffectiveSolverModel,
  OptionKey,
  PhysicsQuestion,
  QuestionDiagram,
  SolutionDiagramSpec,
} from '../types/models';
import { base64ToBlob, blobToBase64 } from '../utils/imageCompression';
import { sanitizeSvg } from '../utils/sanitizeSvg';
import { phyzixDb } from './db';

const GEMINI_API_BASE =
  'https://generativelanguage.googleapis.com/v1beta/models';

export const SOLVER_MAX_OUTPUT_TOKENS = 16384;
export const TEST_GEN_MAX_OUTPUT_TOKENS = 16384;

interface GeminiPart {
  text?: string;
  thought?: boolean;
  inlineData?: {
    mimeType?: string;
    data?: string;
  };
  inline_data?: {
    mime_type?: string;
    data?: string;
  };
}

interface GeminiCandidate {
  finishReason?: string;
  content?: {
    parts?: GeminiPart[];
  };
}

interface GeminiGenerateResponse {
  candidates?: GeminiCandidate[];
  promptFeedback?: {
    blockReason?: string;
  };
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

export class GeminiApiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'GeminiApiError';
    this.status = status;
  }
}

function assertApiKey(settings: AppSettings): string {
  const key = settings.geminiApiKey.trim();
  if (!key) {
    throw new GeminiApiError(
      'Gemini API key is missing. Add your key in Library → Gemini API Settings.',
      401,
    );
  }
  return key;
}

function buildGenerateUrl(modelId: string): string {
  return `${GEMINI_API_BASE}/${encodeURIComponent(modelId)}:generateContent`;
}

/**
 * Safely filters out thinking parts (`part.thought === true`) and joins ALL
 * remaining string text parts (never `.find()`). Also detects `MAX_TOKENS`.
 */
export function extractJoinedTextFromGeminiResponse(
  payload: GeminiGenerateResponse,
): string {
  const candidate = payload.candidates?.[0];
  if (!candidate) {
    const block = payload.promptFeedback?.blockReason;
    throw new GeminiApiError(
      block
        ? `Gemini blocked the response (${block}).`
        : 'Gemini returned no candidate response.',
    );
  }

  if (candidate.finishReason === 'MAX_TOKENS') {
    throw new GeminiApiError(
      'Gemini output reached MAX_TOKENS and was truncated. Retry or switch to a faster model in Library Settings.',
    );
  }

  const parts = candidate.content?.parts ?? [];
  const joined = parts
    .filter((part) => !part.thought && typeof part.text === 'string')
    .map((part) => part.text as string)
    .join('');

  if (!joined.trim()) {
    throw new GeminiApiError('Gemini returned an empty text payload.');
  }

  return joined;
}

function parseJsonPayload<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(unfenced) as T;
  } catch {
    const firstBrace = unfenced.indexOf('{');
    const lastBrace = unfenced.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(unfenced.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new GeminiApiError(
      'Could not parse structured JSON returned by Gemini.',
    );
  }
}

async function callGeminiRest(
  modelId: string,
  apiKey: string,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<GeminiGenerateResponse> {
  const response = await fetch(buildGenerateUrl(modelId), {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify(body),
  });

  const text = await response.text();
  let parsed: GeminiGenerateResponse | null = null;
  try {
    parsed = JSON.parse(text) as GeminiGenerateResponse;
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const detail =
      parsed?.error?.message ||
      text.slice(0, 260) ||
      `HTTP ${response.status}`;
    throw new GeminiApiError(
      `Gemini (${modelId}) HTTP ${response.status}: ${detail}`,
      response.status,
    );
  }

  if (!parsed) {
    throw new GeminiApiError(`Gemini (${modelId}) returned invalid JSON.`);
  }
  return parsed;
}

interface AttachedDiagramPayload {
  inlineParts: GeminiPart[];
  svgContextText: string;
}

async function resolveQuestionDiagramAttachments(
  diagrams?: QuestionDiagram[],
): Promise<AttachedDiagramPayload> {
  if (!diagrams || diagrams.length === 0) {
    return { inlineParts: [], svgContextText: '' };
  }

  const inlineParts: GeminiPart[] = [];
  const svgSnippets: string[] = [];

  for (const diag of diagrams) {
    if (diag.source === 'indexeddb_blob' && diag.blobKey) {
      const stored = await phyzixDb.getMediaBlob(diag.blobKey);
      if (stored) {
        const base64 = await blobToBase64(stored.blob);
        inlineParts.push({
          inlineData: {
            mimeType: stored.mimeType || 'image/jpeg',
            data: base64,
          },
        });
      }
    } else if (diag.source === 'static_url' && diag.url) {
      try {
        const res = await fetch(diag.url);
        if (res.ok) {
          const blob = await res.blob();
          const base64 = await blobToBase64(blob);
          inlineParts.push({
            inlineData: {
              mimeType: diag.mimeType || blob.type || 'image/png',
              data: base64,
            },
          });
        }
      } catch {
        // Ignore offline/unfetchable static diagram URL
      }
    } else if (diag.source === 'inline_svg' && diag.svg) {
      svgSnippets.push(
        `Caption: ${diag.caption || 'Question figure'}\nSVG:\n${diag.svg}`,
      );
    }
  }

  return {
    inlineParts,
    svgContextText:
      svgSnippets.length > 0
        ? `\n\nAttached Question Vector Diagram(s):\n${svgSnippets.join('\n---\n')}`
        : '',
  };
}

function buildDarkThemeDiagramPrompt(
  spec: Pick<SolutionDiagramSpec, 'title' | 'diagramType' | 'caption' | 'imagePrompt'>,
  question: PhysicsQuestion,
): string {
  return [
    `Create a crystal-clear, publication-grade JEE/NEET physics textbook ${spec.diagramType.toUpperCase()} diagram titled "${spec.title}".`,
    `Style requirements (STRICT):`,
    `- OLED dark matte background (#111318).`,
    `- Crisp white and light-silver (#F5F5F7 / #C8CDD8) body outlines, surfaces, pulleys, mirrors, lenses, and coordinate axes.`,
    `- High-contrast color-coded vector arrows:`,
    `  * Weight (mg) in coral red (#FF453A)`,
    `  * Normal reaction & Tension (N, T) in iOS blue (#0A84FF)`,
    `  * Friction & Spring forces (f, fs, fk) in amber (#FF9F0A)`,
    `  * Acceleration & Velocity (a, v) in vivid green (#30D158)`,
    `  * Angles & helper geometry in soft teal (#64D2FF)`,
    `- Clean textbook sans-serif math labels with generous margins, zero overlapping text, zero clutter, zero watermarks or logos.`,
    `Problem context: ${question.stemMarkdown.slice(0, 500)}`,
    `Specific illustration instructions: ${spec.imagePrompt}`,
    `Caption target: ${spec.caption}`,
  ].join('\n');
}

function extractImageInlineData(
  payload: GeminiGenerateResponse,
): { data: string; mimeType: string } | null {
  const parts = payload.candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    if (part.thought === true) {
      continue;
    }
    const camel = part.inlineData;
    if (camel?.data) {
      return {
        data: camel.data,
        mimeType: camel.mimeType || 'image/png',
      };
    }
    const snake = part.inline_data;
    if (snake?.data) {
      return {
        data: snake.data,
        mimeType: snake.mime_type || 'image/png',
      };
    }
  }
  return null;
}

function isImageConfig400Error(error: unknown): boolean {
  if (!(error instanceof GeminiApiError)) return false;
  if (error.status !== 400) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes('imageconfig') ||
    msg.includes('imagesize') ||
    msg.includes('image_config') ||
    msg.includes('image_size') ||
    msg.includes('aspectratio') ||
    msg.includes('unknown name')
  );
}

/**
 * Generates an OLED dark-theme physics diagram raster image with the user's
 * selected Gemini image model (default: `gemini-nano-banana-3`), caches the
 * decoded PNG/JPEG Blob into IndexedDB (`mediaBlobs`), and returns its blobKey.
 *
 * Resilient guard: if the image model rejects `imageConfig`/`imageSize` with HTTP 400,
 * retries once with `{ responseModalities: ['IMAGE'] }`.
 */
export async function generatePhysicsDiagramImageWithGemini(params: {
  question: PhysicsQuestion;
  spec: Pick<SolutionDiagramSpec, 'title' | 'diagramType' | 'caption' | 'imagePrompt'>;
  settings: AppSettings;
  referenceInlineParts?: GeminiPart[];
}): Promise<{
  blobKey: string;
  mimeType: string;
  modelUsed: string;
  promptUsed: string;
}> {
  const apiKey = assertApiKey(params.settings);
  const imageModel = getEffectiveImageModel(params.settings);
  const promptUsed = buildDarkThemeDiagramPrompt(params.spec, params.question);

  const referenceParts =
    params.referenceInlineParts ??
    (await resolveQuestionDiagramAttachments(params.question.questionDiagrams))
      .inlineParts;

  const userParts: GeminiPart[] = [
    ...referenceParts,
    { text: promptUsed },
  ];

  const primaryBody = {
    contents: [{ role: 'user', parts: userParts }],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig: {
        aspectRatio: '4:3',
        imageSize: '1K',
      },
    },
  };

  let responsePayload: GeminiGenerateResponse;
  try {
    responsePayload = await callGeminiRest(imageModel, apiKey, primaryBody);
  } catch (err) {
    if (isImageConfig400Error(err)) {
      // Retry once with minimal responseModalities payload
      const fallbackBody = {
        contents: [{ role: 'user', parts: userParts }],
        generationConfig: {
          responseModalities: ['IMAGE'],
        },
      };
      responsePayload = await callGeminiRest(imageModel, apiKey, fallbackBody);
    } else {
      throw err;
    }
  }

  const imagePart = extractImageInlineData(responsePayload);
  if (!imagePart) {
    throw new GeminiApiError(
      `Image model (${imageModel}) did not return an inline image part.`,
    );
  }

  const blob = base64ToBlob(imagePart.data, imagePart.mimeType);
  const blobKey = `sol-diag-${params.question.id}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;

  await phyzixDb.saveMediaBlob({
    blobKey,
    blob,
    mimeType: imagePart.mimeType,
    kind: 'solution_diagram',
  });

  return {
    blobKey,
    mimeType: imagePart.mimeType,
    modelUsed: imageModel,
    promptUsed,
  };
}

function buildMinimalFallbackVectorSvg(
  title: string,
  diagramType: DiagramType,
): string {
  const safeTitle = title.replace(/[<>&"]/g, '').slice(0, 42);
  return sanitizeSvg(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220">` +
      `<rect width="360" height="220" rx="10" fill="#111318"/>` +
      `<line x1="60" y1="175" x2="310" y2="175" stroke="#52525B" stroke-width="2"/>` +
      `<rect x="148" y="92" width="64" height="44" rx="6" fill="#232732" stroke="#F5F5F7" stroke-width="2"/>` +
      `<line x1="180" y1="92" x2="180" y2="38" stroke="#0A84FF" stroke-width="2.6"/>` +
      `<polygon points="180,32 174,44 186,44" fill="#0A84FF"/>` +
      `<text x="190" y="52" fill="#0A84FF" font-size="12" font-family="sans-serif">N / T</text>` +
      `<line x1="180" y1="136" x2="180" y2="192" stroke="#FF453A" stroke-width="2.6"/>` +
      `<polygon points="180,198 174,186 186,186" fill="#FF453A"/>` +
      `<text x="190" y="186" fill="#FF453A" font-size="12" font-family="sans-serif">mg</text>` +
      `<line x1="212" y1="114" x2="278" y2="114" stroke="#30D158" stroke-width="2.6"/>` +
      `<polygon points="284,114 272,108 272,120" fill="#30D158"/>` +
      `<text x="242" y="104" fill="#30D158" font-size="12" font-family="sans-serif">a / F</text>` +
      `<line x1="148" y1="126" x2="92" y2="126" stroke="#FF9F0A" stroke-width="2.4"/>` +
      `<polygon points="86,126 98,120 98,132" fill="#FF9F0A"/>` +
      `<text x="104" y="116" fill="#FF9F0A" font-size="12" font-family="sans-serif">f</text>` +
      `<text x="180" y="210" text-anchor="middle" fill="#A1A1AA" font-size="11" font-family="sans-serif">${safeTitle} (${diagramType.toUpperCase()})</text>` +
      `</svg>`,
  );
}

interface RawSolverPayload {
  finalAnswer: string;
  conceptSummary: string;
  solutionMarkdown: string;
  needsDiagram: boolean;
  diagramSpecs?: SolutionDiagramSpec[];
  keyFormulas: string[];
  commonTrap?: string;
}

const SOLVER_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  required: [
    'finalAnswer',
    'conceptSummary',
    'solutionMarkdown',
    'needsDiagram',
    'diagramSpecs',
    'keyFormulas',
    'commonTrap',
  ],
  properties: {
    finalAnswer: { type: 'STRING' },
    conceptSummary: { type: 'STRING' },
    solutionMarkdown: { type: 'STRING' },
    needsDiagram: { type: 'BOOLEAN' },
    diagramSpecs: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: [
          'title',
          'diagramType',
          'caption',
          'imagePrompt',
          'fallbackSvg',
        ],
        properties: {
          title: { type: 'STRING' },
          diagramType: {
            type: 'STRING',
            enum: ['fbd', 'circuit', 'ray', 'graph', 'geometry', 'vectors'],
          },
          caption: { type: 'STRING' },
          imagePrompt: { type: 'STRING' },
          fallbackSvg: { type: 'STRING' },
        },
      },
    },
    keyFormulas: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    commonTrap: { type: 'STRING' },
  },
};

async function materializeDiagramFromSpec(params: {
  question: PhysicsQuestion;
  spec: SolutionDiagramSpec;
  index: number;
  settings: AppSettings;
  referenceInlineParts: GeminiPart[];
  forceImageMode?: boolean;
}): Promise<GeneratedSolutionDiagram> {
  const { question, spec, index, settings, referenceInlineParts } = params;
  const diagId = `gen-diag-${question.id}-${index}-${Date.now().toString(36)}`;
  const useImageModel = params.forceImageMode ?? settings.diagramMode === 'image';

  if (useImageModel) {
    try {
      const img = await generatePhysicsDiagramImageWithGemini({
        question,
        spec,
        settings,
        referenceInlineParts,
      });
      return {
        id: diagId,
        title: spec.title,
        diagramType: spec.diagramType,
        caption: spec.caption,
        renderKind: 'image_blob',
        blobKey: img.blobKey,
        mimeType: img.mimeType,
        promptUsed: img.promptUsed,
        modelUsed: img.modelUsed,
      };
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : 'Image model request failed';
      const cleanedSvg =
        sanitizeSvg(spec.fallbackSvg || '') ||
        buildMinimalFallbackVectorSvg(spec.title, spec.diagramType);
      return {
        id: diagId,
        title: spec.title,
        diagramType: spec.diagramType,
        caption: spec.caption,
        renderKind: 'inline_svg',
        svg: cleanedSvg,
        promptUsed: spec.imagePrompt,
        modelUsed: getEffectiveSolverModel(settings),
        fallbackNotice: `Displayed instant vector diagram because AI image generation failed (${reason}).`,
      };
    }
  }

  const cleanedSvg =
    sanitizeSvg(spec.fallbackSvg || '') ||
    buildMinimalFallbackVectorSvg(spec.title, spec.diagramType);

  return {
    id: diagId,
    title: spec.title,
    diagramType: spec.diagramType,
    caption: spec.caption,
    renderKind: 'inline_svg',
    svg: cleanedSvg,
    promptUsed: spec.imagePrompt,
    modelUsed: getEffectiveSolverModel(settings),
  };
}

export interface SolveQuestionOptions {
  userSelectedOption?: OptionKey;
  userNumericalInput?: string;
}

/**
 * 1-click multimodal Gemini solver with automatic FBD/physics diagram rendering
 * (Nano Banana 3 raster image Blob cached in IndexedDB, with graceful inline SVG fallback).
 */
export async function solvePhysicsQuestionWithGemini(
  question: PhysicsQuestion,
  settings: AppSettings,
  options: SolveQuestionOptions = {},
): Promise<CachedGeminiSolution> {
  const apiKey = assertApiKey(settings);
  const solverModel = getEffectiveSolverModel(settings);
  const chapterTitle = CHAPTER_BY_ID[question.chapterId]?.title ?? question.chapterId;

  const attachments = await resolveQuestionDiagramAttachments(
    question.questionDiagrams,
  );

  const optionsText =
    question.format === 'mcq' && question.options
      ? `\nOptions:\n${question.options
          .map((o) => `(${o.key}) ${o.markdown}`)
          .join('\n')}`
      : `\nFormat: Numerical Answer${
          question.numericalAnswer?.unit
            ? ` (Unit: ${question.numericalAnswer.unit})`
            : ''
        }`;

  const attemptFeedback =
    options.userSelectedOption &&
    question.correctOption &&
    options.userSelectedOption !== question.correctOption
      ? `\nNote: The student mistakenly picked option (${options.userSelectedOption}). Briefly explain why that misconception occurs in commonTrap.`
      : options.userNumericalInput
        ? `\nStudent numerical attempt: ${options.userNumericalInput}`
        : '';

  const prompt = [
    `You are an elite JEE Main, JEE Advanced, and NEET Physics teacher.`,
    `Solve the following physics problem completely and accurately.`,
    `Exam: ${EXAM_LABELS[question.exam]}${question.year ? ` (${question.year})` : ''}`,
    `Chapter: ${chapterTitle}${question.subtopic ? ` — ${question.subtopic}` : ''}`,
    `\nProblem Statement:\n${question.stemMarkdown}${optionsText}${attemptFeedback}${attachments.svgContextText}`,
    `\nFormatting Rules:`,
    `- Put clean Markdown in solutionMarkdown with sections: ### Given, ### Concept & Setup, ### Step-by-Step Solution, ### Final Answer.`,
    `- Use standard $...$ for inline LaTeX and $$...$$ on its own line for display equations.`,
    `- Set needsDiagram = true whenever a Free Body Diagram (FBD), pulley/incline sketch, force vectors, circuit reduction, ray diagram, or P-V / v-t graph significantly clarifies the solution.`,
    `- For each entry in diagramSpecs (at most 2), supply BOTH:`,
    `  1. imagePrompt: a rich, exact physical layout description for an OLED dark-mode technical diagram generator.`,
    `  2. fallbackSvg: a complete, self-contained dark-theme SVG (<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220"> with #111318 background, crisp #F5F5F7 shapes, #FF453A weight, #0A84FF normal/tension, #FF9F0A friction, #30D158 acceleration/velocity, no <script> or <style>).`,
    `- Keep keyFormulas as concise LaTeX expressions wrapped in $...$.`,
  ].join('\n');

  const response = await callGeminiRest(solverModel, apiKey, {
    contents: [
      {
        role: 'user',
        parts: [...attachments.inlineParts, { text: prompt }],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: SOLVER_MAX_OUTPUT_TOKENS,
      responseMimeType: 'application/json',
      responseSchema: SOLVER_RESPONSE_SCHEMA,
    },
  });

  const rawText = extractJoinedTextFromGeminiResponse(response);
  const parsed = parseJsonPayload<RawSolverPayload>(rawText);

  const specs =
    parsed.needsDiagram && Array.isArray(parsed.diagramSpecs)
      ? parsed.diagramSpecs.slice(0, 2)
      : [];

  const diagrams: GeneratedSolutionDiagram[] = [];
  for (let i = 0; i < specs.length; i += 1) {
    const materialized = await materializeDiagramFromSpec({
      question,
      spec: specs[i],
      index: i,
      settings,
      referenceInlineParts: attachments.inlineParts,
    });
    diagrams.push(materialized);
  }

  const cached: CachedGeminiSolution = {
    questionId: question.id,
    modelUsed: solverModel,
    finalAnswer: parsed.finalAnswer?.trim() || 'See step-by-step derivation',
    conceptSummary: parsed.conceptSummary?.trim() || '',
    solutionMarkdown: parsed.solutionMarkdown?.trim() || '',
    diagrams,
    diagramSpecs: specs,
    keyFormulas: Array.isArray(parsed.keyFormulas)
      ? parsed.keyFormulas.filter((f) => typeof f === 'string' && f.trim())
      : [],
    commonTrap: parsed.commonTrap?.trim() || undefined,
    generatedAt: new Date().toISOString(),
  };

  await phyzixDb.putSolution(cached);
  return cached;
}

function inferDefaultDiagramType(chapterId: string): DiagramType {
  if (chapterId.includes('current') || chapterId.includes('alternating') || chapterId.includes('semiconductor') || chapterId.includes('capacitance')) {
    return 'circuit';
  }
  if (chapterId.includes('optics')) {
    return 'ray';
  }
  if (chapterId.includes('thermo') || chapterId.includes('straight-line') || chapterId.includes('oscillation')) {
    return 'graph';
  }
  if (chapterId.includes('electric') || chapterId.includes('magnet')) {
    return 'vectors';
  }
  return 'fbd';
}

/**
 * 1-tap "Draw FBD / Diagram" or "Regenerate Diagram" action for any question or cached solution.
 */
export async function drawQuestionDiagramWithGemini(
  question: PhysicsQuestion,
  settings: AppSettings,
  existingSolution?: CachedGeminiSolution,
): Promise<CachedGeminiSolution> {
  const attachments = await resolveQuestionDiagramAttachments(
    question.questionDiagrams,
  );
  const defaultType = inferDefaultDiagramType(question.chapterId);
  const existingSpec = existingSolution?.diagramSpecs?.[0];

  const spec: SolutionDiagramSpec = existingSpec ?? {
    title:
      defaultType === 'fbd'
        ? 'Free Body Diagram & Force Resolution'
        : `Physics Diagram (${defaultType.toUpperCase()})`,
    diagramType: defaultType,
    caption: `Generated visual breakdown for ${CHAPTER_BY_ID[question.chapterId]?.shortTitle ?? 'Physics problem'}.`,
    imagePrompt: `Draw the exact labeled ${defaultType} for this problem showing all bodies, axes, angles, and force/field/ray vectors clearly: ${question.stemMarkdown}`,
    fallbackSvg: buildMinimalFallbackVectorSvg(
      CHAPTER_BY_ID[question.chapterId]?.shortTitle ?? 'Physics Diagram',
      defaultType,
    ),
  };

  const diagram = await materializeDiagramFromSpec({
    question,
    spec,
    index: 0,
    settings,
    referenceInlineParts: attachments.inlineParts,
  });

  const updated: CachedGeminiSolution = existingSolution
    ? {
        ...existingSolution,
        diagrams: [
          diagram,
          ...existingSolution.diagrams.slice(1),
        ],
        diagramSpecs: existingSolution.diagramSpecs?.length
          ? existingSolution.diagramSpecs
          : [spec],
        generatedAt: new Date().toISOString(),
      }
    : {
        questionId: question.id,
        modelUsed: diagram.modelUsed || getEffectiveImageModel(settings),
        finalAnswer:
          question.correctOption
            ? `Option (${question.correctOption})`
            : question.numericalAnswer
              ? `${question.numericalAnswer.value} ${question.numericalAnswer.unit ?? ''}`.trim()
              : 'Tap Solve with Gemini for full derivation',
        conceptSummary: 'On-demand Free Body Diagram / visual schematic.',
        solutionMarkdown:
          'Tap **Solve with Gemini** above to generate the full step-by-step LaTeX derivation alongside this diagram.',
        diagrams: [diagram],
        diagramSpecs: [spec],
        keyFormulas: [],
        generatedAt: new Date().toISOString(),
      };

  await phyzixDb.putSolution(updated);
  return updated;
}

export interface VisionOcrExtractedQuestion {
  stemMarkdown: string;
  format: 'mcq' | 'numerical';
  options?: Array<{ key: OptionKey; markdown: string }>;
  correctOption?: OptionKey;
  numericalAnswer?: { value: number; tolerance?: number; unit?: string };
  chapterId: string;
  subtopic?: string;
  originalSubtopic?: string;
  year?: number;
  exam: ExamSource;
  difficulty: DifficultyLevel;
  hasDiagram: boolean;
}

const OCR_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  required: ['stemMarkdown', 'format', 'chapterId', 'exam', 'difficulty', 'hasDiagram'],
  properties: {
    stemMarkdown: { type: 'STRING' },
    format: { type: 'STRING', enum: ['mcq', 'numerical'] },
    options: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['key', 'markdown'],
        properties: {
          key: { type: 'STRING', enum: ['A', 'B', 'C', 'D'] },
          markdown: { type: 'STRING' },
        },
      },
    },
    correctOption: { type: 'STRING', enum: ['A', 'B', 'C', 'D'] },
    numericalValue: { type: 'NUMBER' },
    numericalUnit: { type: 'STRING' },
    chapterId: {
      type: 'STRING',
      enum: PHYSICS_CHAPTERS.map((c) => c.id),
    },
    subtopic: { type: 'STRING' },
    year: { type: 'INTEGER' },
    exam: {
      type: 'STRING',
      enum: ['NEET', 'JEE_MAIN', 'JEE_ADV', 'CUSTOM'],
    },
    difficulty: { type: 'STRING', enum: ['easy', 'medium', 'hard'] },
    hasDiagram: { type: 'BOOLEAN' },
  },
};

export async function extractPyqFromImageWithGemini(params: {
  base64: string;
  mimeType: string;
  settings: AppSettings;
}): Promise<VisionOcrExtractedQuestion> {
  const apiKey = assertApiKey(params.settings);
  const solverModel = getEffectiveSolverModel(params.settings);

  const prompt = [
    `Extract the JEE/NEET Physics question from this screenshot or photo into clean Markdown + LaTeX ($...$ inline, $$...$$ display).`,
    `- Preserve all numbers, units, and mathematical expressions accurately.`,
    `- Map chapterId to the exact matching NCERT chapter ID from the enum.`,
    `- Pick subtopic from the exact canonical preset subtopic list for the chosen chapterId below.`,
    `- Set hasDiagram = true if the image includes a physical figure, circuit, ray diagram, pulley/incline sketch, or graph needed to understand the problem.`,
    `- Only set correctOption if clearly marked or solvable with certainty.`,
    ``,
    buildPresetSubtopicsPromptBlock(),
  ].join('\n');

  const response = await callGeminiRest(solverModel, apiKey, {
    contents: [
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              mimeType: params.mimeType,
              data: params.base64,
            },
          },
          { text: prompt },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: 8192,
      responseMimeType: 'application/json',
      responseSchema: OCR_RESPONSE_SCHEMA,
    },
  });

  const text = extractJoinedTextFromGeminiResponse(response);
  const raw = parseJsonPayload<{
    stemMarkdown: string;
    format: 'mcq' | 'numerical';
    options?: Array<{ key: OptionKey; markdown: string }>;
    correctOption?: OptionKey;
    numericalValue?: number;
    numericalUnit?: string;
    chapterId: string;
    subtopic?: string;
    year?: number;
    exam: ExamSource;
    difficulty: DifficultyLevel;
    hasDiagram: boolean;
  }>(text);

  const stemMarkdown = raw.stemMarkdown?.trim() || '';
  const chapterId = CHAPTER_BY_ID[raw.chapterId]
    ? raw.chapterId
    : matchChapterId(raw.chapterId || raw.subtopic, stemMarkdown);
  const subtopicMatch = matchSubtopic(chapterId, raw.subtopic, stemMarkdown);

  return {
    stemMarkdown,
    format: raw.format === 'numerical' ? 'numerical' : 'mcq',
    options: raw.format === 'mcq' ? raw.options : undefined,
    correctOption: raw.format === 'mcq' ? raw.correctOption : undefined,
    numericalAnswer:
      raw.format === 'numerical' && typeof raw.numericalValue === 'number'
        ? {
            value: raw.numericalValue,
            tolerance: 0.05,
            unit: raw.numericalUnit || undefined,
          }
        : undefined,
    chapterId,
    subtopic: subtopicMatch.subtopic || undefined,
    originalSubtopic: subtopicMatch.originalSubtopic,
    year:
      typeof raw.year === 'number' && raw.year >= 1980 && raw.year <= 2035
        ? raw.year
        : undefined,
    exam: raw.exam || 'JEE_MAIN',
    difficulty: raw.difficulty || 'medium',
    hasDiagram: Boolean(raw.hasDiagram),
  };
}

export interface ExtractedPageQuestion {
  questionNumber?: number;
  stemMarkdown: string;
  format: 'mcq' | 'numerical';
  options?: Array<{ key: OptionKey; markdown: string }>;
  correctOption?: OptionKey;
  numericalAnswer?: { value: number; tolerance?: number; unit?: string };
  answerSource?: 'printed' | 'ai_verified';
  chapterId: string;
  subtopic?: string;
  originalSubtopic?: string;
  year?: number;
  shiftOrPaper?: string;
  exam: ExamSource;
  difficulty: DifficultyLevel;
  hasDiagram: boolean;
  diagramBoxes: Array<{ ymin: number; xmin: number; ymax: number; xmax: number; caption?: string }>;
}

export interface ExtractedPageResult {
  questions: ExtractedPageQuestion[];
  answerKeyEntries: Array<{ questionNumber: number; answer: string }>;
}

function buildMultiPyqPageSchema(chapterOverrideId?: string | null) {
  const pinnedChapter =
    chapterOverrideId && CHAPTER_BY_ID[chapterOverrideId]
      ? CHAPTER_BY_ID[chapterOverrideId]
      : undefined;

  return {
    type: 'OBJECT',
    required: ['questions'],
    properties: {
      questions: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          required: ['stemMarkdown', 'format', 'chapterId', 'exam', 'difficulty', 'hasDiagram'],
          properties: {
            questionNumber: { type: 'INTEGER' },
            stemMarkdown: { type: 'STRING' },
            format: { type: 'STRING', enum: ['mcq', 'numerical'] },
            options: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                required: ['key', 'markdown'],
                properties: {
                  key: { type: 'STRING', enum: ['A', 'B', 'C', 'D'] },
                  markdown: { type: 'STRING' },
                },
              },
            },
            correctOption: { type: 'STRING', enum: ['A', 'B', 'C', 'D'] },
            numericalValue: { type: 'NUMBER' },
            numericalUnit: { type: 'STRING' },
            answerSource: { type: 'STRING', enum: ['printed', 'ai_verified'] },
            chapterId: { type: 'STRING', enum: PHYSICS_CHAPTERS.map((c) => c.id) },
            subtopic: pinnedChapter
              ? { type: 'STRING', enum: pinnedChapter.subtopics }
              : { type: 'STRING' },
            year: { type: 'INTEGER' },
            shiftOrPaper: { type: 'STRING' },
            exam: { type: 'STRING', enum: ['NEET', 'JEE_MAIN', 'JEE_ADV', 'CUSTOM'] },
            difficulty: { type: 'STRING', enum: ['easy', 'medium', 'hard'] },
            hasDiagram: { type: 'BOOLEAN' },
            diagramBoxes: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                required: ['ymin', 'xmin', 'ymax', 'xmax'],
                properties: {
                  ymin: { type: 'NUMBER' },
                  xmin: { type: 'NUMBER' },
                  ymax: { type: 'NUMBER' },
                  xmax: { type: 'NUMBER' },
                  caption: { type: 'STRING' },
                },
              },
            },
          },
        },
      },
      answerKeyEntries: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          required: ['questionNumber', 'answer'],
          properties: {
            questionNumber: { type: 'INTEGER' },
            answer: { type: 'STRING' },
          },
        },
      },
    },
  };
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Extracts EVERY physics question on one scanned PDF page (1- or 2-column Indian PYQ layouts),
 * with normalized (0-1000) figure bounding boxes and any printed answer-key entries.
 */
export async function extractPyqsFromPageImageWithGemini(params: {
  base64: string;
  mimeType: string;
  settings: AppSettings;
  defaultExam?: ExamSource;
  chapterOverrideId?: string | null;
  signal?: AbortSignal;
  retryDelayMs?: number;
}): Promise<ExtractedPageResult> {
  const apiKey = assertApiKey(params.settings);
  const solverModel = getEffectiveSolverModel(params.settings);
  const pinnedChapterId =
    params.chapterOverrideId && CHAPTER_BY_ID[params.chapterOverrideId]
      ? params.chapterOverrideId
      : undefined;

  const prompt = [
    `This image is ONE scanned/printed page from a JEE/NEET Physics previous-year-question (PYQ) paper or book. It may contain MANY questions, in one or two columns.`,
    `Extract EVERY complete physics question on the page into the JSON schema. Rules:`,
    `- stemMarkdown: clean Markdown + LaTeX ($...$ inline, $$...$$ display). Preserve numbers, units, vectors and symbols exactly. Do NOT include the option lines (A/B/C/D or 1/2/3/4) inside the stem and do not include the question number.`,
    `- Options labelled (1)(2)(3)(4) or (a)(b)(c)(d) map to keys A, B, C, D in order. Integer/numerical-answer questions have format "numerical" and no options.`,
    `- questionNumber: the printed number if visible.`,
    `- Skip questions that are cut off at the page edge; skip non-physics (chemistry/maths) questions.`,
    pinnedChapterId
      ? `- Use chapterId "${pinnedChapterId}" and choose subtopic strictly from the allowed preset subtopics listed below.`
      : `- Map chapterId to the best matching NCERT chapter ID from the enum, and pick subtopic from that chapter's canonical preset subtopic list below (if the page shows a printed section heading, map it to the closest preset subtopic).`,
    `- hasDiagram = true only when a figure/circuit/graph/ray diagram is part of the question. Then list diagramBoxes: tight bounding boxes of ONLY the figure (not the text), normalized to a 0-1000 grid with origin at top-left as ymin, xmin, ymax, xmax. Use at most 2 boxes per question.`,
    `- If a correct answer is printed next to the question or marked, set correctOption / numericalValue and answerSource "printed". If you solve it yourself with certainty, use answerSource "ai_verified". Otherwise omit the answer.`,
    `- If the page contains an answer-key table (e.g. "1. (3)  2. (2)  3. 45"), return it in answerKeyEntries with questionNumber and the answer exactly as printed (option digit/letter or number).`,
    `- year / shiftOrPaper / exam only when printed on the page (e.g. "JEE Main 2023 24 Jan Shift 1"). Default exam: ${params.defaultExam ?? 'JEE_MAIN'}.`,
    `- If there are no questions on the page, return {"questions": []}.`,
    ``,
    buildPresetSubtopicsPromptBlock(pinnedChapterId),
  ].join('\n');

  const body = {
    contents: [
      {
        role: 'user',
        parts: [
          { inlineData: { mimeType: params.mimeType, data: params.base64 } },
          { text: prompt },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: 16384,
      responseMimeType: 'application/json',
      responseSchema: buildMultiPyqPageSchema(pinnedChapterId),
    },
  };

  let response: GeminiGenerateResponse | null = null;
  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      response = await callGeminiRest(solverModel, apiKey, body, params.signal);
      break;
    } catch (err) {
      const retriable =
        err instanceof GeminiApiError && (err.status === 429 || err.status === 503);
      if (!retriable || attempt === maxAttempts) throw err;
      await sleepMs(params.retryDelayMs ?? 1800);
    }
  }
  if (!response) throw new GeminiApiError('Gemini returned no response.');

  const text = extractJoinedTextFromGeminiResponse(response);
  const raw = parseJsonPayload<{
    questions?: Array<{
      questionNumber?: number;
      stemMarkdown?: string;
      format?: 'mcq' | 'numerical';
      options?: Array<{ key: OptionKey; markdown: string }>;
      correctOption?: OptionKey;
      numericalValue?: number;
      numericalUnit?: string;
      answerSource?: 'printed' | 'ai_verified';
      chapterId?: string;
      subtopic?: string;
      year?: number;
      shiftOrPaper?: string;
      exam?: ExamSource;
      difficulty?: DifficultyLevel;
      hasDiagram?: boolean;
      diagramBoxes?: Array<{ ymin: number; xmin: number; ymax: number; xmax: number; caption?: string }>;
    }>;
    answerKeyEntries?: Array<{ questionNumber: number; answer: string }>;
  }>(text);

  const questions: ExtractedPageQuestion[] = [];
  for (const q of raw.questions ?? []) {
    const stem = q.stemMarkdown?.trim();
    if (!stem) continue;
    const format = q.format === 'numerical' ? 'numerical' : 'mcq';
    const options =
      format === 'mcq'
        ? (q.options ?? []).filter((o) => o && o.key && o.markdown?.trim())
        : undefined;
    if (format === 'mcq' && (!options || options.length < 2)) continue;
    const resolvedChapterId =
      pinnedChapterId ||
      (q.chapterId && CHAPTER_BY_ID[q.chapterId]
        ? q.chapterId
        : matchChapterId(q.chapterId || q.subtopic, stem));
    const subtopicMatch = matchSubtopic(resolvedChapterId, q.subtopic, stem);
    questions.push({
      questionNumber: typeof q.questionNumber === 'number' ? q.questionNumber : undefined,
      stemMarkdown: stem,
      format,
      options,
      correctOption: format === 'mcq' ? q.correctOption : undefined,
      numericalAnswer:
        format === 'numerical' && typeof q.numericalValue === 'number'
          ? { value: q.numericalValue, tolerance: 0.05, unit: q.numericalUnit || undefined }
          : undefined,
      answerSource: q.answerSource,
      chapterId: resolvedChapterId,
      subtopic: subtopicMatch.subtopic || undefined,
      originalSubtopic: subtopicMatch.originalSubtopic,
      year: typeof q.year === 'number' && q.year >= 1980 && q.year <= 2035 ? q.year : undefined,
      shiftOrPaper: q.shiftOrPaper || undefined,
      exam: q.exam || params.defaultExam || 'JEE_MAIN',
      difficulty: q.difficulty || 'medium',
      hasDiagram: Boolean(q.hasDiagram),
      diagramBoxes: (q.diagramBoxes ?? []).slice(0, 2),
    });
  }

  const answerKeyEntries = (raw.answerKeyEntries ?? []).filter(
    (e) => e && typeof e.questionNumber === 'number' && typeof e.answer === 'string',
  );
  return { questions, answerKeyEntries };
}

export interface GenerateCustomTestParams {
  chapterIds: string[];
  subtopics?: string[];
  examTarget: 'NEET' | 'JEE_MAIN' | 'JEE_ADV';
  difficulty: DifficultyLevel | 'exam_mix';
  questionCount: number;
  focusDimensions: CognitiveFocus[];
}

interface RawGeneratedQuestionItem {
  chapterId: string;
  subtopic?: string;
  format: 'mcq' | 'numerical';
  difficulty: DifficultyLevel;
  focusTags?: CognitiveFocus[];
  stemMarkdown: string;
  options?: Array<{ key: OptionKey; markdown: string }>;
  correctOption?: OptionKey;
  numericalValue?: number;
  numericalUnit?: string;
  diagramSvg?: string;
  diagramCaption?: string;
  officialHint?: string;
}

const TEST_GEN_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  required: ['questions'],
  properties: {
    questions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: [
          'chapterId',
          'format',
          'difficulty',
          'stemMarkdown',
          'officialHint',
        ],
        properties: {
          chapterId: {
            type: 'STRING',
            enum: PHYSICS_CHAPTERS.map((c) => c.id),
          },
          subtopic: { type: 'STRING' },
          format: { type: 'STRING', enum: ['mcq', 'numerical'] },
          difficulty: { type: 'STRING', enum: ['easy', 'medium', 'hard'] },
          focusTags: {
            type: 'ARRAY',
            items: {
              type: 'STRING',
              enum: [
                'concept',
                'calculation',
                'application',
                'diagram_graph',
                'formula_trap',
              ],
            },
          },
          stemMarkdown: { type: 'STRING' },
          options: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              required: ['key', 'markdown'],
              properties: {
                key: { type: 'STRING', enum: ['A', 'B', 'C', 'D'] },
                markdown: { type: 'STRING' },
              },
            },
          },
          correctOption: { type: 'STRING', enum: ['A', 'B', 'C', 'D'] },
          numericalValue: { type: 'NUMBER' },
          numericalUnit: { type: 'STRING' },
          diagramSvg: { type: 'STRING' },
          diagramCaption: { type: 'STRING' },
          officialHint: { type: 'STRING' },
        },
      },
    },
  },
};

export async function generateCustomTestQuestionsWithGemini(
  params: GenerateCustomTestParams,
  settings: AppSettings,
): Promise<PhysicsQuestion[]> {
  const apiKey = assertApiKey(settings);
  const solverModel = getEffectiveSolverModel(settings);

  const chapterSummary = params.chapterIds
    .map((id) => `${id} (${CHAPTER_BY_ID[id]?.title ?? id})`)
    .join(', ');

  const focusSummary =
    params.focusDimensions.length > 0
      ? params.focusDimensions.map((f) => COGNITIVE_FOCUS_LABELS[f]).join(', ')
      : 'Balanced conceptual and numerical physics';

  const subtopicLine =
    params.subtopics && params.subtopics.length > 0
      ? `Prioritize subtopics: ${params.subtopics.join(', ')}.`
      : '';

  const presetSubtopicsHint = params.chapterIds
    .filter((id) => Boolean(CHAPTER_BY_ID[id]))
    .map((id) => buildPresetSubtopicsPromptBlock(id))
    .join('\n');

  const prompt = [
    `Generate exactly ${params.questionCount} original, mathematically double-checked ${EXAM_LABELS[params.examTarget]} Physics questions.`,
    `Target Chapters (use these exact chapterId values): ${chapterSummary}.`,
    subtopicLine,
    presetSubtopicsHint,
    `Difficulty: ${params.difficulty === 'exam_mix' ? 'Realistic exam mix (Easy, Medium, Hard)' : params.difficulty}.`,
    `Cognitive Skill Focus: ${focusSummary}.`,
    `Rules:`,
    `- For NEET, use 100% 4-option MCQs. For JEE Main / JEE Adv, primarily 4-option MCQs with up to 25% numerical-answer questions.`,
    `- Set each question's subtopic to one of the exact preset subtopics listed above for its chapterId.`,
    `- Double-check every calculation and ensure exactly one option matches the verified numerical result.`,
    `- Use clean Markdown + LaTeX ($...$ inline, $$...$$ display).`,
    `- If diagram_graph is requested or helpful, include a crisp dark-mode inline SVG (viewBox="0 0 360 220", #111318 background, high-contrast strokes) in diagramSvg plus diagramCaption.`,
    `- Include a concise step-by-step hint in officialHint.`,
  ]
    .filter(Boolean)
    .join('\n');

  const response = await callGeminiRest(solverModel, apiKey, {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens: TEST_GEN_MAX_OUTPUT_TOKENS,
      responseMimeType: 'application/json',
      responseSchema: TEST_GEN_RESPONSE_SCHEMA,
    },
  });

  const text = extractJoinedTextFromGeminiResponse(response);
  const payload = parseJsonPayload<{ questions: RawGeneratedQuestionItem[] }>(text);

  if (!Array.isArray(payload.questions) || payload.questions.length === 0) {
    throw new GeminiApiError('Gemini did not generate any valid test questions.');
  }

  const now = new Date().toISOString();
  const stamp = Date.now().toString(36);
  const validQuestions: PhysicsQuestion[] = [];

  payload.questions.forEach((item, index) => {
    if (!item.stemMarkdown?.trim()) return;
    const isNumerical =
      item.format === 'numerical' && typeof item.numericalValue === 'number';
    if (!isNumerical && (!item.options || item.options.length < 2)) return;

    const cleanSvg = item.diagramSvg ? sanitizeSvg(item.diagramSvg) : '';
    const diagrams: QuestionDiagram[] | undefined = cleanSvg
      ? [
          {
            id: `ai-q-diag-${stamp}-${index}`,
            source: 'inline_svg',
            svg: cleanSvg,
            caption: item.diagramCaption || 'Question figure',
          },
        ]
      : undefined;

    const resolvedChapterId = CHAPTER_BY_ID[item.chapterId]
      ? item.chapterId
      : params.chapterIds[0] || 'laws-of-motion';
    const subtopicMatch = matchSubtopic(
      resolvedChapterId,
      item.subtopic,
      item.stemMarkdown.trim(),
    );

    validQuestions.push({
      id: `ai-gen-${stamp}-${index}`,
      exam: 'AI_GENERATED',
      chapterId: resolvedChapterId,
      subtopic: subtopicMatch.subtopic || undefined,
      originalSubtopic: subtopicMatch.originalSubtopic,
      format: isNumerical ? 'numerical' : 'mcq',
      difficulty: item.difficulty || 'medium',
      focusTags: item.focusTags?.length
        ? item.focusTags
        : params.focusDimensions,
      stemMarkdown: item.stemMarkdown.trim(),
      options: isNumerical ? undefined : item.options,
      correctOption: isNumerical ? undefined : item.correctOption || 'A',
      numericalAnswer: isNumerical
        ? {
            value: item.numericalValue as number,
            tolerance: 0.05,
            unit: item.numericalUnit || undefined,
          }
        : undefined,
      questionDiagrams: diagrams,
      officialHint: item.officialHint?.trim() || undefined,
      createdAt: now,
      sourcePack: 'ai-generated',
    });
  });

  if (validQuestions.length === 0) {
    throw new GeminiApiError(
      'Generated questions failed validation (missing options or numerical answer).',
    );
  }

  await phyzixDb.putQuestions(validQuestions);
  return validQuestions;
}

const CONCEPT_EXTRACT_SCHEMA = {
  type: 'OBJECT',
  required: ['conceptTitle', 'conceptNoteMarkdown'],
  properties: {
    conceptTitle: { type: 'STRING' },
    conceptNoteMarkdown: { type: 'STRING' },
  },
};

export async function extractConceptNoteWithGemini(params: {
  question: PhysicsQuestion;
  solution?: CachedGeminiSolution;
  settings: AppSettings;
}): Promise<{ conceptTitle: string; conceptNoteMarkdown: string }> {
  const apiKey = assertApiKey(params.settings);
  const fastModel = getEffectiveFastModel(params.settings);

  const prompt = [
    `Distill the single highest-yield physics concept, formula, and exam shortcut from this JEE/NEET question into a crisp revision flashcard note.`,
    `Question: ${params.question.stemMarkdown}`,
    params.solution?.solutionMarkdown
      ? `Solution Reference:\n${params.solution.solutionMarkdown.slice(0, 1800)}`
      : '',
    `Return a short title (<= 8 words) and a compact Markdown + LaTeX note (2-4 bullets, using $...$ for math).`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const response = await callGeminiRest(fastModel, apiKey, {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 2048,
      responseMimeType: 'application/json',
      responseSchema: CONCEPT_EXTRACT_SCHEMA,
    },
  });

  const text = extractJoinedTextFromGeminiResponse(response);
  const parsed = parseJsonPayload<{
    conceptTitle: string;
    conceptNoteMarkdown: string;
  }>(text);

  return {
    conceptTitle: parsed.conceptTitle?.trim() || 'Key Physics Concept',
    conceptNoteMarkdown: parsed.conceptNoteMarkdown?.trim() || '',
  };
}

export async function testGeminiConnection(
  settings: AppSettings,
): Promise<{ ok: boolean; modelUsed: string; message: string }> {
  const apiKey = assertApiKey(settings);
  const solverModel = getEffectiveSolverModel(settings);

  const response = await callGeminiRest(solverModel, apiKey, {
    contents: [
      {
        role: 'user',
        parts: [{ text: 'Reply with OK and nothing else.' }],
      },
    ],
    generationConfig: {
      maxOutputTokens: 64,
      temperature: 0,
    },
  });

  const text = extractJoinedTextFromGeminiResponse(response);
  return {
    ok: true,
    modelUsed: solverModel,
    message: `Connected to ${solverModel} (${text.trim().slice(0, 24)}).`,
  };
}
