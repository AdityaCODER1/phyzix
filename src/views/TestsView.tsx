import { useMemo, useState } from 'react';
import {
  ChevronRight,
  Clock,
  History,
  Loader2,
  Play,
  Sparkles,
} from 'lucide-react';
import {
  CHAPTER_BY_ID,
  CLASS_11_CHAPTERS,
  CLASS_12_CHAPTERS,
} from '../data/physicsCatalog';
import { generateCustomTestQuestionsWithGemini } from '../services/gemini';
import {
  AppSettings,
  BankPoolFilter,
  COGNITIVE_FOCUS_LABELS,
  CognitiveFocus,
  DifficultyLevel,
  EXAM_LABELS,
  ExamSource,
  MARKING_SCHEMES,
  PhysicsQuestion,
  QuestionUserState,
  TestAttempt,
  TestConfig,
  TestMode,
  TestQuestionResponse,
} from '../types/models';
import { formatDurationClock } from '../utils/grading';

type TestsMainTab = 'create' | 'history';

const ALL_FOCUS_TAGS: CognitiveFocus[] = [
  'concept',
  'calculation',
  'application',
  'diagram_graph',
  'formula_trap',
];

export interface TestsViewProps {
  questions: PhysicsQuestion[];
  statesById: Record<string, QuestionUserState>;
  testHistory: TestAttempt[];
  settings: AppSettings;
  onStartTest: (attempt: TestAttempt) => void;
  onAddQuestions: (questions: PhysicsQuestion[]) => Promise<void>;
  onOpenResult: (attemptId: string) => void;
  onRequireApiKey: (onKeySaved: (updated: AppSettings) => void) => void;
}

export function TestsView({
  questions,
  statesById,
  testHistory,
  settings,
  onStartTest,
  onAddQuestions,
  onOpenResult,
  onRequireApiKey,
}: TestsViewProps) {
  const [mainTab, setMainTab] = useState<TestsMainTab>('create');
  const [builderMode, setBuilderMode] = useState<TestMode>('bank_custom');

  // Shared test metadata
  const [markingKey, setMarkingKey] = useState<'exam' | 'practice'>('exam');
  const [durationMinutes, setDurationMinutes] = useState<number>(20);

  // Bank Custom Builder state
  const [bankChapterIds, setBankChapterIds] = useState<string[]>([]);
  const [bankExamFilter, setBankExamFilter] = useState<ExamSource | 'ALL'>('ALL');
  const [bankPoolFilter, setBankPoolFilter] = useState<BankPoolFilter>('all');
  const [bankCount, setBankCount] = useState<number>(10);
  const [bankCustomTitle, setBankCustomTitle] = useState<string>('');

  // AI Generator state
  const [aiChapterIds, setAiChapterIds] = useState<string[]>(['laws-of-motion']);
  const [aiSubtopics, setAiSubtopics] = useState<string[]>([]);
  const [aiExamTarget, setAiExamTarget] = useState<'NEET' | 'JEE_MAIN' | 'JEE_ADV'>('JEE_MAIN');
  const [aiDifficulty, setAiDifficulty] = useState<DifficultyLevel | 'exam_mix'>('exam_mix');
  const [aiCount, setAiCount] = useState<number>(5);
  const [aiFocusTags, setAiFocusTags] = useState<CognitiveFocus[]>([
    'concept',
    'application',
    'diagram_graph',
  ]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const chapterCountMap = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const q of questions) {
      counts[q.chapterId] = (counts[q.chapterId] ?? 0) + 1;
    }
    return counts;
  }, [questions]);

  const matchingBankQuestions = useMemo(() => {
    return questions.filter((q) => {
      if (bankChapterIds.length > 0 && !bankChapterIds.includes(q.chapterId)) {
        return false;
      }
      if (bankExamFilter !== 'ALL' && q.exam !== bankExamFilter) {
        return false;
      }
      const st = statesById[q.id];
      if (bankPoolFilter === 'unsolved' && st && st.status !== 'unattempted') {
        return false;
      }
      if (
        bankPoolFilter === 'wrong_and_doubts' &&
        !(st?.status === 'wrong' || st?.isDoubt)
      ) {
        return false;
      }
      return true;
    });
  }, [questions, bankChapterIds, bankExamFilter, bankPoolFilter, statesById]);

  const toggleBankChapter = (id: string) => {
    setBankChapterIds((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id],
    );
  };

  const toggleAiChapter = (id: string) => {
    setAiChapterIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((c) => c !== id) : prev;
      }
      if (prev.length >= 5) return prev;
      return [...prev, id];
    });
  };

  const toggleFocusTag = (tag: CognitiveFocus) => {
    setAiFocusTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const availableAiSubtopics = useMemo(() => {
    const list: string[] = [];
    for (const id of aiChapterIds) {
      const ch = CHAPTER_BY_ID[id];
      if (ch) list.push(...ch.subtopics);
    }
    return list;
  }, [aiChapterIds]);

  const buildAttemptFromQuestions = (
    selectedQuestions: PhysicsQuestion[],
    config: TestConfig,
  ): TestAttempt => {
    const responses: Record<string, TestQuestionResponse> = {};
    selectedQuestions.forEach((q, idx) => {
      responses[q.id] = {
        questionId: q.id,
        markedForReview: false,
        visited: idx === 0,
        timeSpentSec: 0,
      };
    });

    return {
      id: `test-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      config,
      questionIds: selectedQuestions.map((q) => q.id),
      responses,
      startedAt: new Date().toISOString(),
      maxScore: selectedQuestions.length * config.markingScheme.correct,
    };
  };

  const handleStartBankTest = () => {
    if (matchingBankQuestions.length === 0) return;
    const count = Math.min(bankCount, matchingBankQuestions.length);
    // Deterministic slice after mild shuffle preserving order stability in small banks
    const picked = matchingBankQuestions.slice(0, count);
    const scheme = MARKING_SCHEMES[markingKey];
    const title =
      bankCustomTitle.trim() ||
      (bankChapterIds.length === 1
        ? `${CHAPTER_BY_ID[bankChapterIds[0]]?.shortTitle ?? 'Physics'} Drill`
        : `Custom Bank Test (${picked.length}Q)`);

    const config: TestConfig = {
      mode: 'bank_custom',
      title,
      chapterIds:
        bankChapterIds.length > 0
          ? bankChapterIds
          : Array.from(new Set(picked.map((q) => q.chapterId))),
      exams:
        bankExamFilter === 'ALL'
          ? ['NEET', 'JEE_MAIN', 'JEE_ADV', 'AI_GENERATED', 'CUSTOM']
          : [bankExamFilter],
      poolFilter: bankPoolFilter,
      questionCount: picked.length,
      durationMinutes: Math.max(2, durationMinutes),
      markingScheme: scheme,
      difficultyMix: 'exam_mix',
    };

    onStartTest(buildAttemptFromQuestions(picked, config));
  };

  const runAiGeneration = async (activeSettings: AppSettings) => {
    setIsGenerating(true);
    setAiError(null);
    try {
      const generated = await generateCustomTestQuestionsWithGemini(
        {
          chapterIds: aiChapterIds,
          subtopics: aiSubtopics.length > 0 ? aiSubtopics : undefined,
          examTarget: aiExamTarget,
          difficulty: aiDifficulty,
          questionCount: aiCount,
          focusDimensions: aiFocusTags,
        },
        activeSettings,
      );
      await onAddQuestions(generated);

      const scheme = MARKING_SCHEMES[markingKey];
      const primaryChapter =
        CHAPTER_BY_ID[aiChapterIds[0]]?.shortTitle ?? 'Physics';
      const title =
        aiChapterIds.length === 1
          ? `AI ${EXAM_LABELS[aiExamTarget]} · ${primaryChapter}`
          : `AI ${EXAM_LABELS[aiExamTarget]} Mix (${aiChapterIds.length} Ch)`;

      const config: TestConfig = {
        mode: 'ai_generated',
        title,
        chapterIds: aiChapterIds,
        subtopics: aiSubtopics,
        exams: [aiExamTarget],
        questionCount: generated.length,
        durationMinutes: Math.max(2, durationMinutes),
        markingScheme: scheme,
        focusDimensions: aiFocusTags,
        difficultyMix: aiDifficulty,
      };

      onStartTest(buildAttemptFromQuestions(generated, config));
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Failed to generate AI test questions.',
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleStartAiTest = () => {
    if (aiChapterIds.length === 0) return;
    if (!settings.geminiApiKey.trim()) {
      onRequireApiKey((updated) => {
        void runAiGeneration(updated);
      });
      return;
    }
    void runAiGeneration(settings);
  };

  const sortedHistory = useMemo(
    () =>
      [...testHistory].sort((a, b) =>
        (b.submittedAt || b.startedAt).localeCompare(
          a.submittedAt || a.startedAt,
        ),
      ),
    [testHistory],
  );

  return (
    <div className="stack-md">
      {/* Main Segmented Switch: Create Test | History */}
      <div
        className="segmented-control"
        role="tablist"
        aria-label="Tests section"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mainTab === 'create'}
          className={`segmented-btn ${mainTab === 'create' ? 'active' : ''}`}
          onClick={() => setMainTab('create')}
        >
          Create Test
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mainTab === 'history'}
          className={`segmented-btn ${mainTab === 'history' ? 'active' : ''}`}
          onClick={() => setMainTab('history')}
        >
          History
          <span className="segment-count">{sortedHistory.length}</span>
        </button>
      </div>

      {mainTab === 'create' ? (
        <div className="stack-md">
          {/* Builder Mode Segmented Switch */}
          <div
            className="segmented-control"
            role="tablist"
            aria-label="Test builder mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={builderMode === 'bank_custom'}
              className={`segmented-btn ${
                builderMode === 'bank_custom' ? 'active' : ''
              }`}
              onClick={() => setBuilderMode('bank_custom')}
            >
              From Bank
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={builderMode === 'ai_generated'}
              className={`segmented-btn ${
                builderMode === 'ai_generated' ? 'active' : ''
              }`}
              onClick={() => setBuilderMode('ai_generated')}
            >
              <Sparkles size={14} />
              AI Generator
            </button>
          </div>

          {builderMode === 'bank_custom' ? (
            <div className="ios-card stack-md">
              <div className="row-between">
                <strong style={{ fontSize: 15 }}>Build from PYQ Bank</strong>
                <span className="badge badge-blue">
                  {matchingBankQuestions.length} Matching
                </span>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="bank-test-title">
                  Test Title (Optional)
                </label>
                <input
                  id="bank-test-title"
                  className="ios-input"
                  placeholder="e.g. Mechanics & Circuits Timed Sprint"
                  value={bankCustomTitle}
                  onChange={(e) => setBankCustomTitle(e.target.value)}
                />
              </div>

              <div className="field-group">
                <div className="row-between">
                  <span className="field-label">
                    Chapters ({bankChapterIds.length === 0 ? 'All' : bankChapterIds.length})
                  </span>
                  {bankChapterIds.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => setBankChapterIds([])}
                    >
                      All Chapters
                    </button>
                  )}
                </div>

                <span className="ios-section-label">Class 11</span>
                <div className="chip-wrap">
                  {CLASS_11_CHAPTERS.map((ch) => {
                    const count = chapterCountMap[ch.id] ?? 0;
                    const active = bankChapterIds.includes(ch.id);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        className={`chip ${active ? 'active' : ''}`}
                        onClick={() => toggleBankChapter(ch.id)}
                      >
                        {ch.shortTitle} ({count})
                      </button>
                    );
                  })}
                </div>

                <span className="ios-section-label" style={{ marginTop: 6 }}>
                  Class 12
                </span>
                <div className="chip-wrap">
                  {CLASS_12_CHAPTERS.map((ch) => {
                    const count = chapterCountMap[ch.id] ?? 0;
                    const active = bankChapterIds.includes(ch.id);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        className={`chip ${active ? 'active' : ''}`}
                        onClick={() => toggleBankChapter(ch.id)}
                      >
                        {ch.shortTitle} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="field-group">
                <span className="field-label">Exam Filter</span>
                <div className="chip-row">
                  {(
                    [
                      ['ALL', 'All'],
                      ['NEET', 'NEET'],
                      ['JEE_MAIN', 'JEE Main'],
                      ['JEE_ADV', 'JEE Adv'],
                      ['AI_GENERATED', 'AI Custom'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      className={`chip ${bankExamFilter === val ? 'active' : ''}`}
                      onClick={() => setBankExamFilter(val)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field-group">
                <span className="field-label">Question Pool</span>
                <div className="chip-row">
                  {(
                    [
                      ['all', 'All Questions'],
                      ['unsolved', 'Unsolved Only'],
                      ['wrong_and_doubts', 'Wrong & Doubts'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      className={`chip ${bankPoolFilter === val ? 'active' : ''}`}
                      onClick={() => setBankPoolFilter(val)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field-group">
                <span className="field-label">Question Count</span>
                <div className="chip-wrap">
                  {[5, 10, 15, 20, 30, 45].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`chip ${bankCount === n ? 'active' : ''}`}
                      onClick={() => setBankCount(n)}
                    >
                      {n} Q
                    </button>
                  ))}
                </div>
              </div>

              <div className="row-gap">
                <div className="field-group" style={{ flex: 1 }}>
                  <span className="field-label">Marking Scheme</span>
                  <div className="segmented-control">
                    <button
                      type="button"
                      className={`segmented-btn ${
                        markingKey === 'exam' ? 'active' : ''
                      }`}
                      onClick={() => setMarkingKey('exam')}
                    >
                      +4 / -1
                    </button>
                    <button
                      type="button"
                      className={`segmented-btn ${
                        markingKey === 'practice' ? 'active' : ''
                      }`}
                      onClick={() => setMarkingKey('practice')}
                    >
                      +1 / 0
                    </button>
                  </div>
                </div>

                <div className="field-group" style={{ width: 105 }}>
                  <label className="field-label" htmlFor="bank-duration-min">
                    Timer (min)
                  </label>
                  <input
                    id="bank-duration-min"
                    type="number"
                    min={2}
                    max={180}
                    className="ios-input"
                    value={durationMinutes}
                    onChange={(e) =>
                      setDurationMinutes(Math.max(2, Number(e.target.value) || 15))
                    }
                  />
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary btn-full"
                disabled={matchingBankQuestions.length === 0}
                onClick={handleStartBankTest}
              >
                <Play size={16} />
                Start Bank Test (
                {Math.min(bankCount, matchingBankQuestions.length)} Q)
              </button>
            </div>
          ) : (
            <div className="ios-card stack-md">
              <div className="row-between">
                <strong style={{ fontSize: 15 }}>
                  Generate Custom Test with Gemini
                </strong>
                <span className="badge badge-teal">
                  {aiChapterIds.length}/5 Chapters
                </span>
              </div>

              <div className="field-group">
                <span className="field-label">Select 1–5 Chapters</span>
                <span className="ios-section-label">Class 11</span>
                <div className="chip-wrap">
                  {CLASS_11_CHAPTERS.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      className={`chip ${
                        aiChapterIds.includes(ch.id) ? 'active' : ''
                      }`}
                      onClick={() => toggleAiChapter(ch.id)}
                    >
                      {ch.shortTitle}
                    </button>
                  ))}
                </div>
                <span className="ios-section-label" style={{ marginTop: 6 }}>
                  Class 12
                </span>
                <div className="chip-wrap">
                  {CLASS_12_CHAPTERS.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      className={`chip ${
                        aiChapterIds.includes(ch.id) ? 'active' : ''
                      }`}
                      onClick={() => toggleAiChapter(ch.id)}
                    >
                      {ch.shortTitle}
                    </button>
                  ))}
                </div>
              </div>

              {availableAiSubtopics.length > 0 && (
                <div className="field-group">
                  <span className="field-label">
                    Optional Subtopic Focus
                  </span>
                  <div className="chip-row">
                    {availableAiSubtopics.slice(0, 10).map((st) => {
                      const active = aiSubtopics.includes(st);
                      return (
                        <button
                          key={st}
                          type="button"
                          className={`chip ${active ? 'active' : ''}`}
                          onClick={() =>
                            setAiSubtopics((prev) =>
                              prev.includes(st)
                                ? prev.filter((item) => item !== st)
                                : [...prev, st],
                            )
                          }
                        >
                          {st}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="row-gap">
                <div className="field-group" style={{ flex: 1 }}>
                  <label className="field-label" htmlFor="ai-exam-target">
                    Exam Target
                  </label>
                  <select
                    id="ai-exam-target"
                    className="ios-select"
                    value={aiExamTarget}
                    onChange={(e) =>
                      setAiExamTarget(
                        e.target.value as 'NEET' | 'JEE_MAIN' | 'JEE_ADV',
                      )
                    }
                  >
                    <option value="NEET">NEET</option>
                    <option value="JEE_MAIN">JEE Main</option>
                    <option value="JEE_ADV">JEE Advanced</option>
                  </select>
                </div>

                <div className="field-group" style={{ flex: 1 }}>
                  <label className="field-label" htmlFor="ai-difficulty-select">
                    Difficulty
                  </label>
                  <select
                    id="ai-difficulty-select"
                    className="ios-select"
                    value={aiDifficulty}
                    onChange={(e) =>
                      setAiDifficulty(
                        e.target.value as DifficultyLevel | 'exam_mix',
                      )
                    }
                  >
                    <option value="exam_mix">Exam Mix</option>
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>
              </div>

              <div className="field-group">
                <span className="field-label">Question Count</span>
                <div className="chip-row">
                  {[5, 10, 15].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`chip ${aiCount === n ? 'active' : ''}`}
                      onClick={() => setAiCount(n)}
                    >
                      {n} Questions
                    </button>
                  ))}
                </div>
              </div>

              <div className="field-group">
                <span className="field-label">Cognitive Skill Focus</span>
                <div className="chip-wrap">
                  {ALL_FOCUS_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      className={`chip ${
                        tag === 'formula_trap'
                          ? 'amber'
                          : tag === 'diagram_graph'
                            ? 'green'
                            : ''
                      } ${aiFocusTags.includes(tag) ? 'active' : ''}`}
                      onClick={() => toggleFocusTag(tag)}
                    >
                      {COGNITIVE_FOCUS_LABELS[tag]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="row-gap">
                <div className="field-group" style={{ flex: 1 }}>
                  <span className="field-label">Marking</span>
                  <div className="segmented-control">
                    <button
                      type="button"
                      className={`segmented-btn ${
                        markingKey === 'exam' ? 'active' : ''
                      }`}
                      onClick={() => setMarkingKey('exam')}
                    >
                      +4 / -1
                    </button>
                    <button
                      type="button"
                      className={`segmented-btn ${
                        markingKey === 'practice' ? 'active' : ''
                      }`}
                      onClick={() => setMarkingKey('practice')}
                    >
                      +1 / 0
                    </button>
                  </div>
                </div>
                <div className="field-group" style={{ width: 105 }}>
                  <label className="field-label" htmlFor="ai-duration-min">
                    Timer (min)
                  </label>
                  <input
                    id="ai-duration-min"
                    type="number"
                    min={2}
                    max={180}
                    className="ios-input"
                    value={durationMinutes}
                    onChange={(e) =>
                      setDurationMinutes(Math.max(2, Number(e.target.value) || 15))
                    }
                  />
                </div>
              </div>

              {aiError && (
                <div className="status-banner error" role="alert">
                  {aiError}
                </div>
              )}

              <button
                type="button"
                className="btn btn-primary btn-full"
                disabled={isGenerating || aiChapterIds.length === 0}
                onClick={handleStartAiTest}
              >
                {isGenerating ? (
                  <Loader2 size={16} className="spin" />
                ) : (
                  <Sparkles size={16} />
                )}
                {isGenerating
                  ? 'Generating Physics Questions with Gemini...'
                  : `Generate & Start AI Test (${aiCount} Q)`}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="stack-sm">
          {sortedHistory.length === 0 ? (
            <div className="empty-state">
              <History size={26} style={{ color: 'var(--text-tertiary)' }} />
              <strong>No completed tests yet</strong>
              <span style={{ fontSize: 13 }}>
                Create a Bank Custom Test or AI-Generated Test to start tracking
                your timed JEE &amp; NEET accuracy.
              </span>
            </div>
          ) : (
            sortedHistory.map((attempt) => (
              <button
                key={attempt.id}
                type="button"
                className="chapter-card"
                onClick={() => onOpenResult(attempt.id)}
              >
                <div className="chapter-card-top">
                  <div className="stack-xs" style={{ gap: 3, minWidth: 0 }}>
                    <div className="meta-row">
                      <span
                        className={`badge ${
                          attempt.config.mode === 'ai_generated'
                            ? 'badge-teal'
                            : 'badge-blue'
                        }`}
                      >
                        {attempt.config.mode === 'ai_generated'
                          ? 'AI Generated'
                          : 'Bank Custom'}
                      </span>
                      <span className="badge">
                        {attempt.questionIds.length} Q
                      </span>
                    </div>
                    <strong className="chapter-title">
                      {attempt.config.title}
                    </strong>
                  </div>
                  <ChevronRight
                    size={18}
                    style={{ color: 'var(--text-tertiary)', flexShrink: 0 }}
                  />
                </div>

                <div className="row-between">
                  <div className="meta-row">
                    <span className="badge badge-green">
                      Score: {attempt.score ?? 0}/{attempt.maxScore}
                    </span>
                    <span className="badge badge-amber">
                      {attempt.accuracyPercent ?? 0}% Acc
                    </span>
                  </div>
                  <span
                    className="row-gap"
                    style={{
                      gap: 4,
                      fontSize: 11.5,
                      color: 'var(--text-tertiary)',
                    }}
                  >
                    <Clock size={12} />
                    {formatDurationClock(attempt.totalTimeSec ?? 0)}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
