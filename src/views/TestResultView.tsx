import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MinusCircle,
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
  PhysicsQuestion,
  QuestionUserState,
  TestAttempt,
} from '../types/models';
import {
  isQuestionAnswerCorrect,
  isResponseAnswered,
} from '../utils/grading';

export interface TestResultViewProps {
  attempt: TestAttempt;
  questionsById: Record<string, PhysicsQuestion>;
  statesById: Record<string, QuestionUserState>;
  solutionsById: Record<string, CachedGeminiSolution>;
  settings: AppSettings;
  onUpdateQuestionState: (
    questionId: string,
    patch: Partial<QuestionUserState>,
  ) => void;
  onSolutionReady: (solution: CachedGeminiSolution) => void;
  onRequireApiKey: (onKeySaved: (updated: AppSettings) => void) => void;
}

export function TestResultView({
  attempt,
  questionsById,
  statesById,
  solutionsById,
  settings,
  onUpdateQuestionState,
  onSolutionReady,
  onRequireApiKey,
}: TestResultViewProps) {
  const [expandedQuestionId, setExpandedQuestionId] = useState<string | null>(
    attempt.questionIds[0] ?? null,
  );

  return (
    <div className="stack-md">
      {/* Score Summary Card */}
      <section className="ios-card stack-sm" aria-label="Test Score Summary">
        <div className="row-between">
          <div>
            <span className="badge badge-blue">
              {attempt.config.mode === 'ai_generated'
                ? 'AI Custom Test'
                : 'Bank Custom Test'}
            </span>
            <h2 style={{ margin: '6px 0 0', fontSize: 18 }}>
              {attempt.config.title}
            </h2>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div
              className="stat-value"
              style={{ color: 'var(--accent-blue)', fontSize: 26 }}
            >
              {attempt.score ?? 0}/{attempt.maxScore}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              {attempt.config.markingScheme.label}
            </div>
          </div>
        </div>

        <div className="stats-grid">
          <div className="stat-tile">
            <span className="stat-value" style={{ color: 'var(--accent-green)' }}>
              {attempt.correctCount ?? 0}
            </span>
            <span className="stat-label">Correct</span>
          </div>
          <div className="stat-tile">
            <span className="stat-value" style={{ color: 'var(--accent-coral)' }}>
              {attempt.wrongCount ?? 0}
            </span>
            <span className="stat-label">Wrong</span>
          </div>
          <div className="stat-tile">
            <span className="stat-value" style={{ color: 'var(--accent-teal)' }}>
              {attempt.accuracyPercent ?? 0}%
            </span>
            <span className="stat-label">Accuracy</span>
          </div>
        </div>
      </section>

      {/* Chapter-wise Accuracy Breakdown */}
      {attempt.chapterBreakdown && attempt.chapterBreakdown.length > 0 && (
        <section className="ios-card stack-sm" aria-label="Chapter Breakdown">
          <strong style={{ fontSize: 15 }}>Chapter-wise Accuracy</strong>
          {attempt.chapterBreakdown.map((row) => {
            const ch = CHAPTER_BY_ID[row.chapterId];
            return (
              <div key={row.chapterId} className="stack-xs">
                <div className="row-between" style={{ fontSize: 13 }}>
                  <span>{ch?.shortTitle ?? row.chapterId}</span>
                  <span
                    style={{
                      color: 'var(--text-secondary)',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {row.correct}/{row.total} ({row.accuracyPercent}%)
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className={`progress-fill ${
                      row.accuracyPercent >= 75
                        ? 'green'
                        : row.accuracyPercent >= 40
                          ? 'amber'
                          : 'coral'
                    }`}
                    style={{ width: `${row.accuracyPercent}%` }}
                  />
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Per-Question Review with 1-Click Gemini Solution + Save Bar */}
      <section className="stack-sm" aria-label="Question-by-Question Review">
        <span className="ios-section-label">
          Question Review ({attempt.questionIds.length})
        </span>

        {attempt.questionIds.map((qId, idx) => {
          const question = questionsById[qId];
          if (!question) return null;

          const resp = attempt.responses[qId];
          const answered = isResponseAnswered(resp);
          const correct = answered
            ? isQuestionAnswerCorrect(
                question,
                resp?.selectedOption,
                resp?.numericalInput,
              )
            : null;
          const isExpanded = expandedQuestionId === qId;
          const qState = statesById[qId] ?? createDefaultQuestionState(qId);
          const solution = solutionsById[qId];

          return (
            <article key={qId} className="ios-card stack-sm">
              <button
                type="button"
                className="row-between"
                style={{ width: '100%', textAlign: 'left' }}
                onClick={() =>
                  setExpandedQuestionId(isExpanded ? null : qId)
                }
              >
                <div className="row-gap" style={{ minWidth: 0 }}>
                  {correct === true ? (
                    <CheckCircle2
                      size={18}
                      style={{ color: 'var(--accent-green)', flexShrink: 0 }}
                    />
                  ) : correct === false ? (
                    <XCircle
                      size={18}
                      style={{ color: 'var(--accent-coral)', flexShrink: 0 }}
                    />
                  ) : (
                    <MinusCircle
                      size={18}
                      style={{ color: 'var(--text-tertiary)', flexShrink: 0 }}
                    />
                  )}
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ fontSize: 14 }}>
                      Q{idx + 1} ·{' '}
                      {CHAPTER_BY_ID[question.chapterId]?.shortTitle ??
                        question.chapterId}
                    </strong>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {answered
                        ? `Your answer: ${
                            resp?.selectedOption ?? resp?.numericalInput
                          }`
                        : 'Unattempted'}{' '}
                      · Correct:{' '}
                      {question.correctOption ??
                        `${question.numericalAnswer?.value ?? ''} ${
                          question.numericalAnswer?.unit ?? ''
                        }`}
                    </div>
                  </div>
                </div>
                {isExpanded ? (
                  <ChevronUp size={18} style={{ color: 'var(--text-secondary)' }} />
                ) : (
                  <ChevronDown size={18} style={{ color: 'var(--text-secondary)' }} />
                )}
              </button>

              {isExpanded && (
                <div className="stack-sm" style={{ paddingTop: 4 }}>
                  <div className="meta-row">
                    <span className="badge badge-blue">
                      {EXAM_LABELS[question.exam]}
                    </span>
                    <span className="badge">{question.difficulty}</span>
                  </div>

                  <RichMathMarkdown content={question.stemMarkdown} />

                  {question.questionDiagrams?.map((diag) => (
                    <DiagramViewer
                      key={diag.id}
                      title="Question Figure"
                      questionDiagram={diag}
                    />
                  ))}

                  {question.options && (
                    <div className="options-stack">
                      {question.options.map((opt) => {
                        const isRight = question.correctOption === opt.key;
                        const isUserWrong =
                          resp?.selectedOption === opt.key && !isRight;
                        return (
                          <div
                            key={opt.key}
                            className={`option-card ${
                              isRight ? 'correct' : isUserWrong ? 'wrong' : ''
                            }`}
                          >
                            <span className="option-key">{opt.key}</span>
                            <div className="option-body">
                              <RichMathMarkdown content={opt.markdown} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <QuestionSaveBar
                    question={question}
                    state={qState}
                    solution={solution}
                    settings={settings}
                    onUpdateState={(patch) =>
                      onUpdateQuestionState(question.id, patch)
                    }
                    onRequireApiKey={onRequireApiKey}
                  />

                  <SolutionPanel
                    question={question}
                    solution={solution}
                    settings={settings}
                    userSelectedOption={resp?.selectedOption}
                    userNumericalInput={resp?.numericalInput}
                    onSolutionReady={onSolutionReady}
                    onRequireApiKey={onRequireApiKey}
                  />
                </div>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
