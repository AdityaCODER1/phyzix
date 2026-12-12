import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  CheckCircle2,
  HelpCircle,
  Lightbulb,
  Play,
  Search,
  X,
} from 'lucide-react';
import { RichMathMarkdown } from '../components/RichMathMarkdown';
import { CHAPTER_BY_ID, PHYSICS_CHAPTERS } from '../data/physicsCatalog';
import {
  EXAM_LABELS,
  ExamSource,
  PhysicsQuestion,
  QuestionUserState,
} from '../types/models';

type SavedSegment = 'doubts' | 'review' | 'concepts';

export interface SavedViewProps {
  questions: PhysicsQuestion[];
  statesById: Record<string, QuestionUserState>;
  onOpenQuestion: (chapterId: string, questionId: string) => void;
  onUpdateQuestionState: (
    questionId: string,
    patch: Partial<QuestionUserState>,
  ) => void;
  onLaunchSavedDrill: (title: string, questionIds: string[]) => void;
}

export function SavedView({
  questions,
  statesById,
  onOpenQuestion,
  onUpdateQuestionState,
  onLaunchSavedDrill,
}: SavedViewProps) {
  const [segment, setSegment] = useState<SavedSegment>('doubts');
  const [chapterFilter, setChapterFilter] = useState<string>('all');
  const [examFilter, setExamFilter] = useState<ExamSource | 'ALL'>('ALL');
  const [search, setSearch] = useState('');

  const buckets = useMemo(() => {
    const doubts: PhysicsQuestion[] = [];
    const review: PhysicsQuestion[] = [];
    const concepts: PhysicsQuestion[] = [];

    for (const q of questions) {
      const st = statesById[q.id];
      if (!st) continue;
      if (st.isDoubt) doubts.push(q);
      if (st.isForReview) review.push(q);
      if (st.isConceptLearned) concepts.push(q);
    }

    return { doubts, review, concepts };
  }, [questions, statesById]);

  const activeList = useMemo(() => {
    const source = buckets[segment];
    const query = search.trim().toLowerCase();
    return source.filter((q) => {
      if (chapterFilter !== 'all' && q.chapterId !== chapterFilter) return false;
      if (examFilter !== 'ALL' && q.exam !== examFilter) return false;
      if (query) {
        const st = statesById[q.id];
        const hay = [
          q.stemMarkdown,
          CHAPTER_BY_ID[q.chapterId]?.title ?? '',
          st?.doubtNote ?? '',
          st?.conceptTitle ?? '',
          st?.conceptNoteMarkdown ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [buckets, segment, chapterFilter, examFilter, search, statesById]);

  const drillTitle =
    segment === 'doubts'
      ? 'Saved Doubts Drill'
      : segment === 'review'
        ? 'Review Queue Drill'
        : 'Concepts Revision Drill';

  return (
    <div className="stack-md">
      <div
        className="segmented-control"
        role="tablist"
        aria-label="Saved categories"
      >
        <button
          type="button"
          role="tab"
          aria-selected={segment === 'doubts'}
          className={`segmented-btn ${segment === 'doubts' ? 'active' : ''}`}
          onClick={() => setSegment('doubts')}
        >
          Doubts
          <span className="segment-count">{buckets.doubts.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={segment === 'review'}
          className={`segmented-btn ${segment === 'review' ? 'active' : ''}`}
          onClick={() => setSegment('review')}
        >
          Review
          <span className="segment-count">{buckets.review.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={segment === 'concepts'}
          className={`segmented-btn ${segment === 'concepts' ? 'active' : ''}`}
          onClick={() => setSegment('concepts')}
        >
          Concepts
          <span className="segment-count">{buckets.concepts.length}</span>
        </button>
      </div>

      {/* Filters & 1-Tap Drill Launcher */}
      <div className="stack-xs">
        <div className="search-box">
          <Search size={15} className="search-box-icon" />
          <input
            type="search"
            className="ios-input"
            aria-label="Search saved items"
            placeholder="Search doubts, formulas, or concepts..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              type="button"
              className="search-box-clear"
              aria-label="Clear saved search"
              onClick={() => setSearch('')}
            >
              <X size={15} />
            </button>
          )}
        </div>

        <div className="row-gap">
          <select
            className="ios-select"
            aria-label="Filter saved by chapter"
            style={{ flex: 1 }}
            value={chapterFilter}
            onChange={(e) => setChapterFilter(e.target.value)}
          >
            <option value="all">All Chapters</option>
            {PHYSICS_CHAPTERS.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.shortTitle}
              </option>
            ))}
          </select>

          <select
            className="ios-select"
            aria-label="Filter saved by exam"
            style={{ width: 120 }}
            value={examFilter}
            onChange={(e) => setExamFilter(e.target.value as ExamSource | 'ALL')}
          >
            <option value="ALL">All Exams</option>
            <option value="NEET">NEET</option>
            <option value="JEE_MAIN">JEE Main</option>
            <option value="JEE_ADV">JEE Adv</option>
            <option value="AI_GENERATED">AI Custom</option>
          </select>
        </div>

        {activeList.length > 0 && (
          <button
            type="button"
            className="btn btn-primary btn-full"
            onClick={() =>
              onLaunchSavedDrill(
                drillTitle,
                activeList.map((q) => q.id),
              )
            }
          >
            <Play size={15} />
            Practice as Test ({activeList.length})
          </button>
        )}
      </div>

      {/* Saved List */}
      {activeList.length === 0 ? (
        <div className="empty-state">
          {segment === 'doubts' ? (
            <HelpCircle size={26} style={{ color: 'var(--accent-coral)' }} />
          ) : segment === 'review' ? (
            <Bookmark size={26} style={{ color: 'var(--accent-amber)' }} />
          ) : (
            <Lightbulb size={26} style={{ color: 'var(--accent-teal)' }} />
          )}
          <strong>
            No saved{' '}
            {segment === 'doubts'
              ? 'doubts'
              : segment === 'review'
                ? 'review questions'
                : 'concept notes'}{' '}
            yet
          </strong>
          <span style={{ fontSize: 13 }}>
            Tap Doubt, Review, or New Concept on any PYQ in Solve or Test Review
            to build your personal revision queue.
          </span>
        </div>
      ) : (
        <div className="stack-sm">
          {activeList.map((q) => {
            const st = statesById[q.id];
            const ch = CHAPTER_BY_ID[q.chapterId];

            return (
              <article key={q.id} className="ios-card stack-sm">
                <div className="row-between">
                  <div className="meta-row">
                    <span className="badge badge-blue">
                      {EXAM_LABELS[q.exam]}
                      {q.year ? ` ${q.year}` : ''}
                    </span>
                    <span className="badge">{ch?.shortTitle ?? q.chapterId}</span>
                    {segment === 'doubts' && st?.doubtResolved && (
                      <span className="badge badge-green">Resolved</span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => onOpenQuestion(q.chapterId, q.id)}
                  >
                    Open
                    <ArrowUpRight size={13} />
                  </button>
                </div>

                {segment === 'concepts' ? (
                  <div className="stack-xs">
                    <strong style={{ color: 'var(--accent-teal)', fontSize: 15 }}>
                      {st?.conceptTitle || 'Saved Physics Concept'}
                    </strong>
                    {st?.conceptNoteMarkdown ? (
                      <RichMathMarkdown content={st.conceptNoteMarkdown} />
                    ) : (
                      <RichMathMarkdown content={q.stemMarkdown} />
                    )}
                  </div>
                ) : (
                  <div className="stack-xs">
                    <RichMathMarkdown content={q.stemMarkdown} />
                    {segment === 'doubts' && st?.doubtNote && (
                      <div
                        className="ios-card-elevated"
                        style={{
                          fontSize: 13,
                          borderColor: 'var(--accent-coral-border)',
                        }}
                      >
                        <strong
                          style={{
                            color: 'var(--accent-coral)',
                            fontSize: 11,
                            textTransform: 'uppercase',
                            display: 'block',
                          }}
                        >
                          Doubt Note
                        </strong>
                        <span>{st.doubtNote}</span>
                      </div>
                    )}
                  </div>
                )}

                {segment === 'doubts' && st && (
                  <div className="row-gap">
                    <button
                      type="button"
                      className={`btn btn-sm ${st.doubtResolved ? 'btn-ghost' : 'btn-green'}`}
                      onClick={() =>
                        onUpdateQuestionState(q.id, {
                          doubtResolved: !st.doubtResolved,
                        })
                      }
                    >
                      <CheckCircle2 size={14} />
                      {st.doubtResolved ? 'Reopen Doubt' : 'Mark Resolved'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() =>
                        onUpdateQuestionState(q.id, {
                          isDoubt: false,
                          doubtResolved: false,
                        })
                      }
                    >
                      Remove
                    </button>
                  </div>
                )}

                {segment === 'review' && (
                  <div>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() =>
                        onUpdateQuestionState(q.id, { isForReview: false })
                      }
                    >
                      Remove from Review
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
