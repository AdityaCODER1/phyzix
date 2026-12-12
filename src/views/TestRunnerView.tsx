import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Eraser,
  Flag,
  Grid2x2,
  Send,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { DiagramViewer } from '../components/DiagramViewer';
import { RichMathMarkdown } from '../components/RichMathMarkdown';
import { CHAPTER_BY_ID } from '../data/physicsCatalog';
import {
  EXAM_LABELS,
  OptionKey,
  PhysicsQuestion,
  TestAttempt,
  TestQuestionResponse,
} from '../types/models';
import { formatDurationClock, isResponseAnswered } from '../utils/grading';

export interface TestRunnerViewProps {
  attempt: TestAttempt;
  questionsById: Record<string, PhysicsQuestion>;
  onUpdateAttempt: (updated: TestAttempt) => void;
  onSubmitAttempt: (finalAttempt: TestAttempt) => void;
}

export function TestRunnerView({
  attempt,
  questionsById,
  onUpdateAttempt,
  onSubmitAttempt,
}: TestRunnerViewProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSec, setRemainingSec] = useState(
    Math.max(60, attempt.config.durationMinutes * 60),
  );
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [submitSheetOpen, setSubmitSheetOpen] = useState(false);

  const currentQuestionId = attempt.questionIds[currentIndex];
  const currentQuestion = questionsById[currentQuestionId];
  const currentResp: TestQuestionResponse = attempt.responses[
    currentQuestionId
  ] ?? {
    questionId: currentQuestionId,
    markedForReview: false,
    visited: true,
    timeSpentSec: 0,
  };

  // Countdown + per-question time tracker
  useEffect(() => {
    const timer = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Auto-submit when timer hits zero
  useEffect(() => {
    if (remainingSec === 0) {
      onSubmitAttempt(attempt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remainingSec]);

  const patchResponse = (
    questionId: string,
    patch: Partial<TestQuestionResponse>,
  ) => {
    const existing = attempt.responses[questionId] ?? {
      questionId,
      markedForReview: false,
      visited: true,
      timeSpentSec: 0,
    };
    onUpdateAttempt({
      ...attempt,
      responses: {
        ...attempt.responses,
        [questionId]: {
          ...existing,
          ...patch,
          visited: true,
        },
      },
    });
  };

  const jumpToQuestion = (nextIdx: number) => {
    const clamped = Math.max(
      0,
      Math.min(attempt.questionIds.length - 1, nextIdx),
    );
    const nextQId = attempt.questionIds[clamped];
    setCurrentIndex(clamped);
    if (nextQId && !attempt.responses[nextQId]?.visited) {
      patchResponse(nextQId, { visited: true });
    }
  };

  // Summary counts for NTA Palette & Submit Sheet
  let answeredCount = 0;
  let markedCount = 0;
  for (const qId of attempt.questionIds) {
    const r = attempt.responses[qId];
    if (isResponseAnswered(r)) answeredCount += 1;
    if (r?.markedForReview) markedCount += 1;
  }
  const unansweredCount = attempt.questionIds.length - answeredCount;

  const getPaletteStatusClass = (qId: string): string => {
    const r = attempt.responses[qId];
    const answered = isResponseAnswered(r);
    if (answered && r?.markedForReview) return 'answered-marked';
    if (answered) return 'answered';
    if (r?.markedForReview) return 'marked';
    if (r?.visited) return 'not-answered';
    return '';
  };

  if (!currentQuestion) {
    return (
      <div className="empty-state">
        <strong>No questions loaded in this test.</strong>
      </div>
    );
  }

  return (
    <div className="stack-md">
      {/* Sticky CBT Header */}
      <header className="top-bar" style={{ margin: '-12px -14px 0' }}>
        <div className="top-bar-title-group">
          <h1 className="top-bar-title" style={{ fontSize: 16 }}>
            {attempt.config.title}
          </h1>
          <span className="top-bar-subtitle">
            Q {currentIndex + 1} / {attempt.questionIds.length} ·{' '}
            {attempt.config.markingScheme.label}
          </span>
        </div>

        <div className="row-gap">
          <span
            className={`timer-pill ${remainingSec < 300 ? 'low' : ''}`}
            aria-label="Time remaining"
          >
            <Clock size={13} />
            {formatDurationClock(remainingSec)}
          </span>
          <button
            type="button"
            className="icon-btn"
            aria-label="Open Question Palette"
            onClick={() => setPaletteOpen(true)}
          >
            <Grid2x2 size={17} />
          </button>
        </div>
      </header>

      {/* Question Focus Card */}
      <article className="question-card">
        <div className="row-between">
          <div className="meta-row">
            <span className="badge badge-blue">Q{currentIndex + 1}</span>
            <span className="badge">
              {EXAM_LABELS[currentQuestion.exam]}
            </span>
            <span className="badge">
              {CHAPTER_BY_ID[currentQuestion.chapterId]?.shortTitle ??
                currentQuestion.chapterId}
            </span>
          </div>
          {currentResp.markedForReview && (
            <span className="badge badge-amber">Marked</span>
          )}
        </div>

        <RichMathMarkdown content={currentQuestion.stemMarkdown} />

        {currentQuestion.questionDiagrams?.map((diag) => (
          <DiagramViewer
            key={diag.id}
            title="Question Figure"
            questionDiagram={diag}
          />
        ))}

        {currentQuestion.format === 'mcq' && currentQuestion.options ? (
          <div className="options-stack">
            {currentQuestion.options.map((opt) => {
              const selected = currentResp.selectedOption === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  className={`option-card ${selected ? 'selected' : ''}`}
                  onClick={() =>
                    patchResponse(currentQuestionId, {
                      selectedOption: opt.key as OptionKey,
                    })
                  }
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
              aria-label="Test numerical answer"
              placeholder="Enter numerical answer..."
              value={currentResp.numericalInput ?? ''}
              onChange={(e) =>
                patchResponse(currentQuestionId, {
                  numericalInput: e.target.value,
                })
              }
            />
            {currentQuestion.numericalAnswer?.unit && (
              <span className="numerical-unit">
                {currentQuestion.numericalAnswer.unit}
              </span>
            )}
          </div>
        )}
      </article>

      {/* CBT Controls */}
      <div className="row-gap">
        <button
          type="button"
          className={`btn btn-sm ${
            currentResp.markedForReview ? 'btn-amber' : 'btn-ghost'
          }`}
          style={{ flex: 1 }}
          onClick={() =>
            patchResponse(currentQuestionId, {
              markedForReview: !currentResp.markedForReview,
            })
          }
        >
          <Flag size={14} />
          {currentResp.markedForReview ? 'Unmark Review' : 'Mark for Review'}
        </button>

        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() =>
            patchResponse(currentQuestionId, {
              selectedOption: undefined,
              numericalInput: '',
            })
          }
        >
          <Eraser size={14} />
          Clear
        </button>
      </div>

      <div className="row-gap">
        <button
          type="button"
          className="btn btn-secondary"
          disabled={currentIndex === 0}
          onClick={() => jumpToQuestion(currentIndex - 1)}
        >
          <ChevronLeft size={16} />
          Prev
        </button>

        {currentIndex < attempt.questionIds.length - 1 ? (
          <button
            type="button"
            className="btn btn-primary"
            style={{ flex: 1 }}
            onClick={() => jumpToQuestion(currentIndex + 1)}
          >
            Save &amp; Next
            <ChevronRight size={16} />
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-green"
            style={{ flex: 1 }}
            onClick={() => setSubmitSheetOpen(true)}
          >
            <Send size={15} />
            Finish &amp; Submit
          </button>
        )}

        <button
          type="button"
          className="btn btn-coral"
          onClick={() => setSubmitSheetOpen(true)}
        >
          Submit
        </button>
      </div>

      {/* NTA Question Palette Sheet */}
      <BottomSheet
        isOpen={paletteOpen}
        title="Question Palette"
        subtitle={`${answeredCount} Answered · ${unansweredCount} Remaining · ${markedCount} Marked`}
        onClose={() => setPaletteOpen(false)}
      >
        <div className="meta-row">
          <span className="badge badge-green">Answered</span>
          <span className="badge badge-coral">Not Answered</span>
          <span className="badge badge-amber">Marked</span>
          <span className="badge badge-teal">Answered &amp; Marked</span>
          <span className="badge">Not Visited</span>
        </div>

        <div className="palette-grid">
          {attempt.questionIds.map((qId, idx) => (
            <button
              key={qId}
              type="button"
              className={`palette-btn ${getPaletteStatusClass(qId)} ${
                idx === currentIndex ? 'current' : ''
              }`}
              onClick={() => {
                jumpToQuestion(idx);
                setPaletteOpen(false);
              }}
            >
              {idx + 1}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="btn btn-coral btn-full"
          onClick={() => {
            setPaletteOpen(false);
            setSubmitSheetOpen(true);
          }}
        >
          Submit Test Now
        </button>
      </BottomSheet>

      {/* Submit Confirmation Sheet */}
      <BottomSheet
        isOpen={submitSheetOpen}
        title="Submit Test?"
        subtitle="You will get instant score analytics and 1-click Gemini solutions"
        onClose={() => setSubmitSheetOpen(false)}
      >
        <div className="stats-grid">
          <div className="stat-tile">
            <span className="stat-value" style={{ color: 'var(--accent-green)' }}>
              {answeredCount}
            </span>
            <span className="stat-label">Answered</span>
          </div>
          <div className="stat-tile">
            <span className="stat-value" style={{ color: 'var(--accent-coral)' }}>
              {unansweredCount}
            </span>
            <span className="stat-label">Unattempted</span>
          </div>
          <div className="stat-tile">
            <span className="stat-value" style={{ color: 'var(--accent-amber)' }}>
              {markedCount}
            </span>
            <span className="stat-label">Marked</span>
          </div>
        </div>

        <div className="row-gap">
          <button
            type="button"
            className="btn btn-secondary"
            style={{ flex: 1 }}
            onClick={() => setSubmitSheetOpen(false)}
          >
            Resume Test
          </button>
          <button
            type="button"
            className="btn btn-primary"
            style={{ flex: 1 }}
            onClick={() => {
              setSubmitSheetOpen(false);
              onSubmitAttempt(attempt);
            }}
          >
            Confirm Submit
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
