import { CHAPTER_BY_ID, matchChapterId } from '../data/physicsCatalog';
import {
  autocategorizeImportedSubtopics,
  type SubtopicMappingSummary,
} from '../data/subtopicMatcher';
import {
  DifficultyLevel,
  ExamSource,
  OptionKey,
  PhysicsQuestion,
  QuestionOption,
} from '../types/models';

export interface ImportDefaults {
  exam?: ExamSource;
  chapterId?: string;
  sourcePack?: string;
}

export interface ImportParseResult {
  questions: PhysicsQuestion[];
  skippedDuplicates: number;
  skippedInvalid: number;
  warnings: string[];
  subtopicMappings: SubtopicMappingSummary[];
  recategorizedCount: number;
}

const OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D'];

export function computeStemFingerprint(stemMarkdown: string): string {
  return stemMarkdown
    .toLowerCase()
    .replace(/\$\$?/g, '')
    .replace(/\\text\{[^}]*\}/g, '')
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 140);
}

function normalizeExam(raw: unknown, fallback: ExamSource = 'JEE_MAIN'): ExamSource {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (cleaned === 'NEET' || cleaned.includes('NEET')) return 'NEET';
  if (cleaned === 'JEE_ADV' || cleaned.includes('ADV')) return 'JEE_ADV';
  if (cleaned === 'JEE_MAIN' || cleaned.includes('JEE')) return 'JEE_MAIN';
  if (cleaned === 'AI_GENERATED' || cleaned === 'AI') return 'AI_GENERATED';
  if (cleaned === 'CUSTOM') return 'CUSTOM';
  return fallback;
}

function normalizeDifficulty(raw: unknown): DifficultyLevel {
  if (typeof raw !== 'string') return 'medium';
  const lowered = raw.trim().toLowerCase();
  if (lowered === 'easy') return 'easy';
  if (lowered === 'hard') return 'hard';
  return 'medium';
}

function normalizeOptionKey(raw: unknown): OptionKey | undefined {
  if (raw === undefined || raw === null) return undefined;
  const s = String(raw).trim().toUpperCase().replace(/[().\s]/g, '');
  if (s === 'A' || s === '1') return 'A';
  if (s === 'B' || s === '2') return 'B';
  if (s === 'C' || s === '3') return 'C';
  if (s === 'D' || s === '4') return 'D';
  return undefined;
}

function extractOptions(record: Record<string, unknown>): QuestionOption[] | undefined {
  const rawOptions = record.options;

  if (Array.isArray(rawOptions) && rawOptions.length >= 2) {
    const mapped: QuestionOption[] = [];
    rawOptions.slice(0, 4).forEach((entry, index) => {
      const fallbackKey = OPTION_KEYS[index];
      if (typeof entry === 'string') {
        mapped.push({ key: fallbackKey, markdown: entry.trim() });
      } else if (entry && typeof entry === 'object') {
        const obj = entry as Record<string, unknown>;
        const key = normalizeOptionKey(obj.key ?? obj.label) ?? fallbackKey;
        const markdown = String(obj.markdown ?? obj.text ?? obj.value ?? '').trim();
        if (markdown) {
          mapped.push({ key, markdown });
        }
      }
    });
    if (mapped.length >= 2) return mapped;
  }

  if (rawOptions && typeof rawOptions === 'object' && !Array.isArray(rawOptions)) {
    const obj = rawOptions as Record<string, unknown>;
    const mapped: QuestionOption[] = [];
    for (const key of OPTION_KEYS) {
      const val = obj[key] ?? obj[key.toLowerCase()];
      if (typeof val === 'string' && val.trim()) {
        mapped.push({ key, markdown: val.trim() });
      }
    }
    if (mapped.length >= 2) return mapped;
  }

  // Flat columns (A/B/C/D, optionA..optionD, optA..optD, option_a..option_d)
  const flatOptions: QuestionOption[] = [];
  for (const key of OPTION_KEYS) {
    const lower = key.toLowerCase();
    const candidate =
      record[key] ??
      record[lower] ??
      record[`option${key}`] ??
      record[`option_${lower}`] ??
      record[`opt${key}`] ??
      record[`opt_${lower}`];
    if (typeof candidate === 'string' && candidate.trim()) {
      flatOptions.push({ key, markdown: candidate.trim() });
    }
  }
  return flatOptions.length >= 2 ? flatOptions : undefined;
}

function extractRawSubtopic(
  record: Record<string, unknown>,
  hasExplicitChapter: boolean,
): string | undefined {
  const candidates = [
    record.subtopic,
    record.sub_topic,
    record.subTopic,
    record.section,
    record.subSection,
    record.subsection,
    record.category,
    ...(hasExplicitChapter ? [record.topic] : []),
  ];
  for (const value of candidates) {
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return undefined;
}

function normalizeRecordToQuestion(
  record: Record<string, unknown>,
  index: number,
  defaults: ImportDefaults,
): PhysicsQuestion | null {
  const rawStem =
    record.stemMarkdown ??
    record.stem ??
    record.question ??
    record.questionText ??
    record.prompt;

  if (typeof rawStem !== 'string' || rawStem.trim().length < 5) {
    return null;
  }
  const stemMarkdown = rawStem.trim();
  const options = extractOptions(record);

  const rawAnswer =
    record.correctOption ?? record.answer ?? record.correct ?? record.key;
  const correctOption = normalizeOptionKey(rawAnswer);

  let numericalAnswer: PhysicsQuestion['numericalAnswer'];
  const rawNum = record.numericalAnswer;
  if (rawNum && typeof rawNum === 'object') {
    const numObj = rawNum as Record<string, unknown>;
    const parsedVal = Number(numObj.value);
    if (Number.isFinite(parsedVal)) {
      numericalAnswer = {
        value: parsedVal,
        tolerance: Number.isFinite(Number(numObj.tolerance))
          ? Number(numObj.tolerance)
          : 0.05,
        unit: typeof numObj.unit === 'string' ? numObj.unit.trim() : undefined,
      };
    }
  } else if (!options && rawAnswer !== undefined && rawAnswer !== null) {
    const numeric = Number(String(rawAnswer).trim());
    if (Number.isFinite(numeric)) {
      numericalAnswer = {
        value: numeric,
        tolerance: 0.05,
        unit: typeof record.unit === 'string' ? record.unit.trim() : undefined,
      };
    }
  }

  const format: PhysicsQuestion['format'] =
    record.format === 'numerical' || (!options && numericalAnswer)
      ? 'numerical'
      : 'mcq';

  if (format === 'mcq' && (!options || options.length < 2)) {
    return null;
  }
  if (format === 'numerical' && !numericalAnswer) {
    return null;
  }

  const explicitChapter =
    typeof record.chapterId === 'string' && record.chapterId.trim()
      ? record.chapterId.trim()
      : typeof record.chapter === 'string' && record.chapter.trim()
        ? record.chapter.trim()
        : undefined;

  const rawSubtopic = extractRawSubtopic(record, Boolean(explicitChapter));
  const rawChapter =
    explicitChapter ??
    (typeof record.topic === 'string' && record.topic.trim()
      ? record.topic.trim()
      : rawSubtopic);

  const chapterId =
    defaults.chapterId && CHAPTER_BY_ID[defaults.chapterId]
      ? defaults.chapterId
      : matchChapterId(rawChapter, stemMarkdown);

  const yearCandidate = Number(record.year);
  const year =
    Number.isInteger(yearCandidate) &&
    yearCandidate >= 1980 &&
    yearCandidate <= 2035
      ? yearCandidate
      : undefined;

  const exam = normalizeExam(record.exam, defaults.exam ?? 'JEE_MAIN');
  const id =
    typeof record.id === 'string' && record.id.trim()
      ? record.id.trim()
      : `imp-${exam.toLowerCase()}-${Date.now().toString(36)}-${index}`;

  return {
    id,
    exam,
    year,
    shiftOrPaper:
      typeof record.shiftOrPaper === 'string'
        ? record.shiftOrPaper.trim()
        : typeof record.shift === 'string'
          ? record.shift.trim()
          : undefined,
    chapterId,
    subtopic: rawSubtopic,
    format,
    difficulty: normalizeDifficulty(record.difficulty),
    stemMarkdown,
    options: format === 'mcq' ? options : undefined,
    correctOption: format === 'mcq' ? correctOption : undefined,
    numericalAnswer: format === 'numerical' ? numericalAnswer : undefined,
    officialHint:
      typeof record.officialHint === 'string'
        ? record.officialHint.trim()
        : typeof record.hint === 'string'
          ? record.hint.trim()
          : undefined,
    createdAt:
      typeof record.createdAt === 'string' && record.createdAt
        ? record.createdAt
        : new Date().toISOString(),
    sourcePack: defaults.sourcePack ?? 'user-import',
  };
}

/**
 * Parses a JSON array (or `{ questions: [...] }` envelope) of JEE/NEET questions,
 * auto-mapping chapters, batch-clustering imported subtopics into canonical preset
 * subtopics, and skipping duplicates against existingQuestions.
 */
export function parseImportedQuestionsJson(
  rawJson: string,
  existingQuestions: PhysicsQuestion[],
  defaults: ImportDefaults = {},
): ImportParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Could not parse JSON. Check syntax and try again.');
  }

  const list = Array.isArray(parsed)
    ? parsed
    : parsed &&
        typeof parsed === 'object' &&
        Array.isArray((parsed as { questions?: unknown[] }).questions)
      ? (parsed as { questions: unknown[] }).questions
      : null;

  if (!list) {
    throw new Error(
      'JSON must be an array of question objects or an object containing a "questions" array.',
    );
  }

  const seenFingerprints = new Set(
    existingQuestions.map((q) => computeStemFingerprint(q.stemMarkdown)),
  );
  const seenIds = new Set(existingQuestions.map((q) => q.id));

  const parsedQuestions: PhysicsQuestion[] = [];
  const warnings: string[] = [];
  let skippedDuplicates = 0;
  let skippedInvalid = 0;

  list.forEach((item, index) => {
    if (!item || typeof item !== 'object') {
      skippedInvalid += 1;
      return;
    }
    const normalized = normalizeRecordToQuestion(
      item as Record<string, unknown>,
      index,
      defaults,
    );
    if (!normalized) {
      skippedInvalid += 1;
      warnings.push(`Row ${index + 1} skipped: missing stem or valid options/numerical answer.`);
      return;
    }
    const fp = computeStemFingerprint(normalized.stemMarkdown);
    if (seenIds.has(normalized.id) || seenFingerprints.has(fp)) {
      skippedDuplicates += 1;
      return;
    }
    seenIds.add(normalized.id);
    seenFingerprints.add(fp);
    parsedQuestions.push(normalized);
  });

  const categorized = autocategorizeImportedSubtopics(parsedQuestions, {
    preserveExistingExact: false,
  });

  return {
    questions: categorized.questions,
    skippedDuplicates,
    skippedInvalid,
    warnings,
    subtopicMappings: categorized.mappings,
    recategorizedCount: categorized.recategorizedCount,
  };
}

/**
 * RFC-4180 compliant CSV parser that properly handles quoted commas,
 * escaped quotes (""), and multi-line LaTeX cells.
 */
export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const input = csvText.replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    const next = input[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim().length > 0));
}

export function parseImportedQuestionsCsv(
  csvText: string,
  existingQuestions: PhysicsQuestion[],
  defaults: ImportDefaults = {},
): ImportParseResult {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new Error('CSV must contain a header row and at least one question row.');
  }

  const headers = rows[0].map((h) => h.trim());
  const records: Record<string, unknown>[] = [];

  for (let r = 1; r < rows.length; r += 1) {
    const values = rows[r];
    const record: Record<string, unknown> = {};
    headers.forEach((header, idx) => {
      if (!header) return;
      record[header] = values[idx] ?? '';
    });
    records.push(record);
  }

  return parseImportedQuestionsJson(
    JSON.stringify(records),
    existingQuestions,
    defaults,
  );
}

export const SAMPLE_JEE_TEMPLATE_JSON = JSON.stringify(
  [
    {
      exam: 'JEE_MAIN',
      year: 2024,
      shiftOrPaper: 'Jan Shift 1',
      chapter: 'Laws of Motion',
      subtopic: 'Friction & Inclined Planes',
      difficulty: 'medium',
      question:
        'A block of mass $m = 5\\text{ kg}$ rests on a rough horizontal table ($\\mu_s = 0.4, \\mu_k = 0.3$). A horizontal force of $15\\text{ N}$ is applied to the block. Taking $g = 10\\text{ m/s}^2$, find the frictional force acting on the block.',
      A: '$15\\text{ N}$',
      B: '$20\\text{ N}$',
      C: '$10\\text{ N}$',
      D: '$0\\text{ N}$',
      answer: 'A',
      hint: 'Check limiting static friction f_max = μ_s mg = 20 N before assuming motion.',
    },
    {
      exam: 'JEE_ADV',
      year: 2023,
      shiftOrPaper: 'Paper 1',
      chapter: 'Electrostatic Potential & Capacitance',
      difficulty: 'hard',
      format: 'numerical',
      question:
        'Two identical capacitors of capacitance $4\\,\\mu\\text{F}$ each are connected in series across a $10\\text{ V}$ supply. Find the total energy stored in microjoules ($\\mu\\text{J}$).',
      answer: 100,
      unit: 'μJ',
    },
  ],
  null,
  2,
);
