import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_APP_SETTINGS, PhysicsQuestion } from '../../types/models';
import { phyzixDb } from '../db';

const pdfState = vi.hoisted(() => ({ numPages: 3, destroyed: 0 }));

vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({ default: 'mock-worker.mjs' }));
vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: () => ({
    promise: Promise.resolve({
      numPages: pdfState.numPages,
      getPage: async () => ({
        getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }),
        render: () => ({ promise: Promise.resolve() }),
      }),
      destroy: async () => {
        pdfState.destroyed += 1;
      },
    }),
  }),
}));

vi.mock('../../utils/imageCompression', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/imageCompression')>();
  return {
    ...actual,
    canvasToPageJpegPayload: async () => ({
      blob: new Blob(['page'], { type: 'image/jpeg' }),
      mimeType: 'image/jpeg',
      base64: 'cGFnZQ==',
    }),
    cropDiagramFromCanvas: async () => ({
      blob: new Blob(['figure'], { type: 'image/jpeg' }),
      mimeType: 'image/jpeg',
      width: 300,
      height: 200,
    }),
  };
});

import { importPyqsFromPdfFiles, parsePageRangeSpec, resolveAnswerForQuestion } from '../pdfImporter';

function geminiReply(payload: unknown) {
  return {
    ok: true,
    status: 200,
    text: async () =>
      JSON.stringify({
        candidates: [
          { finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(payload) }] } },
        ],
      }),
  } as Response;
}

const settings = { ...DEFAULT_APP_SETTINGS, geminiApiKey: 'AIza-test-key' };

const MCQ = (n: number, stem: string) => ({
  questionNumber: n,
  stemMarkdown: stem,
  format: 'mcq',
  options: [
    { key: 'A', markdown: '1' },
    { key: 'B', markdown: '2' },
    { key: 'C', markdown: '3' },
    { key: 'D', markdown: '4' },
  ],
  chapterId: 'laws-of-motion',
  exam: 'JEE_MAIN',
  difficulty: 'medium',
  hasDiagram: false,
  diagramBoxes: [],
});

const PAGES = [
  {
    questions: [
      {
        ...MCQ(1, 'A block of mass $m$ rests on a rough incline with angle $\\theta$. Find friction.'),
        correctOption: 'B',
        answerSource: 'ai_verified',
      },
      {
        questionNumber: 2,
        stemMarkdown: 'A circuit has resistance $R$ as shown. Find the equivalent resistance in ohm.',
        format: 'numerical',
        chapterId: 'current-electricity',
        exam: 'JEE_MAIN',
        difficulty: 'easy',
        hasDiagram: true,
        diagramBoxes: [{ ymin: 100, xmin: 100, ymax: 300, xmax: 500, caption: 'Circuit' }],
      },
    ],
  },
  {
    questions: [
      MCQ(1, 'A block of mass $m$ rests on a rough incline with angle $\\theta$. Find friction.'),
      MCQ(3, 'A satellite orbits the earth at height equal to the radius. Find orbital speed.'),
    ],
  },
  {
    questions: [],
    answerKeyEntries: [
      { questionNumber: 1, answer: '(4)' },
      { questionNumber: 2, answer: '45' },
    ],
  },
];

describe('parsePageRangeSpec', () => {
  it('handles blank, ranges, lists, clamping and dedupe', () => {
    expect(parsePageRangeSpec('', 4)).toEqual([1, 2, 3, 4]);
    expect(parsePageRangeSpec('1-3, 8', 10)).toEqual([1, 2, 3, 8]);
    expect(parsePageRangeSpec('5-2', 10)).toEqual([2, 3, 4, 5]);
    expect(parsePageRangeSpec('0, 2-99, 2', 4)).toEqual([2, 3, 4]);
    expect(parsePageRangeSpec('abc', 4)).toEqual([]);
  });
});

describe('resolveAnswerForQuestion', () => {
  it('maps numeric/letter MCQ keys and numerical values', () => {
    expect(resolveAnswerForQuestion('(3)', { format: 'mcq' })).toEqual({ correctOption: 'C' });
    expect(resolveAnswerForQuestion('b', { format: 'mcq' })).toEqual({ correctOption: 'B' });
    expect(resolveAnswerForQuestion('7', { format: 'mcq' })).toBeNull();
    expect(resolveAnswerForQuestion('12.5', { format: 'numerical' })?.numericalAnswer?.value).toBe(12.5);
  });
});

describe('importPyqsFromPdfFiles', () => {
  beforeEach(async () => {
    await phyzixDb.clearAll();
    pdfState.numPages = 3;
    pdfState.destroyed = 0;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillRect: () => {},
      fillStyle: '',
    } as unknown as CanvasRenderingContext2D);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const pdfFile = () => new File([new Uint8Array([37, 80, 68, 70])], 'NEET 2023 Physics.pdf', { type: 'application/pdf' });

  it('imports multi-PYQ pages directly, crops figures, skips duplicates and reconciles the answer key', async () => {
    let call = 0;
    const fetchMock = vi.fn(async () => geminiReply(PAGES[call++]));
    vi.stubGlobal('fetch', fetchMock);
    const batches: PhysicsQuestion[][] = [];

    const result = await importPyqsFromPdfFiles({
      files: [pdfFile()],
      settings,
      defaultExam: 'NEET',
      existingQuestions: [],
      onQuestionsBatchImported: (b) => {
        batches.push(b);
      },
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.generationConfig.maxOutputTokens).toBe(16384);
    expect(body.contents[0].parts[0].inlineData.mimeType).toBe('image/jpeg');

    expect(result.stats).toMatchObject({
      imported: 3,
      duplicatesSkipped: 1,
      diagramsCropped: 1,
      answerKeysMatched: 2,
      pagesProcessed: 3,
      pagesFailed: 0,
    });
    expect(result.aborted).toBe(false);
    expect(pdfState.destroyed).toBe(1);

    const stored = await phyzixDb.getAllQuestions();
    expect(stored).toHaveLength(3);
    const mcq = stored.find((q) => q.stemMarkdown.includes('rough incline'))!;
    expect(mcq.correctOption).toBe('D'); // printed key overrides the AI-solved 'B'
    expect(mcq.officialHint).toBeUndefined();
    expect(mcq.sourcePack).toBe('pdf-import:NEET 2023 Physics.pdf');
    const numerical = stored.find((q) => q.format === 'numerical')!;
    expect(numerical.numericalAnswer?.value).toBe(45);
    expect(numerical.questionDiagrams?.[0].source).toBe('indexeddb_blob');
    const blob = await phyzixDb.getMediaBlob(numerical.questionDiagrams![0].blobKey!);
    expect(blob?.kind).toBe('question_diagram');

    // streaming: one callback per page that produced/changed questions
    expect(batches.length).toBe(3);
  });

  it('applies chapter override and keeps already-imported pages when stopped', async () => {
    let call = 0;
    vi.stubGlobal('fetch', vi.fn(async () => geminiReply(PAGES[call++])));
    const controller = new AbortController();

    const result = await importPyqsFromPdfFiles({
      files: [pdfFile()],
      settings,
      defaultExam: 'JEE_MAIN',
      chapterOverrideId: 'thermodynamics',
      existingQuestions: [],
      signal: controller.signal,
      onProgress: (p) => {
        if (p.message?.startsWith('Finished page 1')) controller.abort();
      },
    });

    expect(result.aborted).toBe(true);
    expect(result.stats.imported).toBe(2);
    const stored = await phyzixDb.getAllQuestions();
    expect(stored).toHaveLength(2);
    expect(stored.every((q) => q.chapterId === 'thermodynamics')).toBe(true);
    expect(pdfState.destroyed).toBe(1);
  });

  it('skips stems already in the bank and honors a page range', async () => {
    const fetchMock = vi.fn(async () => geminiReply(PAGES[0]));
    vi.stubGlobal('fetch', fetchMock);
    const existing = {
      id: 'old',
      exam: 'NEET',
      chapterId: 'laws-of-motion',
      format: 'mcq',
      difficulty: 'easy',
      stemMarkdown: PAGES[0].questions[0].stemMarkdown,
      createdAt: '2026-01-01T00:00:00Z',
    } as PhysicsQuestion;

    const result = await importPyqsFromPdfFiles({
      files: [pdfFile()],
      settings,
      defaultExam: 'NEET',
      pageRangeSpec: '2',
      existingQuestions: [existing],
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.stats.duplicatesSkipped).toBe(1);
    expect(result.stats.imported).toBe(1);
  });

  it('reports page failures without losing earlier pages and stops on auth errors', async () => {
    let call = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        call += 1;
        if (call === 1) return geminiReply(PAGES[0]);
        return {
          ok: false,
          status: 403,
          text: async () => JSON.stringify({ error: { message: 'API key invalid' } }),
        } as Response;
      }),
    );
    const result = await importPyqsFromPdfFiles({
      files: [pdfFile()],
      settings,
      defaultExam: 'NEET',
      existingQuestions: [],
    });
    expect(result.stats.imported).toBe(2);
    expect(result.stats.pagesFailed).toBe(1);
    expect(result.errors.join(' ')).toMatch(/API key invalid/);
    expect(call).toBe(2);
  });

  it('auto-categorizes similarly named printed PDF sections into preset subtopics across pages', async () => {
    pdfState.numPages = 2;
    const sectionPages = [
      {
        questions: [
          {
            ...MCQ(1, 'Find the ratio of accelerations of the two connected masses.'),
            subtopic: 'Section 2: Connected Two-Body Systems',
          },
        ],
      },
      {
        questions: [
          {
            ...MCQ(2, 'Two blocks of mass 3 kg and 5 kg hang from a light Atwood pulley string constraint.'),
            subtopic: 'Connected Two Body Systems',
          },
          {
            ...MCQ(3, 'A 4 kg block slides down a rough incline with coefficient of friction 0.25.'),
            subtopic: 'Static & Kinetic Friction',
          },
        ],
      },
    ];
    let call = 0;
    vi.stubGlobal('fetch', vi.fn(async () => geminiReply(sectionPages[call++])));

    const result = await importPyqsFromPdfFiles({
      files: [pdfFile()],
      settings,
      defaultExam: 'JEE_MAIN',
      existingQuestions: [],
    });

    expect(result.stats.imported).toBe(3);
    expect(result.stats.subtopicsMapped).toBe(3);
    expect(result.subtopicMappings.length).toBeGreaterThanOrEqual(2);

    const stored = await phyzixDb.getAllQuestions();
    const q1 = stored.find((q) => q.stemMarkdown.includes('ratio of accelerations'))!;
    const q2 = stored.find((q) => q.stemMarkdown.includes('Atwood pulley'))!;
    const q3 = stored.find((q) => q.stemMarkdown.includes('rough incline'))!;

    // Page 1 question refined via cross-page section consensus with Page 2!
    expect(q1.subtopic).toBe('Pulley & Constraint Relations');
    expect(q1.originalSubtopic).toBe('Section 2: Connected Two-Body Systems');
    expect(q2.subtopic).toBe('Pulley & Constraint Relations');
    expect(q3.subtopic).toBe('Friction & Inclined Planes');
    expect(q3.originalSubtopic).toBe('Static & Kinetic Friction');
  });
});
