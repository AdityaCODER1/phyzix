import { ChangeEvent, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  FileText,
  FileUp,
  Loader2,
  PenLine,
  Square,
  Upload,
} from 'lucide-react';
import { CHAPTER_BY_ID, PHYSICS_CHAPTERS } from '../data/physicsCatalog';
import {
  matchSubtopic,
  type SubtopicMappingSummary,
} from '../data/subtopicMatcher';
import { phyzixDb } from '../services/db';
import {
  extractPyqFromImageWithGemini,
  VisionOcrExtractedQuestion,
} from '../services/gemini';
import {
  importMultiPyqsFromImageFiles,
  importPyqsFromPdfFiles,
  type PdfImportProgress,
  type PdfImportStats,
} from '../services/pdfImporter';
import {
  ImportParseResult,
  parseImportedQuestionsCsv,
  parseImportedQuestionsJson,
  SAMPLE_JEE_TEMPLATE_JSON,
} from '../services/importers';
import {
  AppSettings,
  DifficultyLevel,
  ExamSource,
  OptionKey,
  PhysicsQuestion,
  QuestionDiagram,
  QuestionFormat,
} from '../types/models';
import { compressImageForUpload } from '../utils/imageCompression';
import { BottomSheet } from './BottomSheet';
import { RichMathMarkdown } from './RichMathMarkdown';

type ImportTab = 'pdf' | 'ocr' | 'file' | 'manual';

interface DirectImportRun {
  active: boolean;
  finished: boolean;
  aborted: boolean;
  label: string;
  progress: PdfImportProgress | null;
  stats: PdfImportStats | null;
  subtopicMappings: SubtopicMappingSummary[];
  errors: string[];
  preview: PhysicsQuestion[];
}

const IDLE_RUN: DirectImportRun = {
  active: false,
  finished: false,
  aborted: false,
  label: '',
  progress: null,
  stats: null,
  subtopicMappings: [],
  errors: [],
  preview: [],
};

interface PendingOcrDraft {
  id: string;
  fileName: string;
  previewUrl: string;
  blob: Blob;
  mimeType: string;
  keepDiagram: boolean;
  data: VisionOcrExtractedQuestion;
}

export interface ImportCenterSheetProps {
  isOpen: boolean;
  existingQuestions: PhysicsQuestion[];
  settings: AppSettings;
  onClose: () => void;
  onImportedQuestions: (questions: PhysicsQuestion[]) => Promise<void>;
  onRequireApiKey: (onKeySaved: (updated: AppSettings) => void) => void;
}

export function ImportCenterSheet({
  isOpen,
  existingQuestions,
  settings,
  onClose,
  onImportedQuestions,
  onRequireApiKey,
}: ImportCenterSheetProps) {
  const [activeTab, setActiveTab] = useState<ImportTab>('pdf');

  // Tab 0/Photo: direct multi-PYQ import (PDF pages or photos) streamed into IndexedDB
  const [pageRange, setPageRange] = useState<string>('');
  const [directPhoto, setDirectPhoto] = useState<boolean>(true);
  const [run, setRun] = useState<DirectImportRun>(IDLE_RUN);
  const abortRef = useRef<AbortController | null>(null);

  // Tab 1: File JSON / CSV
  const [defaultExam, setDefaultExam] = useState<ExamSource>('JEE_MAIN');
  const [overrideChapterId, setOverrideChapterId] = useState<string>('');
  const [filePreview, setFilePreview] = useState<ImportParseResult | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileSuccess, setFileSuccess] = useState<string | null>(null);

  // Tab 2: Vision OCR
  const [ocrDrafts, setOcrDrafts] = useState<PendingOcrDraft[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocrSuccess, setOcrSuccess] = useState<string | null>(null);

  // Tab 3: Manual composer
  const [manualExam, setManualExam] = useState<ExamSource>('JEE_MAIN');
  const [manualChapterId, setManualChapterId] = useState<string>('laws-of-motion');
  const [manualSubtopic, setManualSubtopic] = useState<string>('');
  const [manualYear, setManualYear] = useState<string>('2024');
  const [manualDifficulty, setManualDifficulty] = useState<DifficultyLevel>('medium');
  const [manualFormat, setManualFormat] = useState<QuestionFormat>('mcq');
  const [manualStem, setManualStem] = useState<string>('');
  const [manualOpts, setManualOpts] = useState<Record<OptionKey, string>>({
    A: '',
    B: '',
    C: '',
    D: '',
  });
  const [manualCorrectOpt, setManualCorrectOpt] = useState<OptionKey>('A');
  const [manualNumVal, setManualNumVal] = useState<string>('');
  const [manualNumUnit, setManualNumUnit] = useState<string>('');
  const [manualDiagramBlob, setManualDiagramBlob] = useState<{
    blob: Blob;
    mimeType: string;
    name: string;
  } | null>(null);
  const [manualStatus, setManualStatus] = useState<string | null>(null);

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_JEE_TEMPLATE_JSON], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'phyzix-sample-jee-pyqs.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileError(null);
    setFileSuccess(null);

    try {
      const text = await file.text();
      const defaults = {
        exam: defaultExam,
        chapterId: overrideChapterId || undefined,
        sourcePack: `import:${file.name}`,
      };
      const result = file.name.toLowerCase().endsWith('.csv')
        ? parseImportedQuestionsCsv(text, existingQuestions, defaults)
        : parseImportedQuestionsJson(text, existingQuestions, defaults);
      setFilePreview(result);
    } catch (err) {
      setFilePreview(null);
      setFileError(
        err instanceof Error ? err.message : 'Could not parse uploaded file.',
      );
    }
  };

  const handleConfirmFileImport = async () => {
    if (!filePreview || filePreview.questions.length === 0) return;
    await onImportedQuestions(filePreview.questions);
    setFileSuccess(
      `Imported ${filePreview.questions.length} question(s) into your local Phyzix bank.`,
    );
    setFilePreview(null);
  };

  const runVisionOcrFiles = async (
    files: File[],
    activeSettings: AppSettings,
  ) => {
    setIsScanning(true);
    setOcrError(null);
    setOcrSuccess(null);

    const nextDrafts: PendingOcrDraft[] = [];
    try {
      for (const file of files) {
        const compressed = await compressImageForUpload(file, {
          maxDimension: 1600,
          maxBytes: 450 * 1024,
        });
        const extracted = await extractPyqFromImageWithGemini({
          base64: compressed.base64,
          mimeType: compressed.mimeType,
          settings: activeSettings,
        });
        nextDrafts.push({
          id: `ocr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          fileName: file.name,
          previewUrl: URL.createObjectURL(compressed.blob),
          blob: compressed.blob,
          mimeType: compressed.mimeType,
          keepDiagram: extracted.hasDiagram,
          data: extracted,
        });
      }
      setOcrDrafts((prev) => [...prev, ...nextDrafts]);
    } catch (err) {
      setOcrError(
        err instanceof Error ? err.message : 'Vision OCR extraction failed.',
      );
    } finally {
      setIsScanning(false);
    }
  };

  const runDirectImport = async (
    kind: 'pdf' | 'photo',
    files: File[],
    activeSettings: AppSettings,
  ) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setRun({ ...IDLE_RUN, active: true, label: kind === 'pdf' ? 'PDF import' : 'Photo import' });

    const common = {
      files,
      settings: activeSettings,
      defaultExam,
      chapterOverrideId: overrideChapterId || null,
      existingQuestions,
      signal: controller.signal,
      onProgress: (progress: PdfImportProgress) =>
        setRun((prev) => ({ ...prev, progress, stats: progress.stats })),
      onQuestionsBatchImported: async (batch: PhysicsQuestion[]) => {
        await onImportedQuestions(batch);
        setRun((prev) => ({
          ...prev,
          preview: [
            ...batch.filter((q) => !prev.preview.some((p) => p.id === q.id)),
            ...prev.preview.filter((p) => !batch.some((q) => q.id === p.id)),
          ].slice(0, 4),
        }));
      },
    };

    try {
      const result =
        kind === 'pdf'
          ? await importPyqsFromPdfFiles({ ...common, pageRangeSpec: pageRange })
          : await importMultiPyqsFromImageFiles(common);
      setRun((prev) => ({
        ...prev,
        active: false,
        finished: true,
        aborted: result.aborted,
        stats: result.stats,
        subtopicMappings: result.subtopicMappings,
        errors: result.errors,
      }));
    } catch (err) {
      setRun((prev) => ({
        ...prev,
        active: false,
        finished: true,
        errors: [err instanceof Error ? err.message : 'Import failed.'],
      }));
    } finally {
      abortRef.current = null;
    }
  };

  const handlePdfFileSelect = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'),
    );
    event.target.value = '';
    if (files.length === 0) return;
    if (!settings.geminiApiKey.trim()) {
      onRequireApiKey((updated) => {
        void runDirectImport('pdf', files, updated);
      });
      return;
    }
    void runDirectImport('pdf', files, settings);
  };

  const handleStopImport = () => abortRef.current?.abort();

  const handleOcrFileSelect = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;
    if (directPhoto) {
      event.target.value = '';
      if (!settings.geminiApiKey.trim()) {
        onRequireApiKey((updated) => {
          void runDirectImport('photo', files, updated);
        });
        return;
      }
      void runDirectImport('photo', files, settings);
      return;
    }
    if (!settings.geminiApiKey.trim()) {
      onRequireApiKey((updated) => {
        void runVisionOcrFiles(files, updated);
      });
      return;
    }
    void runVisionOcrFiles(files, settings);
  };

  const handleSaveOcrDrafts = async () => {
    if (ocrDrafts.length === 0) return;
    const savedQuestions: PhysicsQuestion[] = [];

    for (const draft of ocrDrafts) {
      let questionDiagrams: QuestionDiagram[] | undefined;
      if (draft.keepDiagram) {
        const blobKey = `q-ocr-${draft.id}`;
        await phyzixDb.saveMediaBlob({
          blobKey,
          blob: draft.blob,
          mimeType: draft.mimeType,
          kind: 'question_diagram',
        });
        questionDiagrams = [
          {
            id: `diag-${draft.id}`,
            source: 'indexeddb_blob',
            blobKey,
            mimeType: draft.mimeType,
            caption: `Scanned figure (${draft.fileName})`,
          },
        ];
      }

      const subMatch = matchSubtopic(
        draft.data.chapterId,
        draft.data.subtopic,
        draft.data.stemMarkdown,
      );

      savedQuestions.push({
        id: `ocr-q-${draft.id}`,
        exam: draft.data.exam,
        year: draft.data.year,
        chapterId: draft.data.chapterId,
        subtopic: subMatch.subtopic || undefined,
        originalSubtopic:
          draft.data.originalSubtopic &&
          draft.data.originalSubtopic !== subMatch.subtopic
            ? draft.data.originalSubtopic
            : subMatch.originalSubtopic,
        format: draft.data.format,
        difficulty: draft.data.difficulty,
        stemMarkdown: draft.data.stemMarkdown,
        options: draft.data.options,
        correctOption: draft.data.correctOption,
        numericalAnswer: draft.data.numericalAnswer,
        questionDiagrams,
        createdAt: new Date().toISOString(),
        sourcePack: 'vision-ocr',
      });
      URL.revokeObjectURL(draft.previewUrl);
    }

    await onImportedQuestions(savedQuestions);
    setOcrDrafts([]);
    setOcrSuccess(
      `Saved ${savedQuestions.length} scanned PYQ(s) to your local bank.`,
    );
  };

  const handleManualDiagramSelect = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageForUpload(file);
    setManualDiagramBlob({
      blob: compressed.blob,
      mimeType: compressed.mimeType,
      name: file.name,
    });
  };

  const handleSaveManualQuestion = async () => {
    setManualStatus(null);
    if (manualStem.trim().length < 5) {
      setManualStatus('Enter a physics question stem first.');
      return;
    }

    const qId = `manual-${Date.now().toString(36)}`;
    let questionDiagrams: QuestionDiagram[] | undefined;
    if (manualDiagramBlob) {
      const blobKey = `q-manual-${qId}`;
      await phyzixDb.saveMediaBlob({
        blobKey,
        blob: manualDiagramBlob.blob,
        mimeType: manualDiagramBlob.mimeType,
        kind: 'question_diagram',
      });
      questionDiagrams = [
        {
          id: `diag-${qId}`,
          source: 'indexeddb_blob',
          blobKey,
          mimeType: manualDiagramBlob.mimeType,
          caption: manualDiagramBlob.name,
        },
      ];
    }

    const parsedYear = Number(manualYear);
    const resolvedManualSubtopic = manualSubtopic.trim()
      ? manualSubtopic.trim()
      : matchSubtopic(manualChapterId, undefined, manualStem.trim()).subtopic ||
        undefined;
    const question: PhysicsQuestion = {
      id: qId,
      exam: manualExam,
      year:
        Number.isInteger(parsedYear) && parsedYear >= 1980
          ? parsedYear
          : undefined,
      chapterId: manualChapterId,
      subtopic: resolvedManualSubtopic,
      format: manualFormat,
      difficulty: manualDifficulty,
      stemMarkdown: manualStem.trim(),
      options:
        manualFormat === 'mcq'
          ? (['A', 'B', 'C', 'D'] as OptionKey[]).map((key) => ({
              key,
              markdown: manualOpts[key].trim() || `Option ${key}`,
            }))
          : undefined,
      correctOption: manualFormat === 'mcq' ? manualCorrectOpt : undefined,
      numericalAnswer:
        manualFormat === 'numerical'
          ? {
              value: Number(manualNumVal) || 0,
              tolerance: 0.05,
              unit: manualNumUnit.trim() || undefined,
            }
          : undefined,
      questionDiagrams,
      createdAt: new Date().toISOString(),
      sourcePack: 'manual',
    };

    await onImportedQuestions([question]);
    setManualStem('');
    setManualOpts({ A: '', B: '', C: '', D: '' });
    setManualNumVal('');
    setManualDiagramBlob(null);
    setManualStatus('Question saved to your local Phyzix bank.');
  };

  const selectedChapter = CHAPTER_BY_ID[manualChapterId];

  const renderRunCard = () => {
    if (!run.active && !run.finished) return null;
    const pg = run.progress;
    const pct =
      pg && pg.pageCountInRange > 0
        ? Math.round(
            (((pg.fileIndex * pg.pageCountInRange +
              (run.active ? pg.pageOrdinal - 1 : pg.pageOrdinal)) /
              (pg.fileCount * pg.pageCountInRange)) *
              100),
          )
        : run.finished
          ? 100
          : 0;
    const st = run.stats;
    return (
      <div className="ios-card-elevated stack-sm" aria-live="polite" data-testid="direct-import-card">
        <div className="row-between">
          <strong style={{ fontSize: 13 }}>
            {run.active
              ? pg
                ? `${pg.fileName}`
                : 'Preparing…'
              : run.aborted
                ? 'Import stopped'
                : 'Import complete'}
          </strong>
          {run.active ? (
            <button type="button" className="btn btn-sm btn-coral" onClick={handleStopImport}>
              <Square size={12} />
              Stop
            </button>
          ) : (
            <CheckCircle2 size={16} color="var(--accent-green)" />
          )}
        </div>
        {run.active && pg && (
          <div className="field-help" style={{ margin: 0 }}>
            Page {pg.pageOrdinal} of {pg.pageCountInRange}
            {pg.fileCount > 1 ? ` · File ${pg.fileIndex + 1} of ${pg.fileCount}` : ''}
            {pg.message ? ` · ${pg.message}` : ''}
          </div>
        )}
        <div className="progress-track">
          <div className="progress-fill green" style={{ width: `${Math.min(100, pct)}%` }} />
        </div>
        {st && (
          <div className="meta-row">
            <span className="badge badge-green">{st.imported} Imported</span>
            <span className="badge badge-blue">{st.diagramsCropped} Figures</span>
            <span className="badge badge-teal">{st.answerKeysMatched} Keys</span>
            {st.subtopicsMapped > 0 && (
              <span className="badge badge-teal">{st.subtopicsMapped} Subtopics Mapped</span>
            )}
            {st.duplicatesSkipped > 0 && (
              <span className="badge badge-amber">{st.duplicatesSkipped} Dupes</span>
            )}
            {st.pagesFailed > 0 && <span className="badge badge-coral">{st.pagesFailed} Failed</span>}
          </div>
        )}
        {run.subtopicMappings.length > 0 && (
          <div
            className="stack-xs"
            style={{
              borderTop: '1px solid var(--border-hairline)',
              paddingTop: 6,
            }}
          >
            <span className="field-label" style={{ fontSize: 11 }}>
              Auto-Categorized Subtopics
            </span>
            {run.subtopicMappings.slice(0, 4).map((m) => (
              <div
                key={`${m.chapterId}-${m.targetSubtopic}`}
                style={{ fontSize: 11, color: 'var(--text-secondary)' }}
              >
                {m.rawSubtopics.slice(0, 2).join(', ')} →{' '}
                <strong style={{ color: 'var(--accent-teal)' }}>
                  {m.targetSubtopic}
                </strong>{' '}
                ({m.count})
              </div>
            ))}
          </div>
        )}
        {run.preview.map((q) => (
          <div
            key={q.id}
            style={{
              fontSize: 12,
              color: 'var(--text-secondary)',
              borderTop: '1px solid var(--border-hairline)',
              paddingTop: 6,
            }}
          >
            <strong style={{ color: 'var(--accent-teal)' }}>
              {CHAPTER_BY_ID[q.chapterId]?.shortTitle ?? q.chapterId}
            </strong>
            {q.subtopic ? ` · ${q.subtopic}` : ''} ·{' '}
            {q.stemMarkdown.replace(/\$/g, '').slice(0, 80)}…
          </div>
        ))}
        {run.errors.slice(0, 3).map((e) => (
          <div key={e} className="status-banner error">
            {e}
          </div>
        ))}
        {run.finished && !run.active && st && st.imported > 0 && (
          <div className="field-help" style={{ margin: 0 }}>
            Added to your bank — open Solve to start practising.
          </div>
        )}
      </div>
    );
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      title="Import Center"
      subtitle="Import PYQ PDFs, photos, JSON/CSV banks, or compose manually"
      onClose={onClose}
    >
      <div className="segmented-control segmented-control-compact" role="tablist" aria-label="Import modes">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'pdf'}
          className={`segmented-btn ${activeTab === 'pdf' ? 'active' : ''}`}
          onClick={() => setActiveTab('pdf')}
        >
          <FileText size={14} />
          PDF
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'ocr'}
          className={`segmented-btn ${activeTab === 'ocr' ? 'active' : ''}`}
          onClick={() => setActiveTab('ocr')}
        >
          <Camera size={14} />
          Photo
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'file'}
          className={`segmented-btn ${activeTab === 'file' ? 'active' : ''}`}
          onClick={() => setActiveTab('file')}
        >
          <FileUp size={14} />
          JSON
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'manual'}
          className={`segmented-btn ${activeTab === 'manual' ? 'active' : ''}`}
          onClick={() => setActiveTab('manual')}
        >
          <PenLine size={14} />
          Manual
        </button>
      </div>

      {/* TAB: PDF DIRECT IMPORT */}
      {activeTab === 'pdf' && (
        <div className="stack-sm">
          <p className="field-help" style={{ margin: 0 }}>
            Pick scanned PYQ PDFs with several questions per page. Phyzix renders each page
            on-device, reads every question with Gemini Vision, crops the figures, matches any
            answer key, and saves straight to your local bank.
          </p>

          <div className="row-gap">
            <div className="field-group" style={{ flex: 1 }}>
              <label className="field-label" htmlFor="pdf-default-exam">
                Default Exam
              </label>
              <select
                id="pdf-default-exam"
                className="ios-select"
                value={defaultExam}
                disabled={run.active}
                onChange={(e) => setDefaultExam(e.target.value as ExamSource)}
              >
                <option value="JEE_MAIN">JEE Main</option>
                <option value="JEE_ADV">JEE Advanced</option>
                <option value="NEET">NEET</option>
                <option value="CUSTOM">Custom</option>
              </select>
            </div>
            <div className="field-group" style={{ flex: 1 }}>
              <label className="field-label" htmlFor="pdf-chapter-override">
                Chapter
              </label>
              <select
                id="pdf-chapter-override"
                className="ios-select"
                value={overrideChapterId}
                disabled={run.active}
                onChange={(e) => setOverrideChapterId(e.target.value)}
              >
                <option value="">Auto-Map Chapters</option>
                {PHYSICS_CHAPTERS.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.classLevel} · {ch.shortTitle}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="pdf-page-range">
              Pages (optional)
            </label>
            <input
              id="pdf-page-range"
              className="ios-input"
              type="text"
              inputMode="numeric"
              placeholder="All pages · or e.g. 1-5, 8"
              value={pageRange}
              disabled={run.active}
              onChange={(e) => setPageRange(e.target.value)}
            />
          </div>

          <label
            className="btn btn-primary btn-full"
            htmlFor="pdf-file-input"
            aria-disabled={run.active}
          >
            {run.active ? <Loader2 size={16} className="spin" /> : <FileText size={16} />}
            {run.active ? 'Importing PDF…' : 'Choose PYQ PDF(s)'}
            <input
              id="pdf-file-input"
              type="file"
              accept=".pdf,application/pdf"
              multiple
              className="sr-only"
              disabled={run.active}
              onChange={handlePdfFileSelect}
            />
          </label>

          {renderRunCard()}
        </div>
      )}

      {/* TAB 1: JSON / CSV BULK UPLOAD */}
      {activeTab === 'file' && (
        <div className="stack-sm">
          <div className="row-between">
            <span className="field-label">Upload JEE / NEET JSON or CSV</span>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={handleDownloadSample}
            >
              <Download size={13} />
              Sample JEE JSON
            </button>
          </div>

          <div className="row-gap">
            <div className="field-group" style={{ flex: 1 }}>
              <label className="field-label" htmlFor="import-default-exam">
                Default Exam
              </label>
              <select
                id="import-default-exam"
                className="ios-select"
                value={defaultExam}
                onChange={(e) => setDefaultExam(e.target.value as ExamSource)}
              >
                <option value="JEE_MAIN">JEE Main</option>
                <option value="JEE_ADV">JEE Advanced</option>
                <option value="NEET">NEET</option>
                <option value="CUSTOM">Custom</option>
              </select>
            </div>

            <div className="field-group" style={{ flex: 1 }}>
              <label className="field-label" htmlFor="import-chapter-override">
                Chapter Override
              </label>
              <select
                id="import-chapter-override"
                className="ios-select"
                value={overrideChapterId}
                onChange={(e) => setOverrideChapterId(e.target.value)}
              >
                <option value="">Auto-Map Chapters</option>
                {PHYSICS_CHAPTERS.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.classLevel} · {ch.shortTitle}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="btn btn-secondary btn-full" htmlFor="import-file-input">
            <Upload size={16} />
            Choose .json or .csv File
            <input
              id="import-file-input"
              type="file"
              accept=".json,.csv,application/json,text/csv"
              className="sr-only"
              onChange={(e) => void handleFileChange(e)}
            />
          </label>

          {fileError && <div className="status-banner error">{fileError}</div>}
          {fileSuccess && (
            <div className="status-banner success">
              <CheckCircle2 size={16} />
              <span>{fileSuccess}</span>
            </div>
          )}

          {filePreview && (
            <div className="ios-card-elevated stack-sm">
              <div className="row-between">
                <strong>Import Preview</strong>
                <span className="badge badge-green">
                  {filePreview.questions.length} Ready
                </span>
              </div>
              <div className="meta-row">
                <span className="badge badge-amber">
                  {filePreview.skippedDuplicates} Duplicates Skipped
                </span>
                {filePreview.subtopicMappings.length > 0 && (
                  <span className="badge badge-teal">
                    {filePreview.subtopicMappings.reduce((sum, m) => sum + m.count, 0)} Subtopics Auto-Mapped
                  </span>
                )}
                {filePreview.skippedInvalid > 0 && (
                  <span className="badge badge-coral">
                    {filePreview.skippedInvalid} Invalid
                  </span>
                )}
              </div>
              {filePreview.subtopicMappings.length > 0 && (
                <div
                  className="stack-xs"
                  style={{
                    borderTop: '1px solid var(--border-hairline)',
                    paddingTop: 6,
                  }}
                >
                  <span className="field-label" style={{ fontSize: 11 }}>
                    Auto-Categorized Subtopics
                  </span>
                  {filePreview.subtopicMappings.slice(0, 5).map((m) => (
                    <div
                      key={`${m.chapterId}-${m.targetSubtopic}`}
                      style={{ fontSize: 11, color: 'var(--text-secondary)' }}
                    >
                      {m.rawSubtopics.slice(0, 2).join(', ')} →{' '}
                      <strong style={{ color: 'var(--accent-teal)' }}>
                        {m.targetSubtopic}
                      </strong>{' '}
                      ({m.count})
                    </div>
                  ))}
                </div>
              )}
              {filePreview.questions.slice(0, 3).map((q) => (
                <div
                  key={q.id}
                  style={{
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                    borderTop: '1px solid var(--border-hairline)',
                    paddingTop: 6,
                  }}
                >
                  <strong style={{ color: 'var(--accent-teal)' }}>
                    {CHAPTER_BY_ID[q.chapterId]?.shortTitle ?? q.chapterId}
                  </strong>
                  {q.subtopic ? ` · ${q.subtopic}` : ''} · {q.stemMarkdown.slice(0, 90)}...
                </div>
              ))}
              <button
                type="button"
                className="btn btn-primary btn-full"
                disabled={filePreview.questions.length === 0}
                onClick={() => void handleConfirmFileImport()}
              >
                Import {filePreview.questions.length} Question
                {filePreview.questions.length === 1 ? '' : 's'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: GEMINI VISION OCR */}
      {activeTab === 'ocr' && (
        <div className="stack-sm">
          <p className="field-help" style={{ margin: 0 }}>
            Select one or more phone screenshots or textbook photos. Phyzix
            compresses each image on-device (&le;1600px, &le;450 KB) and extracts
            LaTeX math, options, chapter, and figures via Gemini Vision.
          </p>

          <label className="row-between" htmlFor="direct-photo-toggle" style={{ gap: 12 }}>
            <span style={{ fontSize: 13 }}>
              <strong>Direct Import</strong> (multiple PYQs per photo)
              <span className="field-help" style={{ display: 'block', margin: 0 }}>
                Off = scan one question and review the draft first.
              </span>
            </span>
            <input
              id="direct-photo-toggle"
              type="checkbox"
              checked={directPhoto}
              disabled={run.active || isScanning}
              onChange={(e) => setDirectPhoto(e.target.checked)}
            />
          </label>

          <label className="btn btn-primary btn-full" htmlFor="ocr-photo-input">
            {isScanning ? (
              <Loader2 size={16} className="spin" />
            ) : (
              <Camera size={16} />
            )}
            {isScanning
              ? 'Scanning PYQ with Gemini Vision...'
              : 'Pick PYQ Photo / Screenshot'}
            <input
              id="ocr-photo-input"
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              disabled={isScanning}
              onChange={handleOcrFileSelect}
            />
          </label>

          {directPhoto && renderRunCard()}

          {ocrError && <div className="status-banner error">{ocrError}</div>}
          {ocrSuccess && (
            <div className="status-banner success">
              <CheckCircle2 size={16} />
              <span>{ocrSuccess}</span>
            </div>
          )}

          {ocrDrafts.map((draft, idx) => {
            const draftChapter = CHAPTER_BY_ID[draft.data.chapterId];
            return (
              <div key={draft.id} className="ios-card-elevated stack-sm">
                <div className="row-between">
                  <strong style={{ fontSize: 13 }}>
                    Scan #{idx + 1} · {draftChapter?.shortTitle}
                  </strong>
                  <span className="badge badge-blue">{draft.data.exam}</span>
                </div>
                <img
                  src={draft.previewUrl}
                  alt={draft.fileName}
                  style={{
                    width: '100%',
                    maxHeight: 150,
                    objectFit: 'contain',
                    borderRadius: 8,
                    background: '#000',
                  }}
                />
                {draftChapter && (
                  <div className="field-group">
                    <label
                      className="field-label"
                      htmlFor={`ocr-subtopic-${draft.id}`}
                    >
                      Preset Subtopic
                    </label>
                    <select
                      id={`ocr-subtopic-${draft.id}`}
                      className="ios-select"
                      value={draft.data.subtopic ?? ''}
                      onChange={(e) => {
                        const value = e.target.value;
                        setOcrDrafts((prev) =>
                          prev.map((d) =>
                            d.id === draft.id
                              ? { ...d, data: { ...d.data, subtopic: value } }
                              : d,
                          ),
                        );
                      }}
                    >
                      {draftChapter.subtopics.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    {draft.data.originalSubtopic && (
                      <span className="field-help" style={{ margin: 0 }}>
                        Auto-mapped from: {draft.data.originalSubtopic}
                      </span>
                    )}
                  </div>
                )}
                <textarea
                  className="ios-textarea"
                  value={draft.data.stemMarkdown}
                  onChange={(e) => {
                    const value = e.target.value;
                    setOcrDrafts((prev) =>
                      prev.map((d) =>
                        d.id === draft.id
                          ? { ...d, data: { ...d.data, stemMarkdown: value } }
                          : d,
                      ),
                    );
                  }}
                />
                <div className="row-between">
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Keep photo attached as Question Diagram
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draft.keepDiagram}
                    className={`ios-switch ${draft.keepDiagram ? 'on' : ''}`}
                    onClick={() =>
                      setOcrDrafts((prev) =>
                        prev.map((d) =>
                          d.id === draft.id
                            ? { ...d, keepDiagram: !d.keepDiagram }
                            : d,
                        ),
                      )
                    }
                  />
                </div>
              </div>
            );
          })}

          {ocrDrafts.length > 0 && (
            <button
              type="button"
              className="btn btn-green btn-full"
              onClick={() => void handleSaveOcrDrafts()}
            >
              Save {ocrDrafts.length} Scanned Question
              {ocrDrafts.length === 1 ? '' : 's'}
            </button>
          )}
        </div>
      )}

      {/* TAB 3: MANUAL COMPOSER */}
      {activeTab === 'manual' && (
        <div className="stack-sm">
          <div className="row-gap">
            <div className="field-group" style={{ flex: 1 }}>
              <label className="field-label" htmlFor="manual-exam">
                Exam
              </label>
              <select
                id="manual-exam"
                className="ios-select"
                value={manualExam}
                onChange={(e) => setManualExam(e.target.value as ExamSource)}
              >
                <option value="JEE_MAIN">JEE Main</option>
                <option value="JEE_ADV">JEE Adv</option>
                <option value="NEET">NEET</option>
                <option value="CUSTOM">Custom</option>
              </select>
            </div>
            <div className="field-group" style={{ width: 92 }}>
              <label className="field-label" htmlFor="manual-year">
                Year
              </label>
              <input
                id="manual-year"
                className="ios-input"
                type="number"
                value={manualYear}
                onChange={(e) => setManualYear(e.target.value)}
              />
            </div>
            <div className="field-group" style={{ width: 108 }}>
              <label className="field-label" htmlFor="manual-diff">
                Difficulty
              </label>
              <select
                id="manual-diff"
                className="ios-select"
                value={manualDifficulty}
                onChange={(e) =>
                  setManualDifficulty(e.target.value as DifficultyLevel)
                }
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="manual-chapter">
              Chapter
            </label>
            <select
              id="manual-chapter"
              className="ios-select"
              value={manualChapterId}
              onChange={(e) => {
                setManualChapterId(e.target.value);
                setManualSubtopic('');
              }}
            >
              {PHYSICS_CHAPTERS.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  Class {ch.classLevel} · {ch.title}
                </option>
              ))}
            </select>
          </div>

          {selectedChapter && (
            <div className="field-group">
              <label className="field-label" htmlFor="manual-subtopic">
                Subtopic (Optional)
              </label>
              <select
                id="manual-subtopic"
                className="ios-select"
                value={manualSubtopic}
                onChange={(e) => setManualSubtopic(e.target.value)}
              >
                <option value="">Auto-Categorize from Stem</option>
                {selectedChapter.subtopics.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="segmented-control">
            <button
              type="button"
              className={`segmented-btn ${manualFormat === 'mcq' ? 'active' : ''}`}
              onClick={() => setManualFormat('mcq')}
            >
              MCQ (A–D)
            </button>
            <button
              type="button"
              className={`segmented-btn ${manualFormat === 'numerical' ? 'active' : ''}`}
              onClick={() => setManualFormat('numerical')}
            >
              Numerical
            </button>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="manual-stem">
              Question Stem (Markdown + LaTeX)
            </label>
            <textarea
              id="manual-stem"
              className="ios-textarea"
              placeholder="A block of mass $m = 2\text{ kg}$..."
              value={manualStem}
              onChange={(e) => setManualStem(e.target.value)}
            />
          </div>

          {manualStem.trim() && (
            <div className="ios-card-elevated stack-xs">
              <span className="field-label">Live Preview</span>
              <RichMathMarkdown content={manualStem} />
            </div>
          )}

          {manualFormat === 'mcq' ? (
            <div className="stack-xs">
              {(['A', 'B', 'C', 'D'] as OptionKey[]).map((key) => (
                <div key={key} className="row-gap">
                  <button
                    type="button"
                    className={`option-key ${manualCorrectOpt === key ? 'badge-green' : ''}`}
                    style={
                      manualCorrectOpt === key
                        ? {
                            background: 'var(--accent-green)',
                            color: '#000',
                            borderColor: 'var(--accent-green)',
                          }
                        : undefined
                    }
                    title={`Mark ${key} as correct`}
                    onClick={() => setManualCorrectOpt(key)}
                  >
                    {key}
                  </button>
                  <input
                    className="ios-input"
                    placeholder={`Option ${key} (supports $LaTeX$)`}
                    value={manualOpts[key]}
                    onChange={(e) =>
                      setManualOpts((prev) => ({
                        ...prev,
                        [key]: e.target.value,
                      }))
                    }
                  />
                </div>
              ))}
              <span className="field-help">
                Tap letter A–D on the left to set the correct option (currently{' '}
                <strong>{manualCorrectOpt}</strong>).
              </span>
            </div>
          ) : (
            <div className="row-gap">
              <div className="field-group" style={{ flex: 1 }}>
                <label className="field-label" htmlFor="manual-num-val">
                  Numerical Answer
                </label>
                <input
                  id="manual-num-val"
                  className="ios-input"
                  type="number"
                  step="any"
                  placeholder="e.g. 12.5"
                  value={manualNumVal}
                  onChange={(e) => setManualNumVal(e.target.value)}
                />
              </div>
              <div className="field-group" style={{ width: 110 }}>
                <label className="field-label" htmlFor="manual-num-unit">
                  Unit
                </label>
                <input
                  id="manual-num-unit"
                  className="ios-input"
                  placeholder="m/s²"
                  value={manualNumUnit}
                  onChange={(e) => setManualNumUnit(e.target.value)}
                />
              </div>
            </div>
          )}

          <label className="btn btn-ghost btn-full" htmlFor="manual-diag-upload">
            <Upload size={15} />
            {manualDiagramBlob
              ? `Attached: ${manualDiagramBlob.name}`
              : 'Attach Question Diagram Image (Optional)'}
            <input
              id="manual-diag-upload"
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => void handleManualDiagramSelect(e)}
            />
          </label>

          {manualStatus && (
            <div className="status-banner info">{manualStatus}</div>
          )}

          <button
            type="button"
            className="btn btn-primary btn-full"
            onClick={() => void handleSaveManualQuestion()}
          >
            Save Question to Bank
          </button>
        </div>
      )}
    </BottomSheet>
  );
}
