import { PHYSICS_CHAPTERS } from '../data/physicsCatalog';
import {
  autocategorizeImportedSubtopics,
  matchSubtopic,
  type SubtopicMappingSummary,
} from '../data/subtopicMatcher';
import type { AppSettings, ExamSource, PhysicsQuestion, QuestionDiagram } from '../types/models';
import {
  canvasToPageJpegPayload,
  compressImageForUpload,
  cropDiagramFromCanvas,
} from '../utils/imageCompression';
import { phyzixDb } from './db';
import { extractPyqsFromPageImageWithGemini, type ExtractedPageQuestion } from './gemini';
import { computeStemFingerprint } from './importers';

export interface PdfImportStats {
  imported: number;
  diagramsCropped: number;
  answerKeysMatched: number;
  duplicatesSkipped: number;
  subtopicsMapped: number;
  pagesProcessed: number;
  pagesFailed: number;
}

export interface PdfImportProgress {
  fileName: string;
  fileIndex: number;
  fileCount: number;
  pageNumber: number;
  pageCountInRange: number;
  pageOrdinal: number;
  stats: PdfImportStats;
  message?: string;
}

export interface PdfImportOptions {
  files: File[];
  settings: AppSettings;
  defaultExam: ExamSource;
  /** 'auto' (or undefined) lets Gemini map each question to a chapter. */
  chapterOverrideId?: string | null;
  pageRangeSpec?: string;
  existingQuestions: PhysicsQuestion[];
  signal?: AbortSignal;
  onProgress?: (progress: PdfImportProgress) => void;
  /** Called after each page with the newly added (or answer-updated) questions. */
  onQuestionsBatchImported?: (questions: PhysicsQuestion[]) => Promise<void> | void;
}

export interface PdfImportResult {
  stats: PdfImportStats;
  questions: PhysicsQuestion[];
  subtopicMappings: SubtopicMappingSummary[];
  errors: string[];
  aborted: boolean;
}

/** "1-5, 8" -> [1,2,3,4,5,8]; blank = all pages. Clamped, deduped, sorted. */
export function parsePageRangeSpec(spec: string | undefined, totalPages: number): number[] {
  const all = Array.from({ length: totalPages }, (_, i) => i + 1);
  const trimmed = (spec ?? '').trim();
  if (!trimmed) return all;
  const pages = new Set<number>();
  for (const part of trimmed.split(/[,;\s]+/)) {
    if (!part) continue;
    const m = part.match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (!m) continue;
    let a = parseInt(m[1], 10);
    let b = m[2] ? parseInt(m[2], 10) : a;
    if (a > b) [a, b] = [b, a];
    for (let p = Math.max(1, a); p <= Math.min(totalPages, b); p += 1) pages.add(p);
  }
  return [...pages].sort((x, y) => x - y);
}

const OPTION_KEYS = ['A', 'B', 'C', 'D'] as const;

/** Parses an answer-key cell like "(3)", "C", "b", "45", "12.5" for the given question. */
export function resolveAnswerForQuestion(
  answer: string,
  q: Pick<PhysicsQuestion, 'format'>,
): Pick<PhysicsQuestion, 'correctOption' | 'numericalAnswer'> | null {
  const cleaned = answer
    .trim()
    .replace(/[()[\]]/g, '')
    .replace(/\.$/, '')
    .trim();
  if (!cleaned) return null;
  if (q.format === 'mcq') {
    if (/^[a-dA-D]$/.test(cleaned)) {
      return { correctOption: cleaned.toUpperCase() as 'A' | 'B' | 'C' | 'D' };
    }
    if (/^[1-4]$/.test(cleaned)) {
      return { correctOption: OPTION_KEYS[parseInt(cleaned, 10) - 1] };
    }
    return null;
  }
  const num = parseFloat(cleaned);
  if (Number.isFinite(num)) {
    return { numericalAnswer: { value: num, tolerance: 0.05 } };
  }
  return null;
}

type PdfJsModule = typeof import('pdfjs-dist');

let pdfJsPromise: Promise<PdfJsModule> | null = null;

/** Lazily loads pdf.js + its worker so the ~400KB library never ships in the initial bundle. */
export function loadPdfJs(): Promise<PdfJsModule> {
  if (!pdfJsPromise) {
    pdfJsPromise = (async () => {
      const [pdfjs, worker] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
      ]);
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      return pdfjs;
    })();
    pdfJsPromise.catch(() => {
      pdfJsPromise = null;
    });
  }
  return pdfJsPromise;
}

async function readFileBytes(file: Blob): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === 'function') {
    return new Uint8Array(await file.arrayBuffer());
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file'));
    reader.readAsArrayBuffer(file);
  });
}

function slugify(name: string): string {
  return name
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28) || 'pdf';
}

function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 8);
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Import stopped', 'AbortError');
  }
}

function isAbort(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

const TARGET_PAGE_LONG_SIDE = 1850;

async function renderPageToCanvas(
  page: {
    getViewport: (o: { scale: number }) => { width: number; height: number };
    render: (o: unknown) => { promise: Promise<void> };
  },
): Promise<HTMLCanvasElement> {
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(3, TARGET_PAGE_LONG_SIDE / Math.max(base.width, base.height, 1));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot render PDF pages (Canvas 2D unavailable).');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport, background: '#ffffff' }).promise;
  return canvas;
}

function freeCanvas(canvas: HTMLCanvasElement | null): void {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

interface PendingKeyed {
  question: PhysicsQuestion;
  questionNumber?: number;
  /** True when the answer on the question was solved by AI rather than printed in the PDF. */
  aiVerified?: boolean;
}

interface PageProcessorContext {
  fileSlug: string;
  fileName: string;
  settings: AppSettings;
  defaultExam: ExamSource;
  chapterOverrideId?: string | null;
  seenFingerprints: Set<string>;
  stats: PdfImportStats;
  signal?: AbortSignal;
}

async function buildQuestionsFromExtraction(
  ctx: PageProcessorContext,
  extracted: ExtractedPageQuestion[],
  pageNumber: number,
  canvas: HTMLCanvasElement | null,
): Promise<PendingKeyed[]> {
  const out: PendingKeyed[] = [];
  let idx = 0;
  for (const q of extracted) {
    idx += 1;
    const fp = computeStemFingerprint(q.stemMarkdown);
    if (!fp || ctx.seenFingerprints.has(fp)) {
      ctx.stats.duplicatesSkipped += 1;
      continue;
    }
    ctx.seenFingerprints.add(fp);

    const id = `pdf-${ctx.fileSlug}-p${pageNumber}-q${idx}-${randomSuffix()}`;
    const diagrams: QuestionDiagram[] = [];
    if (q.hasDiagram && canvas) {
      let d = 0;
      for (const box of q.diagramBoxes) {
        const cropped = await cropDiagramFromCanvas(canvas, box);
        if (!cropped) continue;
        d += 1;
        const blobKey = `q-pdf-${id}-d${d}`;
        await phyzixDb.saveMediaBlob({
          blobKey,
          blob: cropped.blob,
          mimeType: cropped.mimeType,
          kind: 'question_diagram',
        });
        diagrams.push({
          id: `diag-${id}-${d}`,
          source: 'indexeddb_blob',
          blobKey,
          mimeType: cropped.mimeType,
          caption: box.caption || `Figure from ${ctx.fileName}, page ${pageNumber}`,
        });
        ctx.stats.diagramsCropped += 1;
      }
    }

    const chapterId =
      ctx.chapterOverrideId && ctx.chapterOverrideId !== 'auto'
        ? ctx.chapterOverrideId
        : q.chapterId;

    const rawSubtopic = q.originalSubtopic || q.subtopic;
    const subtopicMatch = matchSubtopic(chapterId, rawSubtopic, q.stemMarkdown);

    const question: PhysicsQuestion = {
      id,
      exam: q.exam === 'CUSTOM' ? ctx.defaultExam : q.exam,
      year: q.year,
      shiftOrPaper: q.shiftOrPaper,
      chapterId,
      subtopic: subtopicMatch.subtopic || undefined,
      originalSubtopic: subtopicMatch.originalSubtopic,
      format: q.format,
      difficulty: q.difficulty,
      stemMarkdown: q.stemMarkdown,
      options: q.format === 'mcq' ? q.options : undefined,
      correctOption: q.correctOption,
      numericalAnswer: q.numericalAnswer,
      questionDiagrams: diagrams.length ? diagrams : undefined,
      officialHint:
        q.answerSource === 'ai_verified' ? 'Answer verified by AI during PDF import.' : undefined,
      createdAt: new Date().toISOString(),
      sourcePack: `pdf-import:${ctx.fileName}`,
    };
    out.push({
      question,
      questionNumber: q.questionNumber,
      aiVerified:
        q.answerSource === 'ai_verified' &&
        Boolean(q.correctOption || q.numericalAnswer),
    });
  }
  return out;
}

/**
 * Imports every PYQ on every selected PDF page straight into IndexedDB.
 * Questions stream in page by page, so Stop keeps everything imported so far.
 */
export async function importPyqsFromPdfFiles(options: PdfImportOptions): Promise<PdfImportResult> {
  const stats: PdfImportStats = {
    imported: 0,
    diagramsCropped: 0,
    answerKeysMatched: 0,
    duplicatesSkipped: 0,
    subtopicsMapped: 0,
    pagesProcessed: 0,
    pagesFailed: 0,
  };
  const allImported: PhysicsQuestion[] = [];
  const allMappings: SubtopicMappingSummary[] = [];
  const mappedQuestionIds = new Set<string>();
  const errors: string[] = [];
  const seenFingerprints = new Set(
    options.existingQuestions.map((q) => computeStemFingerprint(q.stemMarkdown)),
  );
  let aborted = false;

  const pdfjs = await loadPdfJs();

  try {
    for (let fi = 0; fi < options.files.length; fi += 1) {
      const file = options.files[fi];
      throwIfAborted(options.signal);

      let pdfDoc: Awaited<ReturnType<PdfJsModule['getDocument']>['promise']> | null = null;
      try {
        const data = await readFileBytes(file);
        pdfDoc = await pdfjs.getDocument({ data }).promise;
      } catch (err) {
        errors.push(`${file.name}: could not open PDF (${err instanceof Error ? err.message : 'unknown error'}).`);
        continue;
      }

      const pages = parsePageRangeSpec(options.pageRangeSpec, pdfDoc.numPages);
      if (!pages.length) {
        errors.push(`${file.name}: page range matched no pages (PDF has ${pdfDoc.numPages}).`);
        await pdfDoc.destroy();
        continue;
      }

      const ctx: PageProcessorContext = {
        fileSlug: slugify(file.name),
        fileName: file.name,
        settings: options.settings,
        defaultExam: options.defaultExam,
        chapterOverrideId: options.chapterOverrideId,
        seenFingerprints,
        stats,
        signal: options.signal,
      };
      const fileQuestions: PendingKeyed[] = [];
      const answerKey = new Map<number, string>();
      let fileMappings: SubtopicMappingSummary[] = [];

      try {
        for (let pi = 0; pi < pages.length; pi += 1) {
          throwIfAborted(options.signal);
          const pageNumber = pages[pi];
          options.onProgress?.({
            fileName: file.name,
            fileIndex: fi,
            fileCount: options.files.length,
            pageNumber,
            pageCountInRange: pages.length,
            pageOrdinal: pi + 1,
            stats: { ...stats },
            message: `Reading page ${pageNumber}…`,
          });

          let canvas: HTMLCanvasElement | null = null;
          try {
            const page = await pdfDoc.getPage(pageNumber);
            canvas = await renderPageToCanvas(page as never);
            throwIfAborted(options.signal);
            const payload = await canvasToPageJpegPayload(canvas);
            const result = await extractPyqsFromPageImageWithGemini({
              base64: payload.base64,
              mimeType: payload.mimeType,
              settings: options.settings,
              defaultExam: options.defaultExam,
              chapterOverrideId: options.chapterOverrideId,
              signal: options.signal,
            });
            throwIfAborted(options.signal);

            const built = await buildQuestionsFromExtraction(
              ctx,
              result.questions,
              pageNumber,
              canvas,
            );
            fileQuestions.push(...built);
            for (const e of result.answerKeyEntries) {
              answerKey.set(e.questionNumber, e.answer);
            }

            const changed = new Map<string, PhysicsQuestion>();

            // Cross-page section-consensus subtopic auto-categorization across this PDF
            if (fileQuestions.length > 0) {
              const consensus = autocategorizeImportedSubtopics(
                fileQuestions.map((f) => f.question),
                { preserveExistingExact: false },
              );
              fileMappings = consensus.mappings;
              consensus.questions.forEach((categorizedQ, idx) => {
                const current = fileQuestions[idx].question;
                if (
                  current.subtopic !== categorizedQ.subtopic ||
                  current.originalSubtopic !== categorizedQ.originalSubtopic
                ) {
                  current.subtopic = categorizedQ.subtopic;
                  current.originalSubtopic = categorizedQ.originalSubtopic;
                  changed.set(current.id, current);
                }
                if (current.originalSubtopic) {
                  mappedQuestionIds.add(current.id);
                }
              });
              stats.subtopicsMapped = mappedQuestionIds.size;
            }

            // Reconcile answer-key entries onto any unanswered questions of this file.
            for (const item of fileQuestions) {
              const q = item.question;
              if (item.questionNumber == null) continue;
              // A printed answer key always wins over an AI-solved answer.
              if ((q.correctOption || q.numericalAnswer) && !item.aiVerified) continue;
              const ans = answerKey.get(item.questionNumber);
              if (ans == null) continue;
              const resolved = resolveAnswerForQuestion(ans, q);
              if (!resolved) continue;
              Object.assign(q, resolved);
              if (item.aiVerified) {
                item.aiVerified = false;
                q.officialHint = undefined;
              }
              changed.set(q.id, q);
              stats.answerKeysMatched += 1;
            }

            const batch = new Map<string, PhysicsQuestion>();
            built.forEach((b) => batch.set(b.question.id, b.question));
            changed.forEach((q, id) => batch.set(id, q));
            const batchList = [...batch.values()];
            if (batchList.length) {
              await phyzixDb.putQuestions(batchList);
              await options.onQuestionsBatchImported?.(batchList);
            }
            stats.imported += built.length;
            allImported.push(...built.map((b) => b.question));
            stats.pagesProcessed += 1;
          } catch (err) {
            if (isAbort(err)) throw err;
            stats.pagesFailed += 1;
            errors.push(
              `${file.name} p.${pageNumber}: ${err instanceof Error ? err.message : 'page failed'}`,
            );
            // A bad API key / quota issue will fail every page; stop early on auth errors.
            if (err && typeof err === 'object' && 'status' in err) {
              const status = (err as { status?: number }).status;
              if (status === 400 || status === 401 || status === 403) {
                throw err;
              }
            }
          } finally {
            freeCanvas(canvas);
          }

          options.onProgress?.({
            fileName: file.name,
            fileIndex: fi,
            fileCount: options.files.length,
            pageNumber,
            pageCountInRange: pages.length,
            pageOrdinal: pi + 1,
            stats: { ...stats },
            message: `Finished page ${pageNumber}`,
          });
        }
      } finally {
        allMappings.push(...fileMappings);
        await pdfDoc.destroy();
      }
    }
  } catch (err) {
    if (isAbort(err)) {
      aborted = true;
    } else {
      // Fatal (auth) errors: surface via errors list but keep what was imported.
      const message = err instanceof Error ? err.message : 'Import failed';
      if (!errors.includes(message) && !errors.some((e) => e.endsWith(message))) {
        errors.push(message);
      }
    }
  }

  return { stats, questions: allImported, subtopicMappings: allMappings, errors, aborted };
}

export interface PhotoImportOptions {
  files: File[];
  settings: AppSettings;
  defaultExam: ExamSource;
  chapterOverrideId?: string | null;
  existingQuestions: PhysicsQuestion[];
  signal?: AbortSignal;
  onProgress?: (progress: PdfImportProgress) => void;
  onQuestionsBatchImported?: (questions: PhysicsQuestion[]) => Promise<void> | void;
}

/** Direct-import variant for the Photo tab: each photo/screenshot may hold many PYQs. */
export async function importMultiPyqsFromImageFiles(
  options: PhotoImportOptions,
): Promise<PdfImportResult> {
  const stats: PdfImportStats = {
    imported: 0,
    diagramsCropped: 0,
    answerKeysMatched: 0,
    duplicatesSkipped: 0,
    subtopicsMapped: 0,
    pagesProcessed: 0,
    pagesFailed: 0,
  };
  const all: PhysicsQuestion[] = [];
  let latestMappings: SubtopicMappingSummary[] = [];
  const mappedIds = new Set<string>();
  const errors: string[] = [];
  const seenFingerprints = new Set(
    options.existingQuestions.map((q) => computeStemFingerprint(q.stemMarkdown)),
  );
  let aborted = false;

  try {
    for (let i = 0; i < options.files.length; i += 1) {
      throwIfAborted(options.signal);
      const file = options.files[i];
      options.onProgress?.({
        fileName: file.name,
        fileIndex: i,
        fileCount: options.files.length,
        pageNumber: 1,
        pageCountInRange: 1,
        pageOrdinal: 1,
        stats: { ...stats },
        message: `Reading ${file.name}…`,
      });
      try {
        const compressed = await compressImageForUpload(file, { maxDimension: 1850, maxBytes: 650 * 1024 });
        const result = await extractPyqsFromPageImageWithGemini({
          base64: compressed.base64,
          mimeType: compressed.mimeType,
          settings: options.settings,
          defaultExam: options.defaultExam,
          chapterOverrideId: options.chapterOverrideId,
          signal: options.signal,
        });
        const ctx: PageProcessorContext = {
          fileSlug: slugify(file.name),
          fileName: file.name,
          settings: options.settings,
          defaultExam: options.defaultExam,
          chapterOverrideId: options.chapterOverrideId,
          seenFingerprints,
          stats,
          signal: options.signal,
        };
        let canvas: HTMLCanvasElement | null = null;
        if (result.questions.some((q) => q.hasDiagram && q.diagramBoxes.length)) {
          canvas = await imageBlobToCanvas(compressed.blob);
        }
        const built = await buildQuestionsFromExtraction(ctx, result.questions, i + 1, canvas);
        freeCanvas(canvas);
        const newList = built.map((b) => b.question);
        all.push(...newList);

        const changed = new Map<string, PhysicsQuestion>();
        if (all.length > 0) {
          const consensus = autocategorizeImportedSubtopics(all, {
            preserveExistingExact: false,
          });
          latestMappings = consensus.mappings;
          consensus.questions.forEach((categorizedQ, idx) => {
            const current = all[idx];
            if (
              current.subtopic !== categorizedQ.subtopic ||
              current.originalSubtopic !== categorizedQ.originalSubtopic
            ) {
              current.subtopic = categorizedQ.subtopic;
              current.originalSubtopic = categorizedQ.originalSubtopic;
              changed.set(current.id, current);
            }
            if (current.originalSubtopic) {
              mappedIds.add(current.id);
            }
          });
          stats.subtopicsMapped = mappedIds.size;
        }

        const batchMap = new Map<string, PhysicsQuestion>();
        newList.forEach((q) => batchMap.set(q.id, q));
        changed.forEach((q, id) => batchMap.set(id, q));
        const batchList = [...batchMap.values()];
        if (batchList.length) {
          await phyzixDb.putQuestions(batchList);
          await options.onQuestionsBatchImported?.(batchList);
        }
        stats.imported += newList.length;
        stats.pagesProcessed += 1;
      } catch (err) {
        if (isAbort(err)) throw err;
        stats.pagesFailed += 1;
        errors.push(`${file.name}: ${err instanceof Error ? err.message : 'failed'}`);
      }
    }
  } catch (err) {
    if (isAbort(err)) aborted = true;
  }
  return { stats, questions: all, subtopicMappings: latestMappings, errors, aborted };
}

async function imageBlobToCanvas(blob: Blob): Promise<HTMLCanvasElement | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  try {
    const url = URL.createObjectURL(blob);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('decode failed'));
      el.src = url;
    });
    URL.revokeObjectURL(url);
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    return canvas;
  } catch {
    return null;
  }
}

export const PDF_IMPORT_CHAPTER_OPTIONS = PHYSICS_CHAPTERS.map((c) => ({ id: c.id, title: c.title }));
