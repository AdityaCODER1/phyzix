import { useState } from 'react';
import { Bookmark, HelpCircle, Lightbulb } from 'lucide-react';
import {
  AppSettings,
  CachedGeminiSolution,
  PhysicsQuestion,
  QuestionUserState,
} from '../types/models';
import { ConceptNoteSheet } from './ConceptNoteSheet';
import { DoubtNoteSheet } from './DoubtNoteSheet';

export interface QuestionSaveBarProps {
  question: PhysicsQuestion;
  state: QuestionUserState;
  solution?: CachedGeminiSolution;
  settings: AppSettings;
  onUpdateState: (patch: Partial<QuestionUserState>) => void;
  onRequireApiKey: (onKeySaved: (updated: AppSettings) => void) => void;
}

export function QuestionSaveBar({
  question,
  state,
  solution,
  settings,
  onUpdateState,
  onRequireApiKey,
}: QuestionSaveBarProps) {
  const [doubtSheetOpen, setDoubtSheetOpen] = useState(false);
  const [conceptSheetOpen, setConceptSheetOpen] = useState(false);

  return (
    <>
      <div className="save-bar" aria-label="Save question actions">
        <button
          type="button"
          className={`save-pill ${state.isDoubt ? 'doubt-active' : ''}`}
          aria-pressed={state.isDoubt}
          onClick={() => setDoubtSheetOpen(true)}
        >
          <HelpCircle size={14} />
          <span>
            {state.isDoubt
              ? state.doubtResolved
                ? 'Resolved'
                : 'Doubt'
              : 'Doubt'}
          </span>
        </button>

        <button
          type="button"
          className={`save-pill ${state.isForReview ? 'review-active' : ''}`}
          aria-pressed={state.isForReview}
          onClick={() =>
            onUpdateState({ isForReview: !state.isForReview })
          }
        >
          <Bookmark size={14} />
          <span>{state.isForReview ? 'In Review' : 'Review'}</span>
        </button>

        <button
          type="button"
          className={`save-pill ${state.isConceptLearned ? 'concept-active' : ''}`}
          aria-pressed={state.isConceptLearned}
          onClick={() => setConceptSheetOpen(true)}
        >
          <Lightbulb size={14} />
          <span>{state.isConceptLearned ? 'Concept' : 'New Concept'}</span>
        </button>
      </div>

      <DoubtNoteSheet
        isOpen={doubtSheetOpen}
        state={state}
        onClose={() => setDoubtSheetOpen(false)}
        onSave={onUpdateState}
      />

      <ConceptNoteSheet
        isOpen={conceptSheetOpen}
        question={question}
        solution={solution}
        state={state}
        settings={settings}
        onRequireApiKey={onRequireApiKey}
        onClose={() => setConceptSheetOpen(false)}
        onSave={onUpdateState}
      />
    </>
  );
}
