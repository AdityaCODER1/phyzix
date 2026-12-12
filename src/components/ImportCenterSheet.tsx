import { ChangeEvent, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  FileUp,
  Loader2,
  PenLine,
  Upload,
} from 'lucide-react';
import { CHAPTER_BY_ID, PHYSICS_CHAPTERS } from '../data/physicsCatalog';
import { phyzixDb } from '../services/db';
import {
  extractPyqFromImageWithGemini,
  VisionOcrExtractedQuestion,
} from '../services/gemini';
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

type ImportTab = 'file' | 'ocr' | 'manual';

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
  const [activeTab, setActiveTab] = useState<ImportTab>('file');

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

  const handleOcrFileSelect = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;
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

      savedQuestions.push({
        id: `ocr-q-${draft.id}`,
        exam: draft.data.exam,
        year: draft.data.year,
        chapterId: draft.data.chapterId,
        subtopic: draft.data.subtopic,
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
    const question: PhysicsQuestion = {
      id: qId,
      exam: manualExam,
      year:
        Number.isInteger(parsedYear) && parsedYear >= 1980
          ? parsedYear
          : undefined,
      chapterId: manualChapterId,
      subtopic: manualSubtopic.trim() || undefined,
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

  return (
    <BottomSheet
      isOpen={isOpen}
      title="Import Center"
      subtitle="Add JEE/NEET banks, scan PYQ screenshots, or compose manually"
      onClose={onClose}
    >
      <div className="segmented-control" role="tablist" aria-label="Import modes">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'file'}
          className={`segmented-btn ${activeTab === 'file' ? 'active' : ''}`}
          onClick={() => setActiveTab('file')}
        >
          <FileUp size={14} />
          JSON / CSV
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'ocr'}
          className={`segmented-btn ${activeTab === 'ocr' ? 'active' : ''}`}
          onClick={() => setActiveTab('ocr')}
        >
          <Camera size={14} />
          Scan Photo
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
                {filePreview.skippedInvalid > 0 && (
                  <span className="badge badge-coral">
                    {filePreview.skippedInvalid} Invalid
                  </span>
                )}
              </div>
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
                  </strong>{' '}
                  · {q.stemMarkdown.slice(0, 90)}...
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

          {ocrError && <div className="status-banner error">{ocrError}</div>}
          {ocrSuccess && (
            <div className="status-banner success">
              <CheckCircle2 size={16} />
              <span>{ocrSuccess}</span>
            </div>
          )}

          {ocrDrafts.map((draft, idx) => (
            <div key={draft.id} className="ios-card-elevated stack-sm">
              <div className="row-between">
                <strong style={{ fontSize: 13 }}>
                  Scan #{idx + 1} · {CHAPTER_BY_ID[draft.data.chapterId]?.shortTitle}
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
          ))}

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
                <option value="">General</option>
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
