import { useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  drawQuestionDiagramWithGemini,
  solvePhysicsQuestionWithGemini,
} from '../services/gemini';
import {
  AppSettings,
  CachedGeminiSolution,
  OptionKey,
  PhysicsQuestion,
} from '../types/models';
import { DiagramViewer } from './DiagramViewer';
import { RichMathMarkdown } from './RichMathMarkdown';

export interface SolutionPanelProps {
  question: PhysicsQuestion;
  solution?: CachedGeminiSolution;
  settings: AppSettings;
  userSelectedOption?: OptionKey;
  userNumericalInput?: string;
  onSolutionReady: (solution: CachedGeminiSolution) => void;
  onRequireApiKey: (onKeySaved: (updatedSettings: AppSettings) => void) => void;
}

export function SolutionPanel({
  question,
  solution,
  settings,
  userSelectedOption,
  userNumericalInput,
  onSolutionReady,
  onRequireApiKey,
}: SolutionPanelProps) {
  const [isSolving, setIsSolving] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runSolve = async (activeSettings: AppSettings) => {
    setIsSolving(true);
    setError(null);
    try {
      const result = await solvePhysicsQuestionWithGemini(
        question,
        activeSettings,
        {
          userSelectedOption,
          userNumericalInput,
        },
      );
      onSolutionReady(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to solve with Gemini.',
      );
    } finally {
      setIsSolving(false);
    }
  };

  const runDrawDiagram = async (activeSettings: AppSettings) => {
    setIsDrawing(true);
    setError(null);
    try {
      const updated = await drawQuestionDiagramWithGemini(
        question,
        activeSettings,
        solution,
      );
      onSolutionReady(updated);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to generate diagram.',
      );
    } finally {
      setIsDrawing(false);
    }
  };

  const handleSolveClick = () => {
    if (!settings.geminiApiKey.trim()) {
      onRequireApiKey((updated) => {
        void runSolve(updated);
      });
      return;
    }
    void runSolve(settings);
  };

  const handleDrawClick = () => {
    if (!settings.geminiApiKey.trim()) {
      onRequireApiKey((updated) => {
        void runDrawDiagram(updated);
      });
      return;
    }
    void runDrawDiagram(settings);
  };

  return (
    <div className="stack-sm">
      <div className="row-gap">
        <button
          type="button"
          className="btn btn-primary"
          style={{ flex: 1 }}
          disabled={isSolving || isDrawing}
          onClick={handleSolveClick}
        >
          {isSolving ? (
            <Loader2 size={16} className="spin" />
          ) : (
            <Sparkles size={16} />
          )}
          <span>
            {isSolving
              ? 'Solving with Gemini...'
              : solution
                ? 'Re-solve with Gemini'
                : 'Solve with Gemini'}
          </span>
        </button>

        <button
          type="button"
          className="btn btn-teal"
          disabled={isSolving || isDrawing}
          onClick={handleDrawClick}
        >
          {isDrawing ? (
            <Loader2 size={15} className="spin" />
          ) : (
            <Compass size={15} />
          )}
          <span>{isDrawing ? 'Drawing...' : 'Draw FBD'}</span>
        </button>
      </div>

      {error && (
        <div className="status-banner error" role="alert">
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{error}</span>
        </div>
      )}

      {solution && (
        <div className="solution-panel" aria-label="Gemini Physics Solution">
          <div className="solution-header">
            <span className="badge badge-blue">Gemini Solution</span>
            <span className="badge">{solution.modelUsed}</span>
          </div>

          <div className="solution-answer-banner">
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: 'var(--accent-green)',
              }}
            >
              Final Answer
            </span>
            <RichMathMarkdown content={solution.finalAnswer} />
            {solution.conceptSummary && (
              <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                {solution.conceptSummary}
              </span>
            )}
          </div>

          {solution.diagrams.length > 0 && (
            <div className="stack-sm">
              {solution.diagrams.map((diag) => (
                <DiagramViewer
                  key={diag.id}
                  solutionDiagram={diag}
                  badgeText={
                    diag.renderKind === 'image_blob'
                      ? diag.modelUsed || 'AI Image'
                      : 'Vector SVG'
                  }
                  onRegenerate={handleDrawClick}
                  isRegenerating={isDrawing}
                />
              ))}
            </div>
          )}

          <RichMathMarkdown content={solution.solutionMarkdown} />

          {solution.keyFormulas.length > 0 && (
            <div className="stack-xs">
              <span className="ios-section-label">Key Formulas</span>
              <div className="formula-list">
                {solution.keyFormulas.map((formula, idx) => (
                  <div key={idx} className="formula-pill">
                    <RichMathMarkdown content={formula} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {solution.commonTrap && (
            <div className="solution-trap-banner">
              <strong style={{ color: 'var(--accent-amber)', display: 'block', marginBottom: 3 }}>
                Exam Trap to Avoid
              </strong>
              <RichMathMarkdown content={solution.commonTrap} />
            </div>
          )}

          <div className="row-between" style={{ paddingTop: 4 }}>
            <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
              Cached locally for offline review
            </span>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              disabled={isSolving || isDrawing}
              onClick={handleDrawClick}
            >
              <RefreshCw size={12} />
              Redraw Diagram
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
