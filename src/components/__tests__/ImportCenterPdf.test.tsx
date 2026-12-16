import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_APP_SETTINGS, PhysicsQuestion } from '../../types/models';
import { phyzixDb } from '../../services/db';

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
vi.mock('../../utils/imageCompression', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/imageCompression')>();
  return {
    ...actual,
    canvasToPageJpegPayload: async () => ({
      blob: new Blob(['p'], { type: 'image/jpeg' }),
      mimeType: 'image/jpeg',
      base64: 'cA==',
    }),
    cropDiagramFromCanvas: async () => null,
  };
});

import { ImportCenterSheet } from '../ImportCenterSheet';

const reply = (questions: unknown[]) =>
  ({
    ok: true,
    status: 200,
    text: async () =>
      JSON.stringify({
        candidates: [
          { finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ questions }) }] } },
        ],
      }),
  }) as Response;

const mcq = (stem: string) => ({
  stemMarkdown: stem,
  format: 'mcq',
  options: [
    { key: 'A', markdown: '1' },
    { key: 'B', markdown: '2' },
  ],
  chapterId: 'kinematics',
  exam: 'NEET',
  difficulty: 'easy',
  hasDiagram: false,
  diagramBoxes: [],
});

describe('Import Center · PDF tab', () => {
  beforeEach(async () => {
    await phyzixDb.clearAll();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillRect: () => {},
      fillStyle: '',
    } as unknown as CanvasRenderingContext2D);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('defaults to the PDF tab, imports a multi-question PDF directly and shows live stats', async () => {
    const user = userEvent.setup();
    let call = 0;
    const pages = [
      [mcq('A car accelerates uniformly from rest. Find distance in 5 s.'), mcq('A stone is thrown vertically upward. Find max height.')],
      [mcq('Two trains approach each other on a straight track. Find relative speed.')],
    ];
    vi.stubGlobal('fetch', vi.fn(async () => reply(pages[call++])));
    const saved: PhysicsQuestion[] = [];

    render(
      <ImportCenterSheet
        isOpen
        existingQuestions={[]}
        settings={{ ...DEFAULT_APP_SETTINGS, geminiApiKey: 'AIza-test' }}
        onClose={() => {}}
        onImportedQuestions={async (qs) => {
          saved.push(...qs);
        }}
        onRequireApiKey={() => {}}
      />,
    );

    expect(screen.getByRole('tab', { name: /PDF/i })).toHaveAttribute('aria-selected', 'true');
    const input = document.getElementById('pdf-file-input') as HTMLInputElement;
    expect(input.accept).toContain('.pdf');
    expect(input.multiple).toBe(true);

    await user.upload(input, new File([new Uint8Array([37, 80, 68, 70])], 'neet-kinematics.pdf', { type: 'application/pdf' }));

    await waitFor(() => expect(screen.getByText(/Import complete/i)).toBeInTheDocument(), { timeout: 4000 });
    expect(screen.getByText('3 Imported')).toBeInTheDocument();
    expect(saved).toHaveLength(3);
    expect(saved.every((q) => q.sourcePack === 'pdf-import:neet-kinematics.pdf')).toBe(true);
    expect((await phyzixDb.getAllQuestions()).length).toBe(3);
  });

  it('asks for an API key first when none is saved', async () => {
    const user = userEvent.setup();
    const onRequireApiKey = vi.fn();
    render(
      <ImportCenterSheet
        isOpen
        existingQuestions={[]}
        settings={{ ...DEFAULT_APP_SETTINGS, geminiApiKey: '' }}
        onClose={() => {}}
        onImportedQuestions={async () => {}}
        onRequireApiKey={onRequireApiKey}
      />,
    );
    await user.upload(
      document.getElementById('pdf-file-input') as HTMLInputElement,
      new File(['x'], 'a.pdf', { type: 'application/pdf' }),
    );
    expect(onRequireApiKey).toHaveBeenCalledTimes(1);
  });
});
