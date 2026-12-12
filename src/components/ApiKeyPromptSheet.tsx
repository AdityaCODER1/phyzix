import { useEffect, useState } from 'react';
import { ClipboardPaste, Eye, EyeOff, KeyRound } from 'lucide-react';
import { BottomSheet } from './BottomSheet';

export interface ApiKeyPromptSheetProps {
  isOpen: boolean;
  initialKey?: string;
  onClose: () => void;
  onSaveKey: (apiKey: string) => void;
}

export function ApiKeyPromptSheet({
  isOpen,
  initialKey = '',
  onClose,
  onSaveKey,
}: ApiKeyPromptSheetProps) {
  const [keyInput, setKeyInput] = useState(initialKey);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setKeyInput(initialKey);
      setShowKey(false);
    }
  }, [isOpen, initialKey]);

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setKeyInput(text.trim());
    } catch {
      // Clipboard API may be unavailable on insecure origins
    }
  };

  const handleSubmit = () => {
    const cleaned = keyInput.trim();
    if (!cleaned) return;
    onSaveKey(cleaned);
    onClose();
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      title="Connect Gemini API Key"
      subtitle="Stored only in localStorage on your device — never uploaded anywhere"
      onClose={onClose}
    >
      <div className="field-group">
        <label className="field-label" htmlFor="prompt-gemini-key">
          Gemini API Key (Google AI Studio)
        </label>
        <div className="row-gap">
          <input
            id="prompt-gemini-key"
            type={showKey ? 'text' : 'password'}
            className="ios-input"
            placeholder="AIza..."
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            autoComplete="off"
          />
          <button
            type="button"
            className="icon-btn"
            aria-label={showKey ? 'Hide API key' : 'Show API key'}
            onClick={() => setShowKey((prev) => !prev)}
          >
            {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Paste API key"
            onClick={() => void handlePaste()}
          >
            <ClipboardPaste size={16} />
          </button>
        </div>
        <span className="field-help">
          Used directly from your browser via the <code>x-goog-api-key</code>{' '}
          header to solve PYQs, draw FBDs, scan photos, and generate custom tests.
        </span>
      </div>

      <button
        type="button"
        className="btn btn-primary btn-full"
        disabled={!keyInput.trim()}
        onClick={handleSubmit}
      >
        <KeyRound size={16} />
        Save Key &amp; Continue
      </button>
    </BottomSheet>
  );
}
