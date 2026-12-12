import { beforeEach, describe, expect, it } from 'vitest';
import {
  exportBackupArchive,
  importBackupArchive,
  phyzixDb,
} from '../db';
import {
  parseImportedQuestionsCsv,
  parseImportedQuestionsJson,
  SAMPLE_JEE_TEMPLATE_JSON,
} from '../importers';

describe('JEE/NEET JSON & CSV importers', () => {
  it('auto-maps chapters, parses MCQs & numericals, and skips duplicates from JSON', () => {
    const first = parseImportedQuestionsJson(SAMPLE_JEE_TEMPLATE_JSON, []);
    expect(first.questions).toHaveLength(2);
    expect(first.skippedDuplicates).toBe(0);
    expect(first.questions[0].chapterId).toBe('laws-of-motion');
    expect(first.questions[0].format).toBe('mcq');
    expect(first.questions[1].chapterId).toBe(
      'electrostatic-potential-capacitance',
    );
    expect(first.questions[1].format).toBe('numerical');
    expect(first.questions[1].numericalAnswer?.value).toBe(100);

    // Re-importing the same JSON skips both duplicates
    const second = parseImportedQuestionsJson(
      SAMPLE_JEE_TEMPLATE_JSON,
      first.questions,
    );
    expect(second.questions).toHaveLength(0);
    expect(second.skippedDuplicates).toBe(2);
  });

  it('parses RFC-4180 CSV with quoted commas and LaTeX math and infers chapters', () => {
    const csv = [
      'exam,year,chapter,question,A,B,C,D,answer',
      'NEET,2023,"Ray Optics","A convex lens of focal length $f = 20\\text{ cm}$, placed in air, forms a real image.","10 cm","20 cm","40 cm","60 cm",B',
      'JEE_MAIN,2024,"","A Carnot engine operates between $500\\text{ K}$ and $300\\text{ K}$, find efficiency.","20%","40%","60%","80%",B',
    ].join('\n');

    const res = parseImportedQuestionsCsv(csv, []);
    expect(res.questions).toHaveLength(2);
    expect(res.questions[0].chapterId).toBe('ray-optics');
    expect(res.questions[0].correctOption).toBe('B');
    // Second row had empty chapter -> inferred from Carnot keyword
    expect(res.questions[1].chapterId).toBe('thermodynamics');
  });
});

describe('Lean mobile JSON backup export & restore round-trip', () => {
  beforeEach(async () => {
    await phyzixDb.clearAll();
  });

  it('always includes uploaded question diagram blobs while keeping AI solution PNGs opt-in', async () => {
    const parsed = parseImportedQuestionsJson(SAMPLE_JEE_TEMPLATE_JSON, []);
    await phyzixDb.putQuestions(parsed.questions);
    await phyzixDb.putQuestionState({
      questionId: parsed.questions[0].id,
      status: 'correct',
      attemptsCount: 1,
      isDoubt: true,
      doubtNote: 'Check limiting friction inequality',
      isForReview: true,
      isConceptLearned: true,
      conceptTitle: 'Static vs Kinetic Friction',
      conceptNoteMarkdown: '$f_s \\le \\mu_s N$',
      updatedAt: '2026-12-12T00:00:00Z',
    });

    await phyzixDb.saveMediaBlob({
      blobKey: 'q-uploaded-photo-1',
      blob: new Blob(['question-image-bytes'], { type: 'image/jpeg' }),
      mimeType: 'image/jpeg',
      kind: 'question_diagram',
    });
    await phyzixDb.saveMediaBlob({
      blobKey: 'sol-ai-fbd-1',
      blob: new Blob(['ai-generated-fbd-png-bytes'], { type: 'image/png' }),
      mimeType: 'image/png',
      kind: 'solution_diagram',
    });

    // Default lean backup: includes question_diagram, excludes solution_diagram
    const leanArchive = await exportBackupArchive();
    expect(leanArchive.includeAiDiagramBlobs).toBe(false);
    expect(leanArchive.mediaBlobs).toHaveLength(1);
    expect(leanArchive.mediaBlobs[0].blobKey).toBe('q-uploaded-photo-1');

    // Full backup with opt-in toggle enabled: includes both
    const fullArchive = await exportBackupArchive({
      includeAiDiagramBlobs: true,
    });
    expect(fullArchive.includeAiDiagramBlobs).toBe(true);
    expect(fullArchive.mediaBlobs).toHaveLength(2);

    // Wipe DB and verify clean restore round-trip
    await phyzixDb.clearAll();
    expect(await phyzixDb.getAllQuestions()).toHaveLength(0);

    const summary = await importBackupArchive(JSON.stringify(fullArchive));
    expect(summary.questionsRestored).toBe(2);
    expect(summary.statesRestored).toBe(1);
    expect(summary.blobsRestored).toBe(2);

    const restoredState = await phyzixDb.getQuestionState(
      parsed.questions[0].id,
    );
    expect(restoredState?.conceptTitle).toBe('Static vs Kinetic Friction');
    expect(restoredState?.isDoubt).toBe(true);

    const restoredQBlob = await phyzixDb.getMediaBlob('q-uploaded-photo-1');
    const restoredSolBlob = await phyzixDb.getMediaBlob('sol-ai-fbd-1');
    expect(restoredQBlob).toBeDefined();
    expect(restoredSolBlob).toBeDefined();
  });
});
