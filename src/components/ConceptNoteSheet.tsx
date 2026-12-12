import { useEffect, useState } from 'react';
import { Lightbulb, Loader2, Sparkles, Trash2 } from 'lucide-react';
import {
  AppSettings,
  CachedGeminiSolution,
  PhysicsQuestion,
  QuestionUserState,
} from '../types/models';
import { extractConceptNoteWithGemini } from '../services/gemini';
import { BottomSheet } from './BottomSheet';
import { RichMathMarkdown } from './RichMathMarkdown';

export interface ConceptNoteSheetProps {
  isOpen: boolean;
  question: PhysicsQuestion;
  solution?: CachedGeminiSolution;
  state: QuestionUserState;
  settings: AppSettings;
  onRequireApiKey: (onKeySaved: (updated: AppSettings) => void) => void;
  onClose: () => void;
  onSave: (patch: Partial<QuestionUserState>) => void;
}

export function ConceptNoteSheet({
  isOpen,
  question,
  solution,
  state,
  settings,
  onRequireApiKey,
  onClose,
  onSave,
}: ConceptNoteSheetProps) {
  const [title, setTitle] = useState(state.conceptTitle ?? '');
  const [markdown, setMarkdown] = useState(state.conceptNoteMarkdown ?? '');
  const [isExtracting, setIsExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTitle(state.conceptTitle ?? '');
      setMarkdown(state.conceptNoteMarkdown ?? '');
      setError(null);
    }
  }, [isOpen, state.conceptTitle, state.conceptNoteMarkdown]);

  const runAutoExtract = async (overrideSettings?: AppSettings) => {
    const activeSettings = overrideSettings ?? settings;
    if (!activeSettings.geminiApiKey.trim()) {
      onRequireApiKey((updated) => {
        void runAutoExtract(updated);
      });
      return;
    }

    setIsExtracting(true);
    setError(null);
    try {
      const result = await extractConceptNoteWithGemini({
        question,
        solution,
        settings: activeSettings,
      });
      setTitle(result.conceptTitle);
      setMarkdown(result.conceptNoteMarkdown);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Concept extraction failed.',
      );
    } finally {
      setIsExtracting(false);
    }
  };

  const handleSave = () => {
    onSave({
      isConceptLearned: true,
      conceptTitle: title.trim() || 'Key Physics Takeaway',
      conceptNoteMarkdown: markdown.trim() || undefined,
    });
    onClose();
  };

  const handleRemove = () => {
    onSave({
      isConceptLearned: false,
      conceptTitle: undefined,
      conceptNoteMarkdown: undefined,
    });
    onClose();
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      title="New Concept Learned"
      subtitle="Save a crisp LaTeX formula or shortcut to your Concepts notebook"
      onClose={onClose}
    >
      <button
        type="button"
        className="btn btn-teal btn-full"
        disabled={isExtracting}
        onClick={() => void runAutoExtract()}
      >
        {isExtracting ? (
          <Loader2 size={16} className="spin" />
        ) : (
          <Sparkles size={16} />
        )}
        {isExtracting
          ? 'Extracting Concept with Gemini...'
          : 'Auto-Extract Concept with Gemini'}
      </button>

      {error && <div className="status-banner error">{error}</div>}

      <div className="field-group">
        <label className="field-label" htmlFor="concept-title-input">
          Concept Title
        </label>
        <input
          id="concept-title-input"
          className="ios-input"
          placeholder="e.g. Pure Rolling Acceleration on Incline"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="concept-note-textarea">
          Takeaway Note (Markdown + LaTeX)
        </label>
        <textarea
          id="concept-note-textarea"
          className="ios-textarea"
          rows={4}
          placeholder="Use $...$ for inline formulas, e.g. $a = \frac{g\sin\theta}{1 + k^2/R^2}$"
          value={markdown}
          onChange={(e) => setMarkdown(e.target.value)}
        />
      </div>

      {markdown.trim() && (
        <div className="ios-card-elevated stack-xs">
          <span className="field-label">Live LaTeX Preview</span>
          <RichMathMarkdown content={markdown} />
        </div>
      )}

      <div className="stack-xs">
        <button
          type="button"
          className="btn btn-green btn-full"
          onClick={handleSave}
        >
          <Lightbulb size={16} />
          Save Concept Note
        </button>
        {state.isConceptLearned && (
          <button
            type="button"
            className="btn btn-ghost btn-full"
            onClick={handleRemove}
          >
            <Trash2 size={15} />
            Remove Concept Tag
          </button>
        )}
      </div>
    </BottomSheet>
  );
}
