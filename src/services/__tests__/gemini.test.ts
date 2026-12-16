import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CUSTOM_MODEL_SENTINEL,
  DEFAULT_APP_SETTINGS,
  getEffectiveFastModel,
  getEffectiveImageModel,
  getEffectiveSolverModel,
  PhysicsQuestion,
} from '../../types/models';
import { phyzixDb } from '../db';
import {
  extractJoinedTextFromGeminiResponse,
  extractPyqsFromPageImageWithGemini,
  generateCustomTestQuestionsWithGemini,
  generatePhysicsDiagramImageWithGemini,
  SOLVER_MAX_OUTPUT_TOKENS,
  solvePhysicsQuestionWithGemini,
  TEST_GEN_MAX_OUTPUT_TOKENS,
} from '../gemini';

const SAMPLE_QUESTION: PhysicsQuestion = {
  id: 'test-q-fbd-1',
  exam: 'NEET',
  year: 2023,
  chapterId: 'laws-of-motion',
  subtopic: 'Pulley & Constraint Relations',
  format: 'mcq',
  difficulty: 'medium',
  stemMarkdown: 'A 4 kg block on a smooth 30° incline is pulled by a 6 kg hanging mass.',
  options: [
    { key: 'A', markdown: '24 N' },
    { key: 'B', markdown: '30 N' },
    { key: 'C', markdown: '36 N' },
    { key: 'D', markdown: '40 N' },
  ],
  correctOption: 'C',
  createdAt: '2026-12-12T00:00:00Z',
};

// Valid tiny 1x1 PNG base64
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+8X8AAAAASUVORK5CYII=';

describe('Gemini service & model presets', () => {
  beforeEach(async () => {
    await phyzixDb.clearAll();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses exact default model IDs and honors custom model ID overrides', () => {
    expect(getEffectiveSolverModel(DEFAULT_APP_SETTINGS)).toBe('gemini-4-hydrogen');
    expect(getEffectiveFastModel(DEFAULT_APP_SETTINGS)).toBe('gemini-3.8-flash');
    expect(getEffectiveImageModel(DEFAULT_APP_SETTINGS)).toBe('gemini-nano-banana-3');

    const customSettings = {
      ...DEFAULT_APP_SETTINGS,
      solverModelPreset: CUSTOM_MODEL_SENTINEL,
      solverCustomModel: 'gemini-custom-solver-9',
      fastModelPreset: CUSTOM_MODEL_SENTINEL,
      fastCustomModel: 'gemini-custom-fast-2',
      imageModelPreset: CUSTOM_MODEL_SENTINEL,
      imageCustomModel: 'gemini-custom-banana-x',
    };

    expect(getEffectiveSolverModel(customSettings)).toBe('gemini-custom-solver-9');
    expect(getEffectiveFastModel(customSettings)).toBe('gemini-custom-fast-2');
    expect(getEffectiveImageModel(customSettings)).toBe('gemini-custom-banana-x');
  });

  it('joins ALL non-thought text parts and rejects MAX_TOKENS truncation', () => {
    const joined = extractJoinedTextFromGeminiResponse({
      candidates: [
        {
          finishReason: 'STOP',
          content: {
            parts: [
              { thought: true, text: 'Internal chain of thought to skip' },
              { text: '{"finalAnswer":' },
              { text: '"36 N"}' },
            ],
          },
        },
      ],
    });
    expect(joined).toBe('{"finalAnswer":"36 N"}');

    expect(() =>
      extractJoinedTextFromGeminiResponse({
        candidates: [
          {
            finishReason: 'MAX_TOKENS',
            content: { parts: [{ text: '{"partial":' }] },
          },
        ],
      }),
    ).toThrow(/MAX_TOKENS/i);
  });

  it('solves a multimodal diagram question with 16384 maxOutputTokens, attaches inlineData, and caches generated FBD PNG Blob', async () => {
    // Seed an uploaded question diagram Blob into IndexedDB
    const qBlob = new Blob([new Uint8Array([137, 80, 78, 71])], {
      type: 'image/png',
    });
    await phyzixDb.saveMediaBlob({
      blobKey: 'q-diag-blob-1',
      blob: qBlob,
      mimeType: 'image/png',
      kind: 'question_diagram',
    });

    const diagramQuestion: PhysicsQuestion = {
      ...SAMPLE_QUESTION,
      questionDiagrams: [
        {
          id: 'qd-1',
          source: 'indexeddb_blob',
          blobKey: 'q-diag-blob-1',
          mimeType: 'image/png',
          caption: 'Pulley setup photo',
        },
      ],
    };

    const solverPayload = {
      finalAnswer: 'Option (C) — $36\\text{ N}$',
      conceptSummary: 'Coupled incline-pulley Newton Second Law setup.',
      solutionMarkdown: '### Step-by-Step Solution\n$$T = m_2(g - a) = 36\\text{ N}$$',
      needsDiagram: true,
      diagramSpecs: [
        {
          title: 'Incline & Hanging Block FBD',
          diagramType: 'fbd',
          caption: 'Forces on 4 kg and 6 kg blocks',
          imagePrompt: 'Draw dark-theme FBD of 4 kg block on 30 deg incline and 6 kg hanging block.',
          fallbackSvg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220"><rect width="360" height="220" fill="#111318"/></svg>',
        },
      ],
      keyFormulas: ['$T = m_2(g - a)$'],
      commonTrap: 'Do not forget $\\sin 30^\\circ$ on the incline component.',
    };

    const splitJson = JSON.stringify(solverPayload);
    const half = Math.floor(splitJson.length / 2);

    const fetchMock = vi
      .fn()
      // 1st call: solver model (returns thinking part + 2 split text parts)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            candidates: [
              {
                finishReason: 'STOP',
                content: {
                  parts: [
                    { thought: true, text: 'scratchpad thought' },
                    { text: splitJson.slice(0, half) },
                    { text: splitJson.slice(half) },
                  ],
                },
              },
            ],
          }),
      })
      // 2nd call: image model (returns thought part + inlineData image)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            candidates: [
              {
                finishReason: 'STOP',
                content: {
                  parts: [
                    {
                      thought: true,
                      inlineData: { mimeType: 'image/png', data: 'IGNORED' },
                    },
                    {
                      inlineData: {
                        mimeType: 'image/png',
                        data: TINY_PNG_BASE64,
                      },
                    },
                  ],
                },
              },
            ],
          }),
      });

    vi.stubGlobal('fetch', fetchMock);

    const settings = {
      ...DEFAULT_APP_SETTINGS,
      geminiApiKey: 'test-api-key-123',
      solverModelPreset: CUSTOM_MODEL_SENTINEL,
      solverCustomModel: 'gemini-custom-test-model',
    };

    const solution = await solvePhysicsQuestionWithGemini(
      diagramQuestion,
      settings,
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Check 1st call (Solver with custom model, x-goog-api-key, inlineData, 16384 tokens)
    const [solverUrl, solverInit] = fetchMock.mock.calls[0];
    expect(solverUrl).toContain('/models/gemini-custom-test-model:generateContent');
    expect(solverInit.headers['x-goog-api-key']).toBe('test-api-key-123');
    const solverBody = JSON.parse(solverInit.body);
    expect(solverBody.generationConfig.maxOutputTokens).toBe(
      SOLVER_MAX_OUTPUT_TOKENS,
    );
    expect(SOLVER_MAX_OUTPUT_TOKENS).toBe(16384);
    expect(
      solverBody.contents[0].parts.some(
        (p: { inlineData?: { data: string } }) => Boolean(p.inlineData?.data),
      ),
    ).toBe(true);

    // Check 2nd call (Nano Banana 3 image model with responseModalities: ['IMAGE'] & reference inlineData)
    const [imageUrl, imageInit] = fetchMock.mock.calls[1];
    expect(imageUrl).toContain('/models/gemini-nano-banana-3:generateContent');
    const imageBody = JSON.parse(imageInit.body);
    expect(imageBody.generationConfig.responseModalities).toEqual(['IMAGE']);
    expect(imageBody.generationConfig.imageConfig).toEqual({
      aspectRatio: '4:3',
      imageSize: '1K',
    });

    // Verify solution & cached Blob in IndexedDB
    expect(solution.diagrams).toHaveLength(1);
    expect(solution.diagrams[0].renderKind).toBe('image_blob');
    const blobKey = solution.diagrams[0].blobKey!;
    const savedBlob = await phyzixDb.getMediaBlob(blobKey);
    expect(savedBlob).toBeDefined();
    expect(savedBlob?.kind).toBe('solution_diagram');
    expect(savedBlob?.blob.size).toBeGreaterThan(0);
  });

  it('retries image generation without imageConfig on HTTP 400 and falls back to sanitized SVG if image generation fails', async () => {
    // Part A: HTTP 400 imageConfig retry succeeds on 2nd attempt
    const retryFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        text: async () =>
          JSON.stringify({
            error: {
              message: 'Invalid JSON payload: Unknown name "imageSize" at imageConfig',
            },
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    { inlineData: { mimeType: 'image/png', data: TINY_PNG_BASE64 } },
                  ],
                },
              },
            ],
          }),
      });

    vi.stubGlobal('fetch', retryFetch);

    const imgRes = await generatePhysicsDiagramImageWithGemini({
      question: SAMPLE_QUESTION,
      spec: {
        title: 'Retry Test FBD',
        diagramType: 'fbd',
        caption: 'Test',
        imagePrompt: 'Draw FBD',
      },
      settings: { ...DEFAULT_APP_SETTINGS, geminiApiKey: 'key-retry' },
    });

    expect(retryFetch).toHaveBeenCalledTimes(2);
    const secondCallBody = JSON.parse(retryFetch.mock.calls[1][1].body);
    expect(secondCallBody.generationConfig).toEqual({
      responseModalities: ['IMAGE'],
    });
    expect(imgRes.blobKey).toBeTruthy();

    // Part B: Image model throws 403 quota/billing -> automatic sanitized SVG fallback
    const fallbackFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            candidates: [
              {
                finishReason: 'STOP',
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        finalAnswer: '36 N',
                        conceptSummary: 'Pulley constraint',
                        solutionMarkdown: '### Solution\n$T = 36\\text{ N}$',
                        needsDiagram: true,
                        diagramSpecs: [
                          {
                            title: 'Fallback Vector FBD',
                            diagramType: 'fbd',
                            caption: 'Fallback diagram caption',
                            imagePrompt: 'Draw FBD',
                            fallbackSvg:
                              '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220"><script>evil()</script><rect width="360" height="220" fill="#111318"/><text x="20" y="40" fill="#0A84FF">T = 36 N</text></svg>',
                          },
                        ],
                        keyFormulas: ['$T = m_2(g-a)$'],
                        commonTrap: 'None',
                      }),
                    },
                  ],
                },
              },
            ],
          }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        text: async () =>
          JSON.stringify({ error: { message: 'Image output requires billing' } }),
      });

    vi.stubGlobal('fetch', fallbackFetch);

    const fallbackSolution = await solvePhysicsQuestionWithGemini(
      SAMPLE_QUESTION,
      { ...DEFAULT_APP_SETTINGS, geminiApiKey: 'key-free-tier' },
    );

    expect(fallbackSolution.diagrams).toHaveLength(1);
    expect(fallbackSolution.diagrams[0].renderKind).toBe('inline_svg');
    expect(fallbackSolution.diagrams[0].svg).not.toContain('<script');
    expect(fallbackSolution.diagrams[0].svg).toContain('T = 36 N');
    expect(fallbackSolution.diagrams[0].fallbackNotice).toMatch(/image generation failed/i);
  });

  it('validates structured output in generateCustomTestQuestionsWithGemini with 16384 maxOutputTokens', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      questions: [
                        {
                          chapterId: 'laws-of-motion',
                          subtopic: 'Friction & Inclined Planes',
                          format: 'mcq',
                          difficulty: 'medium',
                          focusTags: ['concept', 'formula_trap'],
                          stemMarkdown: 'A block slides with $\\mu = 0.2$ on a $30^\\circ$ plane.',
                          options: [
                            { key: 'A', markdown: '$3.27\\text{ m/s}^2$' },
                            { key: 'B', markdown: '$5.0\\text{ m/s}^2$' },
                            { key: 'C', markdown: '$1.5\\text{ m/s}^2$' },
                            { key: 'D', markdown: '$0\\text{ m/s}^2$' },
                          ],
                          correctOption: 'A',
                          officialHint: 'Compute $g(\\sin 30^\\circ - 0.2\\cos 30^\\circ)$.',
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
    });

    vi.stubGlobal('fetch', fetchMock);

    const generated = await generateCustomTestQuestionsWithGemini(
      {
        chapterIds: ['laws-of-motion'],
        examTarget: 'JEE_MAIN',
        difficulty: 'medium',
        questionCount: 1,
        focusDimensions: ['concept', 'formula_trap'],
      },
      { ...DEFAULT_APP_SETTINGS, geminiApiKey: 'test-key' },
    );

    const reqBody = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(reqBody.generationConfig.maxOutputTokens).toBe(
      TEST_GEN_MAX_OUTPUT_TOKENS,
    );
    expect(TEST_GEN_MAX_OUTPUT_TOKENS).toBe(16384);

    expect(generated).toHaveLength(1);
    expect(generated[0].exam).toBe('AI_GENERATED');
    expect(generated[0].chapterId).toBe('laws-of-motion');
    const persisted = await phyzixDb.getQuestion(generated[0].id);
    expect(persisted).toBeDefined();
  });

  it('extracts many PYQs per page with diagram boxes, answer-key entries, 16384 tokens, and retries on 429', async () => {
    const payload = {
      questions: [
        {
          questionNumber: 7,
          stemMarkdown: 'Find the resistor current in the wheatstone bridge circuit shown.',
          format: 'mcq',
          options: [
            { key: 'A', markdown: '1 A' },
            { key: 'B', markdown: '2 A' },
          ],
          correctOption: 'B',
          answerSource: 'printed',
          chapterId: 'not-a-real-chapter',
          exam: 'NEET',
          difficulty: 'easy',
          hasDiagram: true,
          diagramBoxes: [
            { ymin: 10, xmin: 20, ymax: 200, xmax: 400 },
            { ymin: 1, xmin: 2, ymax: 3, xmax: 4 },
            { ymin: 5, xmin: 6, ymax: 7, xmax: 8 },
          ],
        },
        { stemMarkdown: '   ', format: 'mcq', chapterId: 'laws-of-motion', exam: 'NEET', difficulty: 'easy', hasDiagram: false },
        {
          stemMarkdown: 'Only one option parsed',
          format: 'mcq',
          options: [{ key: 'A', markdown: 'x' }],
          chapterId: 'laws-of-motion',
          exam: 'NEET',
          difficulty: 'easy',
          hasDiagram: false,
        },
        {
          questionNumber: 8,
          stemMarkdown: 'Find the speed in m/s.',
          format: 'numerical',
          numericalValue: 12,
          numericalUnit: 'm/s',
          chapterId: 'kinematics',
          exam: 'JEE_MAIN',
          difficulty: 'hard',
          hasDiagram: false,
        },
      ],
      answerKeyEntries: [{ questionNumber: 9, answer: '(2)' }],
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        text: async () => JSON.stringify({ error: { message: 'rate limited' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            candidates: [
              {
                finishReason: 'STOP',
                content: {
                  parts: [
                    { text: 'thinking...', thought: true },
                    { text: JSON.stringify(payload) },
                  ],
                },
              },
            ],
          }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const result = await extractPyqsFromPageImageWithGemini({
      base64: 'AAAA',
      mimeType: 'image/jpeg',
      settings: { ...DEFAULT_APP_SETTINGS, geminiApiKey: 'AIza-test' },
      defaultExam: 'NEET',
      retryDelayMs: 1,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const body = JSON.parse((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].body as string);
    expect(body.generationConfig.maxOutputTokens).toBe(16384);
    expect(body.generationConfig.responseSchema.properties.questions).toBeDefined();

    expect(result.questions).toHaveLength(2);
    expect(result.questions[0].questionNumber).toBe(7);
    expect(result.questions[0].chapterId).toBe('current-electricity'); // invalid enum falls back via matchChapterId
    expect(result.questions[0].correctOption).toBe('B');
    expect(result.questions[0].diagramBoxes).toHaveLength(2);
    expect(result.questions[1].numericalAnswer).toMatchObject({ value: 12, unit: 'm/s' });
    expect(result.answerKeyEntries).toEqual([{ questionNumber: 9, answer: '(2)' }]);
  });

  it('constrains subtopic enum when chapterOverrideId is pinned and snaps non-preset subtopics to presets', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      questions: [
                        {
                          questionNumber: 1,
                          stemMarkdown: 'Two blocks hang from an Atwood pulley.',
                          format: 'mcq',
                          options: [
                            { key: 'A', markdown: '10 N' },
                            { key: 'B', markdown: '20 N' },
                          ],
                          chapterId: 'laws-of-motion',
                          subtopic: 'Atwood Machine Problems',
                          exam: 'JEE_MAIN',
                          difficulty: 'medium',
                          hasDiagram: false,
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await extractPyqsFromPageImageWithGemini({
      base64: 'AAAA',
      mimeType: 'image/jpeg',
      settings: { ...DEFAULT_APP_SETTINGS, geminiApiKey: 'AIza-test' },
      defaultExam: 'JEE_MAIN',
      chapterOverrideId: 'laws-of-motion',
    });

    const reqBody = JSON.parse(
      (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string,
    );
    const subtopicSchema =
      reqBody.generationConfig.responseSchema.properties.questions.items.properties.subtopic;
    expect(subtopicSchema.enum).toContain('Pulley & Constraint Relations');
    expect(subtopicSchema.enum).toContain('Friction & Inclined Planes');

    expect(result.questions[0].subtopic).toBe('Pulley & Constraint Relations');
    expect(result.questions[0].originalSubtopic).toBe('Atwood Machine Problems');
  });
});
