import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Lightbulb,
  XCircle,
} from 'lucide-react';
import { DiagramViewer } from '../components/DiagramViewer';
import { QuestionSaveBar } from '../components/QuestionSaveBar';
import { RichMathMarkdown } from '../components/RichMathMarkdown';
import { SolutionPanel } from '../components/SolutionPanel';
import { CHAPTER_BY_ID } from '../data/physicsCatalog';
import {
  AppSettings,
  CachedGeminiSolution,
  createDefaultQuestionState,
  EXAM_LABELS,
  ExamSource,
  OptionKey,
  PhysicsQuestion,
  QuestionUserState,
} from '../types/models';
import { isQuestionAnswerCorrect } from '../utils/grading';

type StatusFilter = 'all' | 'unsolved' | 'wrong' | 'doubts';

export interface ChapterSolverViewProps {
  chapterId: string;
  initialQuestionId?: string;
  questions: PhysicsQuestion[];
  statesById: Record<string, QuestionUserState>;
  solutionsById: Record<string, CachedGeminiSolution>;
  settings: AppSettings;
  onUpdateQuestionState: (
    questionId: string,
    patch: Partial<QuestionUserState>,
  ) => void;
  onSolutionReady: (solution: CachedGeminiSolution) => void;
  onRequireApiKey: (onKeySaved: (updated: AppSettings) => void) => void;
  onOpenImport: () => void;
}

export function ChapterSolverView({
  chapterId,
  initialQuestionId,
  questions,
  statesById,
  solutionsById,
  settings,
  onUpdateQuestionState,
  onSolutionReady,
  onRequireApiKey,
  onOpenImport,
}: ChapterSolverViewProps) {
  const chapter = CHAPTER_BY_ID[chapterId];
  const [subtopicFilter, setSubtopicFilter] = useState<string>('all');
  const [examFilter, setExamFilter] = useState<ExamSource | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [currentIndex, setCurrentIndex] = useState(0);

  // Per-question draft inputs
  const [selectedOption, setSelectedOption] = useState<OptionKey | undefined>(
    undefined,
  );
  const [numericalDraft, setNumericalDraft] = useState('');
  const [checkedOutcome, setCheckedOutcome] = useState<boolean | null>(null);
  const [showHint, setShowHint] = useState(false);

  const chapterQuestions = useMemo(
    () => questions.filter((q) => q.chapterId === chapterId),
    [questions, chapterId],
  );

  const subtopicCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const q of chapterQuestions) {
      if (q.subtopic) {
        counts[q.subtopic] = (counts[q.subtopic] ?? 0) + 1;
      }
    }
    return counts;
  }, [chapterQuestions]);

  const filteredQuestions = useMemo(() => {
    return chapterQuestions.filter((q) => {
      if (subtopicFilter !== 'all' && q.subtopic !== subtopicFilter) {
        return false;
      }
      if (examFilter !== 'ALL' && q.exam !== examFilter) {
        return false;
      }
      const st = statesById[q.id];
      if (statusFilter === 'unsolved' && st && st.status !== 'unattempted') {
        return false;
      }
      if (statusFilter === 'wrong' && st?.status !== 'wrong') {
        return false;
      }
      if (statusFilter === 'doubts' && !st?.isDoubt) {
        return false;
      }
      return true;
    });
  }, [chapterQuestions, subtopicFilter, examFilter, statusFilter, statesById]);

  // Jump to initialQuestionId when arriving from Search or Saved tab
  useEffect(() => {
    if (!initialQuestionId) return;
    const idx = filteredQuestions.findIndex((q) => q.id === initialQuestionId);
    if (idx >= 0) {
      setCurrentIndex(idx);
    }
  }, [initialQuestionId, filteredQuestions]);

  // Keep index in bounds when filters narrow list
  useEffect(() => {
    if (currentIndex >= filteredQuestions.length) {
      setCurrentIndex(0);
    }
  }, [filteredQuestions.length, currentIndex]);

  const activeQuestion = filteredQuestions[currentIndex];
  const activeState = activeQuestion
    ? statesById[activeQuestion.id] ??
      createDefaultQuestionState(activeQuestion.id)
    : undefined;
  const activeSolution = activeQuestion
    ? solutionsById[activeQuestion.id]
    : undefined;

  // Reset local interactive draft when switching questions
  useEffect(() => {
    if (!activeQuestion) return;
    const st = statesById[activeQuestion.id];
    setSelectedOption(st?.lastSelectedOption);
    setNumericalDraft(st?.lastNumericalInput ?? '');
    setCheckedOutcome(
      st?.status === 'correct'
        ? true
        : st?.status === 'wrong'
          ? false
          : null,
    );
    setShowHint(false);
    // Intentionally reset on question switch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeQuestion?.id]);

  const handleCheckAnswer = () => {
    if (!activeQuestion || !activeState) return;
    const outcome = isQuestionAnswerCorrect(
      activeQuestion,
      selectedOption,
      numericalDraft,
    );
    if (outcome === null) return;
    setCheckedOutcome(outcome);
    onUpdateQuestionState(activeQuestion.id, {
      status: outcome ? 'correct' : 'wrong',
      attemptsCount: activeState.attemptsCount + 1,
      lastAttemptedAt: new Date().toISOString(),
      lastSelectedOption: selectedOption,
      lastNumericalInput: numericalDraft || undefined,
    });
  };

  return (
    <div className="stack-sm">
      {/* Exam Filter Pills */}
      <div className="chip-row" role="group" aria-label="Filter by exam">
        {(
          [
            ['ALL', 'All Exams'],
            ['NEET', 'NEET'],
            ['JEE_MAIN', 'JEE Main'],
            ['JEE_ADV', 'JEE Adv'],
            ['AI_GENERATED', 'AI Custom'],
          ] as const
        ).map(([val, label]) => (
          <button
            key={val}
            type="button"
            className={`chip ${examFilter === val ? 'active' : ''}`}
            onClick={() => setExamFilter(val)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Status Filter Pills */}
      <div className="chip-row" role="group" aria-label="Filter by status">
        {(
          [
            ['all', 'All'],
            ['unsolved', 'Unsolved'],
            ['wrong', 'Wrong'],
            ['doubts', 'Doubts'],
          ] as const
        ).map(([val, label]) => (
          <button
            key={val}
            type="button"
            className={`chip ${
              val === 'doubts' ? 'coral' : val === 'wrong' ? 'amber' : ''
            } ${statusFilter === val ? 'active' : ''}`}
            onClick={() => setStatusFilter(val)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Subtopic Filter Pills */}
      {chapter && chapter.subtopics.length > 0 && (
        <div className="chip-row" role="group" aria-label="Filter by subtopic">
          <button
            type="button"
            className={`chip ${subtopicFilter === 'all' ? 'active' : ''}`}
            onClick={() => setSubtopicFilter('all')}
          >
            All Subtopics
          </button>
          {chapter.subtopics.map((st) => {
            const count = subtopicCounts[st] ?? 0;
            return (
              <button
                key={st}
                type="button"
                className={`chip ${subtopicFilter === st ? 'active' : ''}`}
                onClick={() => setSubtopicFilter(st)}
              >
                {st}
                {count > 0 ? ` · ${count}` : ''}
              </button>
            );
          })}
        </div>
      )}

      {!activeQuestion || !activeState ? (
        <div className="empty-state">
          <HelpCircle size={26} style={{ color: 'var(--text-tertiary)' }} />
          <strong>No PYQs match these filters yet</strong>
          <span style={{ fontSize: 13 }}>
            Clear filters, upload a JEE/NEET pack, or scan a photo into{' '}
            {chapter?.shortTitle ?? 'this chapter'}.
          </span>
          <div className="row-gap" style={{ marginTop: 6 }}>
            {(subtopicFilter !== 'all' ||
              examFilter !== 'ALL' ||
              statusFilter !== 'all') && (
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => {
                  setSubtopicFilter('all');
                  setExamFilter('ALL');
                  setStatusFilter('all');
                }}
              >
                Reset Filters
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={onOpenImport}
            >
              Import PYQs
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Question Pager Header */}
          <div className="row-between">
            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--text-secondary)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              Question {currentIndex + 1} of {filteredQuestions.length}
            </span>
            <div className="row-gap">
              <button
                type="button"
                className="icon-btn"
                aria-label="Previous question"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              >
                <ChevronLeft size={17} />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="Next question"
                disabled={currentIndex >= filteredQuestions.length - 1}
                onClick={() =>
                  setCurrentIndex((i) =>
                    Math.min(filteredQuestions.length - 1, i + 1),
                  )
                }
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>

          {/* Main Question Card */}
          <article className="question-card">
            <div className="meta-row">
              <span className="badge badge-blue">
                {EXAM_LABELS[activeQuestion.exam]}
                {activeQuestion.year ? ` ${activeQuestion.year}` : ''}
              </span>
              {activeQuestion.shiftOrPaper && (
                <span className="badge">{activeQuestion.shiftOrPaper}</span>
              )}
              <span
                className={`badge ${
                  activeQuestion.difficulty === 'hard'
                    ? 'badge-coral'
                    : activeQuestion.difficulty === 'medium'
                      ? 'badge-amber'
                      : 'badge-green'
                }`}
              >
                {activeQuestion.difficulty.toUpperCase()}
              </span>
              {activeQuestion.subtopic && (
                <span
                  className="badge"
                  title={
                    activeQuestion.originalSubtopic
                      ? `Imported section: ${activeQuestion.originalSubtopic}`
                      : undefined
                  }
                >
                  {activeQuestion.subtopic}
                </span>
              )}
            </div>

            <RichMathMarkdown content={activeQuestion.stemMarkdown} />

            {/* Embedded or Uploaded Question Diagrams */}
            {activeQuestion.questionDiagrams?.map((diag) => (
              <DiagramViewer
                key={diag.id}
                title="Question Figure"
                questionDiagram={diag}
              />
            ))}

            {/* MCQ or Numerical Answer Area */}
            {activeQuestion.format === 'mcq' && activeQuestion.options ? (
              <div className="options-stack">
                {activeQuestion.options.map((opt) => {
                  const isSelected = selectedOption === opt.key;
                  const isCorrectOpt =
                    checkedOutcome !== null &&
                    activeQuestion.correctOption === opt.key;
                  const isWrongSelected =
                    checkedOutcome === false && isSelected && !isCorrectOpt;

                  const classes = [
                    'option-card',
                    isCorrectOpt
                      ? 'correct'
                      : isWrongSelected
                        ? 'wrong'
                        : isSelected
                          ? 'selected'
                          : '',
                  ]
                    .filter(Boolean)
                    .join(' ');

                  return (
                    <button
                      key={opt.key}
                      type="button"
                      className={classes}
                      onClick={() => {
                        setSelectedOption(opt.key);
                        setCheckedOutcome(null);
                      }}
                    >
                      <span className="option-key">{opt.key}</span>
                      <div className="option-body">
                        <RichMathMarkdown content={opt.markdown} />
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="numerical-row">
                <input
                  type="number"
                  step="any"
                  className="ios-input"
                  aria-label="Numerical answer input"
                  placeholder="Enter numerical value..."
                  value={numericalDraft}
                  onChange={(e) => {
                    setNumericalDraft(e.target.value);
                    setCheckedOutcome(null);
                  }}
                />
                {activeQuestion.numericalAnswer?.unit && (
                  <span className="numerical-unit">
                    {activeQuestion.numericalAnswer.unit}
                  </span>
                )}
              </div>
            )}

            {/* Check Answer + Official Hint Row */}
            <div className="row-gap">
              <button
                type="button"
                className="btn btn-secondary"
                style={{ flex: 1 }}
                disabled={
                  activeQuestion.format === 'mcq'
                    ? !selectedOption
                    : !numericalDraft.trim()
                }
                onClick={handleCheckAnswer}
              >
                Check Answer
              </button>
              {activeQuestion.officialHint && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setShowHint((h) => !h)}
                >
                  <Lightbulb size={15} />
                  {showHint ? 'Hide Hint' : 'Hint'}
                </button>
              )}
            </div>

            {checkedOutcome === true && (
              <div className="status-banner success">
                <CheckCircle2 size={16} />
                <span>
                  Correct!{' '}
                  {activeQuestion.format === 'numerical' &&
                  activeQuestion.numericalAnswer
                    ? `Exact value: ${activeQuestion.numericalAnswer.value} ${activeQuestion.numericalAnswer.unit ?? ''}`
                    : `Option (${activeQuestion.correctOption}) is right.`}
                </span>
              </div>
            )}

            {checkedOutcome === false && (
              <div className="status-banner error">
                <XCircle size={16} />
                <span>
                  Incorrect.{' '}
                  {activeQuestion.format === 'mcq' && activeQuestion.correctOption
                    ? `Correct option is (${activeQuestion.correctOption}).`
                    : activeQuestion.numericalAnswer
                      ? `Expected ${activeQuestion.numericalAnswer.value} ${activeQuestion.numericalAnswer.unit ?? ''}.`
                      : 'Check the Gemini derivation below.'}
                </span>
              </div>
            )}

            {showHint && activeQuestion.officialHint && (
              <div className="ios-card-elevated" style={{ fontSize: 13 }}>
                <strong
                  style={{
                    color: 'var(--accent-teal)',
                    display: 'block',
                    marginBottom: 4,
                  }}
                >
                  Quick Hint
                </strong>
                <RichMathMarkdown content={activeQuestion.officialHint} />
              </div>
            )}

            {/* Doubt / Review / New Concept Bar */}
            <QuestionSaveBar
              question={activeQuestion}
              state={activeState}
              solution={activeSolution}
              settings={settings}
              onUpdateState={(patch) =>
                onUpdateQuestionState(activeQuestion.id, patch)
              }
              onRequireApiKey={onRequireApiKey}
            />
          </article>

          {/* 1-Click Gemini Solution + FBD Panel */}
          <SolutionPanel
            question={activeQuestion}
            solution={activeSolution}
            settings={settings}
            userSelectedOption={selectedOption}
            userNumericalInput={numericalDraft}
            onSolutionReady={onSolutionReady}
            onRequireApiKey={onRequireApiKey}
          />
        </>
      )}
    </div>
  );
}
