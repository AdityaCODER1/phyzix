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
    expect(res.questions[0].subtopic).toBe(
      'Lens Maker Formula, Lens Combinations & Silvered Lens',
    );
    // Second row had empty chapter -> inferred from Carnot keyword
    expect(res.questions[1].chapterId).toBe('thermodynamics');
    expect(res.questions[1].subtopic).toBe(
      'Carnot Engine, Efficiency & Refrigerators',
    );
  });

  it('auto-categorizes similarly named imported subtopic/section columns into canonical presets and reports mappings', () => {
    const csv = [
      'exam,year,chapter,section,question,A,B,C,D,answer',
      'JEE_MAIN,2023,"Laws of Motion","Section 1: Atwood Pulley Systems","Two blocks of masses 2 kg and 3 kg hang over a smooth pulley.","2 m/s2","4 m/s2","6 m/s2","8 m/s2",A',
      'JEE_MAIN,2024,"Laws of Motion","Atwood Pulley Systems","Find string tension in the connected pulley blocks.","12 N","24 N","30 N","40 N",B',
      'NEET,2022,"Current Electricity","Metre Bridge Experiment","A balanced metre bridge gives null point at 40 cm.","2 ohm","3 ohm","4 ohm","6 ohm",B',
    ].join('\n');

    const res = parseImportedQuestionsCsv(csv, []);
    expect(res.questions).toHaveLength(3);
    expect(res.questions[0].subtopic).toBe('Pulley & Constraint Relations');
    expect(res.questions[1].subtopic).toBe('Pulley & Constraint Relations');
    expect(res.questions[0].originalSubtopic).toBe('Section 1: Atwood Pulley Systems');
    expect(res.questions[2].subtopic).toBe(
      'Wheatstone Bridge, Meter Bridge & Potentiometer',
    );
    expect(res.subtopicMappings.length).toBe(2);
    expect(res.recategorizedCount).toBe(3);
  });
});

describe('Lean mobile JSON backup export & restore round-trip', () => {
  beforeEach(async () => {
    await phyzixDb.clearAll();
  });

  it('always includes uploaded question diagram blobs while keeping AI solution PNGs opt-in and normalizes legacy subtopics on restore', async () => {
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

    // Simulate an older backup with a non-preset raw subtopic
    fullArchive.questions[0].subtopic = 'Static & Kinetic Friction';

    // Wipe DB and verify clean restore round-trip + subtopic auto-categorization
    await phyzixDb.clearAll();
    expect(await phyzixDb.getAllQuestions()).toHaveLength(0);

    const summary = await importBackupArchive(JSON.stringify(fullArchive));
    expect(summary.questionsRestored).toBe(2);
    expect(summary.statesRestored).toBe(1);
    expect(summary.blobsRestored).toBe(2);

    const restoredQ0 = await phyzixDb.getQuestion(parsed.questions[0].id);
    expect(restoredQ0?.subtopic).toBe('Friction & Inclined Planes');
    expect(restoredQ0?.originalSubtopic).toBe('Static & Kinetic Friction');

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
