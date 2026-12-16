import { useMemo, useState } from 'react';
import { ChevronRight, Search, X } from 'lucide-react';
import {
  CHAPTER_BY_ID,
  CLASS_11_CHAPTERS,
  CLASS_12_CHAPTERS,
} from '../data/physicsCatalog';
import {
  EXAM_LABELS,
  PhysicsQuestion,
  QuestionUserState,
} from '../types/models';

export interface SolveHubViewProps {
  questions: PhysicsQuestion[];
  statesById: Record<string, QuestionUserState>;
  onOpenChapter: (chapterId: string, initialQuestionId?: string) => void;
}

export function SolveHubView({
  questions,
  statesById,
  onOpenChapter,
}: SolveHubViewProps) {
  const [classLevel, setClassLevel] = useState<11 | 12>(11);
  const [query, setQuery] = useState('');

  const chapterStats = useMemo(() => {
    const map: Record<
      string,
      { total: number; solved: number; correct: number; doubts: number }
    > = {};
    for (const q of questions) {
      const entry = map[q.chapterId] ?? {
        total: 0,
        solved: 0,
        correct: 0,
        doubts: 0,
      };
      entry.total += 1;
      const st = statesById[q.id];
      if (st) {
        if (st.status !== 'unattempted') entry.solved += 1;
        if (st.status === 'correct') entry.correct += 1;
        if (st.isDoubt && !st.doubtResolved) entry.doubts += 1;
      }
      map[q.chapterId] = entry;
    }
    return map;
  }, [questions, statesById]);

  const globalStats = useMemo(() => {
    let solved = 0;
    let correct = 0;
    let activeDoubts = 0;
    for (const q of questions) {
      const st = statesById[q.id];
      if (!st) continue;
      if (st.status !== 'unattempted') solved += 1;
      if (st.status === 'correct') correct += 1;
      if (st.isDoubt && !st.doubtResolved) activeDoubts += 1;
    }
    const accuracy = solved > 0 ? Math.round((correct / solved) * 100) : 0;
    return { solved, accuracy, activeDoubts };
  }, [questions, statesById]);

  const searchMatches = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return [];
    return questions
      .filter((q) => {
        const ch = CHAPTER_BY_ID[q.chapterId];
        return (
          q.stemMarkdown.toLowerCase().includes(trimmed) ||
          (q.subtopic && q.subtopic.toLowerCase().includes(trimmed)) ||
          (q.originalSubtopic &&
            q.originalSubtopic.toLowerCase().includes(trimmed)) ||
          (ch && ch.title.toLowerCase().includes(trimmed)) ||
          EXAM_LABELS[q.exam].toLowerCase().includes(trimmed)
        );
      })
      .slice(0, 20);
  }, [query, questions]);

  const visibleChapters =
    classLevel === 11 ? CLASS_11_CHAPTERS : CLASS_12_CHAPTERS;

  return (
    <div className="stack-md">
      {/* Compact Stats Overview */}
      <div className="stats-grid" aria-label="Practice progress summary">
        <div className="stat-tile">
          <span className="stat-value" style={{ color: 'var(--accent-blue)' }}>
            {globalStats.solved}/{questions.length}
          </span>
          <span className="stat-label">Solved PYQs</span>
        </div>
        <div className="stat-tile">
          <span className="stat-value" style={{ color: 'var(--accent-green)' }}>
            {globalStats.accuracy}%
          </span>
          <span className="stat-label">Accuracy</span>
        </div>
        <div className="stat-tile">
          <span className="stat-value" style={{ color: 'var(--accent-coral)' }}>
            {globalStats.activeDoubts}
          </span>
          <span className="stat-label">Open Doubts</span>
        </div>
      </div>

      {/* Global Search */}
      <div className="search-box">
        <Search size={16} className="search-box-icon" />
        <input
          type="search"
          className="ios-input"
          aria-label="Search Physics PYQs or chapters"
          placeholder="Search chapter, formula, or PYQ..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button
            type="button"
            className="search-box-clear"
            aria-label="Clear search"
            onClick={() => setQuery('')}
          >
            <X size={15} />
          </button>
        )}
      </div>

      {query.trim() ? (
        <div className="stack-sm">
          <span className="ios-section-label">
            Search Results ({searchMatches.length})
          </span>
          {searchMatches.length === 0 ? (
            <div className="empty-state">
              <span>No matching PYQs found for &ldquo;{query}&rdquo;.</span>
            </div>
          ) : (
            searchMatches.map((q) => {
              const ch = CHAPTER_BY_ID[q.chapterId];
              return (
                <button
                  key={q.id}
                  type="button"
                  className="chapter-card"
                  onClick={() => onOpenChapter(q.chapterId, q.id)}
                >
                  <div className="meta-row">
                    <span className="badge badge-blue">
                      {EXAM_LABELS[q.exam]}
                      {q.year ? ` ${q.year}` : ''}
                    </span>
                    <span className="badge">
                      {ch?.shortTitle ?? q.chapterId}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: 13.5,
                      color: 'var(--text-primary)',
                      lineHeight: 1.4,
                    }}
                  >
                    {q.stemMarkdown.replace(/\$\$?/g, '').slice(0, 120)}
                    {q.stemMarkdown.length > 120 ? '...' : ''}
                  </div>
                </button>
              );
            })
          )}
        </div>
      ) : (
        <>
          <div
            className="segmented-control"
            role="tablist"
            aria-label="NCERT Physics Class"
          >
            <button
              type="button"
              role="tab"
              aria-selected={classLevel === 11}
              className={`segmented-btn ${classLevel === 11 ? 'active' : ''}`}
              onClick={() => setClassLevel(11)}
            >
              Class 11
              <span className="segment-count">{CLASS_11_CHAPTERS.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={classLevel === 12}
              className={`segmented-btn ${classLevel === 12 ? 'active' : ''}`}
              onClick={() => setClassLevel(12)}
            >
              Class 12
              <span className="segment-count">{CLASS_12_CHAPTERS.length}</span>
            </button>
          </div>

          <div className="stack-sm">
            {visibleChapters.map((chapter) => {
              const stats = chapterStats[chapter.id] ?? {
                total: 0,
                solved: 0,
                correct: 0,
                doubts: 0,
              };
              const pct =
                stats.total > 0
                  ? Math.round((stats.solved / stats.total) * 100)
                  : 0;
              return (
                <button
                  key={chapter.id}
                  type="button"
                  className="chapter-card"
                  onClick={() => onOpenChapter(chapter.id)}
                >
                  <div className="chapter-card-top">
                    <div style={{ minWidth: 0 }}>
                      <div className="chapter-title">
                        {chapter.order}. {chapter.title}
                      </div>
                      <div className="chapter-meta">
                        {chapter.unit} · {chapter.subtopics.length} subtopics
                      </div>
                    </div>
                    <ChevronRight
                      size={18}
                      style={{ color: 'var(--text-tertiary)', flexShrink: 0 }}
                    />
                  </div>

                  <div className="row-between">
                    <div className="meta-row">
                      <span
                        className={`badge ${stats.total > 0 ? 'badge-blue' : ''}`}
                      >
                        {stats.total} PYQ{stats.total === 1 ? '' : 's'}
                      </span>
                      {stats.solved > 0 && (
                        <span className="badge badge-green">
                          {stats.correct}/{stats.solved} Correct
                        </span>
                      )}
                      {stats.doubts > 0 && (
                        <span className="badge badge-coral">
                          {stats.doubts} Doubt{stats.doubts === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>
                    <span
                      style={{
                        fontSize: 11,
                        color: 'var(--text-tertiary)',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {pct}%
                    </span>
                  </div>

                  <div className="progress-track">
                    <div
                      className={`progress-fill ${pct === 100 ? 'green' : ''}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
