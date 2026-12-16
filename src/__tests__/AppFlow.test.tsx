import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import starterManifestData from '../../public/data/manifest.json';
import starterPyqsData from '../../public/data/starter-pyqs.json';
import { App } from '../App';
import { phyzixDb } from '../services/db';
import { SAMPLE_JEE_TEMPLATE_JSON } from '../services/importers';
import { CUSTOM_MODEL_SENTINEL } from '../types/models';

vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({ default: 'mock-worker.mjs' }));
vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: () => ({
    promise: Promise.resolve({
      numPages: 2,
      getPage: async () => ({
        getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }),
        render: () => ({ promise: Promise.resolve() }),
      }),
      destroy: async () => {},
    }),
  }),
}));
vi.mock('../utils/imageCompression', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/imageCompression')>();
  return {
    ...actual,
    canvasToPageJpegPayload: async () => ({
      blob: new Blob(['pdf-page'], { type: 'image/jpeg' }),
      mimeType: 'image/jpeg',
      base64: 'cGRmLXBhZ2U=',
    }),
    cropDiagramFromCanvas: async () => ({
      blob: new Blob(['cropped-diagram'], { type: 'image/jpeg' }),
      mimeType: 'image/jpeg',
      width: 320,
      height: 200,
    }),
  };
});

const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+8X8AAAAASUVORK5CYII=';

describe('Phyzix End-to-End App Flows', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await phyzixDb.clearAll();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('completes settings, custom model, 1-click Gemini solve + FBD, Doubt/Review/Concept saving, Bank & AI Custom Tests, and JEE JSON upload', async () => {
    const user = userEvent.setup();

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);

      // Serve local static packs
      if (url.endsWith('manifest.json')) {
        return {
          ok: true,
          status: 200,
          json: async () => starterManifestData,
        } as Response;
      }
      if (url.endsWith('starter-pyqs.json')) {
        return {
          ok: true,
          status: 200,
          json: async () => starterPyqsData,
        } as Response;
      }

      // Gemini Image Model (Nano Banana 3)
      if (url.includes('gemini-nano-banana-3:generateContent')) {
        return {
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
        } as Response;
      }

      // Gemini Solver / AI Test Generator (verify custom model ID passed through!)
      if (url.includes('gemini-custom-e2e:generateContent')) {
        const bodyText = String(init?.body ?? '');
        if (bodyText.includes('Generate exactly')) {
          return {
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
                                focusTags: ['concept', 'diagram_graph'],
                                stemMarkdown:
                                  'AI Generated Question: A $10\\text{ kg}$ block is pulled on a smooth surface with $20\\text{ N}$. Find acceleration.',
                                options: [
                                  { key: 'A', markdown: '$2\\text{ m/s}^2$' },
                                  { key: 'B', markdown: '$4\\text{ m/s}^2$' },
                                  { key: 'C', markdown: '$5\\text{ m/s}^2$' },
                                  { key: 'D', markdown: '$10\\text{ m/s}^2$' },
                                ],
                                correctOption: 'A',
                                officialHint: 'Apply $a = F / m$.',
                              },
                            ],
                          }),
                        },
                      ],
                    },
                  },
                ],
              }),
          } as Response;
        }

        return {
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
                          finalAnswer: 'Option (C) — $36\\text{ N}$',
                          conceptSummary: 'Pulley tension with smooth incline.',
                          solutionMarkdown:
                            '### Step-by-Step Solution\nUsing Newton II: $$a = \\frac{60 - 20}{10} = 4\\text{ m/s}^2$$\n$$T = 6(10 - 4) = 36\\text{ N}$$',
                          needsDiagram: true,
                          diagramSpecs: [
                            {
                              title: 'Pulley & Incline FBD',
                              diagramType: 'fbd',
                              caption: 'Forces on both blocks',
                              imagePrompt: 'OLED dark FBD for pulley incline system.',
                              fallbackSvg:
                                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220"><rect width="360" height="220" fill="#111318"/></svg>',
                            },
                          ],
                          keyFormulas: ['$T = m_2(g - a)$'],
                          commonTrap: 'Remember to project weight along the incline.',
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
        } as Response;
      }

      throw new Error(`Unexpected fetch URL in E2E test: ${url}`);
    });

    vi.stubGlobal('fetch', fetchMock);

    const { container } = render(<App />);

    // Wait for starter PYQs to hydrate
    await waitFor(() => {
      expect(screen.getByText(/4\. Laws of Motion/i)).toBeInTheDocument();
    });

    // 1. Go to Library -> Paste API Key -> Select Custom Solver Model ID
    await user.click(screen.getByRole('button', { name: /Library/i }));
    const keyInput = screen.getByLabelText(/Gemini API Key/i);
    await user.type(keyInput, 'AIza-test-e2e-key');

    const solverSelect = screen.getByLabelText(/Solver & Vision Model/i);
    await user.selectOptions(solverSelect, CUSTOM_MODEL_SENTINEL);
    const customSolverInput = screen.getByLabelText(/Custom Solver Model ID/i);
    await user.type(customSolverInput, 'gemini-custom-e2e');

    // 2. Upload a JEE JSON file via Import Center
    await user.click(screen.getByRole('button', { name: /Open Import Center/i }));
    await user.click(screen.getByRole('tab', { name: /JSON/i }));
    const fileInput = document.getElementById('import-file-input') as HTMLInputElement;
    const jsonFile = new File([SAMPLE_JEE_TEMPLATE_JSON], 'jee-2024.json', {
      type: 'application/json',
    });
    // Polyfill file.text() if needed in jsdom
    if (typeof jsonFile.text !== 'function') {
      Object.defineProperty(jsonFile, 'text', {
        value: async () => SAMPLE_JEE_TEMPLATE_JSON,
      });
    }
    await user.upload(fileInput, jsonFile);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Import 2 Questions/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /Import 2 Questions/i }));
    await waitFor(() => {
      expect(screen.getByText(/Imported 2 question/i)).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /Close Import Center/i }));

    // 3. Go to Solve -> Open Laws of Motion -> Check answer -> 1-Click Solve with Gemini (KaTeX + FBD)
    await user.click(screen.getByRole('button', { name: /^Solve$/i }));
    await user.click(screen.getByText(/4\. Laws of Motion/i));

    await waitFor(() => {
      expect(screen.getByText(/Question 1 of 5/i)).toBeInTheDocument();
    });

    // Select option C (36 N) and check answer
    const optionButtons = Array.from(
      container.querySelectorAll('.option-card'),
    ) as HTMLButtonElement[];
    const optionC = optionButtons.find((btn) => btn.textContent?.includes('36'));
    expect(optionC).toBeDefined();
    await user.click(optionC!);
    await user.click(screen.getByRole('button', { name: /Check Answer/i }));
    expect(screen.getByText(/Correct!/i)).toBeInTheDocument();

    // 1-click Solve with Gemini -> verifies custom model + KaTeX + generated FBD diagram
    await user.click(screen.getByRole('button', { name: /Solve with Gemini/i }));
    await waitFor(() => {
      expect(screen.getByText(/Pulley & Incline FBD/i)).toBeInTheDocument();
    });
    expect(container.querySelectorAll('.katex').length).toBeGreaterThan(0);

    // 4. Tag Doubt, Review, and New Concept -> verify in Saved tab
    await user.click(screen.getByRole('button', { name: /^Doubt$/i }));
    await user.type(
      screen.getByLabelText(/Where did you get stuck/i),
      'Check string constraint sign',
    );
    await user.click(screen.getByRole('button', { name: /Save to Doubts/i }));

    await user.click(screen.getByRole('button', { name: /^Review$/i }));

    await user.click(screen.getByRole('button', { name: /New Concept/i }));
    await user.type(
      screen.getByLabelText(/Concept Title/i),
      'Atwood Incline Tension Shortcut',
    );
    await user.type(
      screen.getByLabelText(/Takeaway Note/i),
      'Use $T = m_2(g - a)$ directly.',
    );
    await user.click(screen.getByRole('button', { name: /Save Concept Note/i }));

    // Verify all 3 appear in Saved tab
    await user.click(screen.getByRole('button', { name: /Saved/i }));
    expect(screen.getByText(/Check string constraint sign/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Review/i }));
    expect(screen.getByRole('button', { name: /Practice as Test/i })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Concepts/i }));
    expect(screen.getByText(/Atwood Incline Tension Shortcut/i)).toBeInTheDocument();

    // 5. Go to Tests -> Start Bank Custom Test -> Answer -> Submit -> Verify Results
    await user.click(screen.getByRole('button', { name: /^Tests$/i }));
    await user.click(screen.getByRole('button', { name: /Start Bank Test/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Submit$/i })).toBeInTheDocument();
    });

    // Pick first option and submit test
    const firstOptionBtn = container.querySelector('.option-card') as HTMLButtonElement;
    if (firstOptionBtn) {
      await user.click(firstOptionBtn);
    }
    await user.click(screen.getByRole('button', { name: /^Submit$/i }));
    const dialog = screen.getByRole('dialog', { name: /Submit Test/i });
    await user.click(within(dialog).getByRole('button', { name: /Confirm Submit/i }));

    await waitFor(() => {
      expect(screen.getByText(/Chapter-wise Accuracy/i)).toBeInTheDocument();
    });

    // 6. Back to Tests -> Switch to AI Generator -> Generate & Start AI Test -> Submit
    const backToTestsBtn = container.querySelector('.top-bar-back') as HTMLButtonElement;
    expect(backToTestsBtn).toBeInTheDocument();
    await user.click(backToTestsBtn);
    await user.click(screen.getByRole('tab', { name: /AI Generator/i }));
    await user.click(screen.getByRole('button', { name: /Generate & Start AI Test/i }));

    await waitFor(() => {
      expect(screen.getByText(/AI Generated Question/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Finish & Submit/i }));
    const confirmAiDialog = screen.getByRole('dialog', { name: /Submit Test/i });
    await user.click(
      within(confirmAiDialog).getByRole('button', { name: /Confirm Submit/i }),
    );

    await waitFor(() => {
      expect(screen.getByText(/AI Custom Test/i)).toBeInTheDocument();
    });
  }, 20000);

  it('imports a multi-PYQ scanned PDF directly, auto-categorizes pre-existing and newly imported subtopics, and filters by preset chips in Solve', async () => {
    const user = userEvent.setup();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillRect: () => {},
      fillStyle: '',
    } as unknown as CanvasRenderingContext2D);

    // Seed an already-imported legacy question with a non-preset subtopic before app startup
    await phyzixDb.putQuestions([
      {
        id: 'legacy-pre-imported-1',
        exam: 'JEE_MAIN',
        year: 2022,
        chapterId: 'laws-of-motion',
        subtopic: 'Section 3: Static & Kinetic Friction',
        format: 'mcq',
        difficulty: 'medium',
        stemMarkdown: 'Legacy imported block on rough incline with friction $\\mu = 0.3$.',
        options: [
          { key: 'A', markdown: '10 N' },
          { key: 'B', markdown: '15 N' },
        ],
        correctOption: 'A',
        createdAt: '2026-01-01T00:00:00Z',
        sourcePack: 'pdf-import:old-sheet.pdf',
      },
    ]);

    let pdfPageCall = 0;
    const pdfPageResponses = [
      {
        questions: [
          {
            questionNumber: 1,
            stemMarkdown:
              'A screw gauge with pitch $1\\text{ mm}$ and $100$ circular divisions reads the diameter shown in the figure.',
            format: 'mcq',
            options: [
              { key: 'A', markdown: '$2.15\\text{ mm}$' },
              { key: 'B', markdown: '$2.25\\text{ mm}$' },
              { key: 'C', markdown: '$2.35\\text{ mm}$' },
              { key: 'D', markdown: '$2.45\\text{ mm}$' },
            ],
            chapterId: 'units-measurements',
            subtopic: 'Section 4: Screw Gauge & Vernier Calliper',
            exam: 'JEE_MAIN',
            year: 2024,
            difficulty: 'medium',
            hasDiagram: true,
            diagramBoxes: [
              { ymin: 120, xmin: 100, ymax: 340, xmax: 460, caption: 'Screw gauge reading' },
            ],
          },
          {
            questionNumber: 2,
            stemMarkdown: 'The dimensional formula of Planck constant $h$ is',
            format: 'mcq',
            options: [
              { key: 'A', markdown: '$ML^2T^{-1}$' },
              { key: 'B', markdown: '$MLT^{-1}$' },
              { key: 'C', markdown: '$ML^2T^{-2}$' },
              { key: 'D', markdown: '$M^2LT^{-1}$' },
            ],
            chapterId: 'units-measurements',
            subtopic: 'Dimensions & SI Units',
            exam: 'JEE_MAIN',
            year: 2024,
            difficulty: 'easy',
            hasDiagram: false,
            diagramBoxes: [],
          },
        ],
      },
      {
        questions: [],
        answerKeyEntries: [
          { questionNumber: 1, answer: '(2)' },
          { questionNumber: 2, answer: '(1)' },
        ],
      },
    ];

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('manifest.json')) {
        return { ok: true, status: 200, json: async () => starterManifestData } as Response;
      }
      if (url.endsWith('starter-pyqs.json')) {
        return { ok: true, status: 200, json: async () => starterPyqsData } as Response;
      }
      if (url.includes('generativelanguage.googleapis.com')) {
        const payload = pdfPageResponses[Math.min(pdfPageCall++, pdfPageResponses.length - 1)];
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              candidates: [
                {
                  finishReason: 'STOP',
                  content: { parts: [{ text: JSON.stringify(payload) }] },
                },
              ],
            }),
        } as Response;
      }
      throw new Error(`Unexpected fetch URL in PDF E2E test: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const { container } = render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/4\. Laws of Motion/i)).toBeInTheDocument();
    });

    // Verify pre-existing IndexedDB question was auto-categorized on startup without data loss
    const upgradedLegacy = await phyzixDb.getQuestion('legacy-pre-imported-1');
    expect(upgradedLegacy?.subtopic).toBe('Friction & Inclined Planes');
    expect(upgradedLegacy?.originalSubtopic).toBe('Section 3: Static & Kinetic Friction');

    // Save Gemini key in Library, test Re-categorize button, and open Import Center (defaults to PDF tab)
    await user.click(screen.getByRole('button', { name: /Library/i }));
    await user.click(screen.getByRole('button', { name: /Re-categorize Subtopics/i }));
    await waitFor(() => {
      expect(screen.getByText(/aligned to preset subtopics/i)).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/Gemini API Key/i), 'AIza-pdf-e2e-key');
    await user.click(screen.getByRole('button', { name: /Open Import Center/i }));

    expect(screen.getByRole('tab', { name: /PDF/i })).toHaveAttribute('aria-selected', 'true');
    const pdfInput = document.getElementById('pdf-file-input') as HTMLInputElement;
    const pdfFile = new File([new Uint8Array([37, 80, 68, 70])], 'jee-units-scan.pdf', {
      type: 'application/pdf',
    });
    await user.upload(pdfInput, pdfFile);

    await waitFor(() => {
      expect(screen.getByText(/Import complete/i)).toBeInTheDocument();
    });
    expect(screen.getByText('2 Imported')).toBeInTheDocument();
    expect(screen.getByText('1 Figures')).toBeInTheDocument();
    expect(screen.getByText('2 Keys')).toBeInTheDocument();
    expect(screen.getByText('2 Subtopics Mapped')).toBeInTheDocument();
    expect(screen.getByText(/Auto-Categorized Subtopics/i)).toBeInTheDocument();

    // Close Import Center -> open Solve -> Units & Measurements -> filter by preset subtopic chip
    await user.click(screen.getByRole('button', { name: /Close Import Center/i }));
    await user.click(screen.getByRole('button', { name: /^Solve$/i }));
    await user.click(screen.getByText(/1\. Units & Measurements/i));

    await waitFor(() => {
      expect(screen.getByText(/Question 1 of 2/i)).toBeInTheDocument();
    });

    // Click the preset subtopic chip to confirm the imported non-preset subtopic landed inside it!
    await user.click(screen.getByRole('button', { name: /Vernier Callipers & Screw Gauge · 1/i }));
    await waitFor(() => {
      expect(screen.getByText(/Question 1 of 1/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Screw gauge reading/i)).toBeInTheDocument();
    await waitFor(() => {
      const diagramImg = container.querySelector('.diagram-stage img') as HTMLImageElement | null;
      expect(diagramImg).toBeTruthy();
      expect(diagramImg?.src).toMatch(/^blob:/);
    });

    // Option B (reconciled from Page 2 answer key '(2)') should grade as Correct!
    const optionButtons = Array.from(
      container.querySelectorAll('.option-card'),
    ) as HTMLButtonElement[];
    const optionB = optionButtons.find((btn) => btn.textContent?.includes('2.25'));
    expect(optionB).toBeDefined();
    await user.click(optionB!);
    await user.click(screen.getByRole('button', { name: /Check Answer/i }));
    expect(screen.getByText(/Correct!/i)).toBeInTheDocument();
  }, 20000);
});
