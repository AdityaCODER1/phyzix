import { useEffect, useState } from 'react';
import { CheckCircle2, HelpCircle, Trash2 } from 'lucide-react';
import { QuestionUserState } from '../types/models';
import { BottomSheet } from './BottomSheet';

export interface DoubtNoteSheetProps {
  isOpen: boolean;
  state: QuestionUserState;
  onClose: () => void;
  onSave: (patch: Partial<QuestionUserState>) => void;
}

export function DoubtNoteSheet({
  isOpen,
  state,
  onClose,
  onSave,
}: DoubtNoteSheetProps) {
  const [note, setNote] = useState(state.doubtNote ?? '');

  useEffect(() => {
    if (isOpen) {
      setNote(state.doubtNote ?? '');
    }
  }, [isOpen, state.doubtNote]);

  const handleSaveDoubt = () => {
    onSave({
      isDoubt: true,
      doubtNote: note.trim() || undefined,
      doubtResolved: false,
    });
    onClose();
  };

  const handleMarkResolved = () => {
    onSave({
      isDoubt: true,
      doubtNote: note.trim() || state.doubtNote,
      doubtResolved: true,
    });
    onClose();
  };

  const handleRemoveDoubt = () => {
    onSave({
      isDoubt: false,
      doubtNote: undefined,
      doubtResolved: false,
    });
    onClose();
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      title="Mark as Doubt"
      subtitle="Track where you got stuck so you can drill it later"
      onClose={onClose}
    >
      <div className="field-group">
        <label className="field-label" htmlFor="doubt-note-textarea">
          Where did you get stuck? (Optional)
        </label>
        <textarea
          id="doubt-note-textarea"
          className="ios-textarea"
          placeholder="e.g. Confused sign of friction force along incline..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      <div className="stack-xs">
        <button
          type="button"
          className="btn btn-coral btn-full"
          onClick={handleSaveDoubt}
        >
          <HelpCircle size={16} />
          Save to Doubts
        </button>

        {state.isDoubt && (
          <button
            type="button"
            className="btn btn-green btn-full"
            onClick={handleMarkResolved}
          >
            <CheckCircle2 size={16} />
            Mark Resolved
          </button>
        )}

        {state.isDoubt && (
          <button
            type="button"
            className="btn btn-ghost btn-full"
            onClick={handleRemoveDoubt}
          >
            <Trash2 size={15} />
            Remove Doubt Tag
          </button>
        )}
      </div>
    </BottomSheet>
  );
}
