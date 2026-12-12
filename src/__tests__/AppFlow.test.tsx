import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import starterManifestData from '../../public/data/manifest.json';
import starterPyqsData from '../../public/data/starter-pyqs.json';
import { App } from '../App';
import { phyzixDb } from '../services/db';
import { SAMPLE_JEE_TEMPLATE_JSON } from '../services/importers';
import { CUSTOM_MODEL_SENTINEL } from '../types/models';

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
});
