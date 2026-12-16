import { ChangeEvent, useState } from 'react';
import {
  CheckCircle2,
  ClipboardPaste,
  Download,
  Eye,
  EyeOff,
  FileUp,
  KeyRound,
  Loader2,
  Smartphone,
  Sparkles,
  Tags,
  Trash2,
  Upload,
  Wifi,
} from 'lucide-react';
import type { BankNormalizationResult } from '../data/subtopicMatcher';
import { InstallPromptState } from '../pwa/useInstallPrompt';
import { exportBackupArchive, importBackupArchive } from '../services/db';
import { testGeminiConnection } from '../services/gemini';
import {
  AppSettings,
  CUSTOM_MODEL_SENTINEL,
  FAST_MODEL_PRESETS,
  getEffectiveFastModel,
  getEffectiveImageModel,
  getEffectiveSolverModel,
  IMAGE_MODEL_PRESETS,
  PhysicsQuestion,
  SOLVER_MODEL_PRESETS,
} from '../types/models';

export interface LibraryViewProps {
  questions: PhysicsQuestion[];
  settings: AppSettings;
  installState: InstallPromptState;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onOpenImportCenter: () => void;
  onBackupRestored: () => Promise<void>;
  onRecategorizeSubtopics?: () => Promise<BankNormalizationResult>;
}

export function LibraryView({
  questions,
  settings,
  installState,
  onUpdateSettings,
  onOpenImportCenter,
  onBackupRestored,
  onRecategorizeSubtopics,
}: LibraryViewProps) {
  const [showKey, setShowKey] = useState(false);
  const [testingKey, setTestingKey] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Lean backup toggle (Guard #4: default false)
  const [includeAiDiagramBlobs, setIncludeAiDiagramBlobs] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupFeedback, setBackupFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const [recatBusy, setRecatBusy] = useState(false);
  const [recatFeedback, setRecatFeedback] = useState<string | null>(null);

  const neetCount = questions.filter((q) => q.exam === 'NEET').length;
  const jeeCount = questions.filter(
    (q) => q.exam === 'JEE_MAIN' || q.exam === 'JEE_ADV',
  ).length;
  const aiCustomCount = questions.filter(
    (q) => q.exam === 'AI_GENERATED' || q.exam === 'CUSTOM',
  ).length;

  const handleRecategorize = async () => {
    if (!onRecategorizeSubtopics) return;
    setRecatBusy(true);
    setRecatFeedback(null);
    try {
      const result = await onRecategorizeSubtopics();
      if (result.recategorizedCount > 0) {
        setRecatFeedback(
          `Auto-categorized ${result.recategorizedCount} question${result.recategorizedCount === 1 ? '' : 's'} into preset subtopics.`,
        );
      } else {
        setRecatFeedback(
          `All ${result.allQuestions.length} questions are aligned to preset subtopics.`,
        );
      }
    } finally {
      setRecatBusy(false);
    }
  };

  const handlePasteKey = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        onUpdateSettings({ geminiApiKey: text.trim() });
        setTestResult(null);
      }
    } catch {
      // Clipboard read may require permission on mobile browsers
    }
  };

  const handleTestConnection = async () => {
    setTestingKey(true);
    setTestResult(null);
    try {
      const result = await testGeminiConnection(settings);
      setTestResult({ ok: true, message: result.message });
    } catch (err) {
      setTestResult({
        ok: false,
        message:
          err instanceof Error ? err.message : 'Connection test failed.',
      });
    } finally {
      setTestingKey(false);
    }
  };

  const handleExportBackup = async () => {
    setBackupBusy(true);
    setBackupFeedback(null);
    try {
      const archive = await exportBackupArchive({ includeAiDiagramBlobs });
      const json = JSON.stringify(archive, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `phyzix-backup-${stamp}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setBackupFeedback({
        ok: true,
        message: `Exported ${archive.questions.length} questions, ${archive.tests.length} tests, and ${archive.mediaBlobs.length} diagram image(s).`,
      });
    } catch (err) {
      setBackupFeedback({
        ok: false,
        message: err instanceof Error ? err.message : 'Export failed.',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRestoreBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setBackupBusy(true);
    setBackupFeedback(null);
    try {
      const raw = await file.text();
      const summary = await importBackupArchive(raw);
      await onBackupRestored();
      setBackupFeedback({
        ok: true,
        message: `Restored ${summary.questionsRestored} questions, ${summary.statesRestored} progress records, ${summary.testsRestored} tests, and ${summary.blobsRestored} diagram(s).`,
      });
    } catch (err) {
      setBackupFeedback({
        ok: false,
        message: err instanceof Error ? err.message : 'Restore failed.',
      });
    } finally {
      setBackupBusy(false);
      event.target.value = '';
    }
  };

  return (
    <div className="stack-md">
      {/* Local Bank & Import Center */}
      <section className="ios-card stack-sm" aria-label="PYQ Bank and Import Center">
        <div className="row-between">
          <div>
            <strong style={{ fontSize: 16 }}>Local PYQ Bank</strong>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Stored offline in IndexedDB (phyzix-db-v1)
            </div>
          </div>
          <span className="badge badge-blue">{questions.length} Total</span>
        </div>

        <div className="meta-row">
          <span className="badge badge-green">NEET: {neetCount}</span>
          <span className="badge badge-amber">JEE: {jeeCount}</span>
          <span className="badge badge-teal">AI / Custom: {aiCustomCount}</span>
        </div>

        <button
          type="button"
          className="btn btn-primary btn-full"
          onClick={onOpenImportCenter}
        >
          <FileUp size={16} />
          Open Import Center (PDF · Photo · JSON · Manual)
        </button>

        {onRecategorizeSubtopics && (
          <button
            type="button"
            className="btn btn-secondary btn-full"
            disabled={recatBusy || questions.length === 0}
            onClick={() => void handleRecategorize()}
          >
            {recatBusy ? <Loader2 size={15} className="spin" /> : <Tags size={15} />}
            Re-categorize Subtopics
          </button>
        )}

        {recatFeedback && (
          <div className="status-banner success">
            <CheckCircle2 size={16} />
            <span>{recatFeedback}</span>
          </div>
        )}
      </section>

      {/* Gemini API & Model Presets */}
      <section className="ios-card stack-sm" aria-label="Gemini API Settings">
        <div className="row-between">
          <div className="row-gap">
            <Sparkles size={17} style={{ color: 'var(--accent-blue)' }} />
            <strong style={{ fontSize: 16 }}>Gemini API Settings</strong>
          </div>
          <span
            className={`badge ${
              settings.geminiApiKey.trim() ? 'badge-green' : 'badge-amber'
            }`}
          >
            {settings.geminiApiKey.trim() ? 'Key Saved' : 'Not Connected'}
          </span>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="settings-gemini-key">
            Gemini API Key (BYOK — Local Device Only)
          </label>
          <div className="row-gap">
            <input
              id="settings-gemini-key"
              type={showKey ? 'text' : 'password'}
              className="ios-input"
              placeholder="Paste AIza... key"
              value={settings.geminiApiKey}
              onChange={(e) => {
                onUpdateSettings({ geminiApiKey: e.target.value });
                setTestResult(null);
              }}
              autoComplete="off"
            />
            <button
              type="button"
              className="icon-btn"
              aria-label={showKey ? 'Hide key' : 'Show key'}
              onClick={() => setShowKey((prev) => !prev)}
            >
              {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="Paste key"
              onClick={() => void handlePasteKey()}
            >
              <ClipboardPaste size={16} />
            </button>
          </div>
          <div className="row-gap" style={{ marginTop: 4 }}>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              style={{ flex: 1 }}
              disabled={testingKey || !settings.geminiApiKey.trim()}
              onClick={() => void handleTestConnection()}
            >
              {testingKey ? (
                <Loader2 size={14} className="spin" />
              ) : (
                <Wifi size={14} />
              )}
              Test Connection
            </button>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              disabled={!settings.geminiApiKey.trim()}
              onClick={() => {
                onUpdateSettings({ geminiApiKey: '' });
                setTestResult(null);
              }}
            >
              <Trash2 size={14} />
              Clear Key
            </button>
          </div>
          {testResult && (
            <div
              className={`status-banner ${testResult.ok ? 'success' : 'error'}`}
              style={{ marginTop: 6 }}
            >
              {testResult.ok ? <CheckCircle2 size={15} /> : <KeyRound size={15} />}
              <span>{testResult.message}</span>
            </div>
          )}
        </div>

        {/* 1. Solver & Vision Model */}
        <div className="field-group">
          <label className="field-label" htmlFor="solver-model-select">
            Solver &amp; Vision Model (Active: {getEffectiveSolverModel(settings)})
          </label>
          <select
            id="solver-model-select"
            className="ios-select"
            value={settings.solverModelPreset}
            onChange={(e) =>
              onUpdateSettings({ solverModelPreset: e.target.value })
            }
          >
            {SOLVER_MODEL_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
          {settings.solverModelPreset === CUSTOM_MODEL_SENTINEL && (
            <input
              aria-label="Custom Solver Model ID"
              className="ios-input"
              placeholder="e.g. gemini-2.5-pro or custom model ID"
              value={settings.solverCustomModel}
              onChange={(e) =>
                onUpdateSettings({ solverCustomModel: e.target.value })
              }
            />
          )}
        </div>

        {/* 2. Fast Utility Model */}
        <div className="field-group">
          <label className="field-label" htmlFor="fast-model-select">
            Fast Utility Model (Active: {getEffectiveFastModel(settings)})
          </label>
          <select
            id="fast-model-select"
            className="ios-select"
            value={settings.fastModelPreset}
            onChange={(e) =>
              onUpdateSettings({ fastModelPreset: e.target.value })
            }
          >
            {FAST_MODEL_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
          {settings.fastModelPreset === CUSTOM_MODEL_SENTINEL && (
            <input
              aria-label="Custom Fast Utility Model ID"
              className="ios-input"
              placeholder="Enter custom fast Gemini model ID"
              value={settings.fastCustomModel}
              onChange={(e) =>
                onUpdateSettings({ fastCustomModel: e.target.value })
              }
            />
          )}
        </div>

        {/* 3. Diagram Image Generation Model */}
        <div className="field-group">
          <label className="field-label" htmlFor="image-model-select">
            Diagram Image Model (Active: {getEffectiveImageModel(settings)})
          </label>
          <select
            id="image-model-select"
            className="ios-select"
            value={settings.imageModelPreset}
            onChange={(e) =>
              onUpdateSettings({ imageModelPreset: e.target.value })
            }
          >
            {IMAGE_MODEL_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
          {settings.imageModelPreset === CUSTOM_MODEL_SENTINEL && (
            <input
              aria-label="Custom Diagram Image Model ID"
              className="ios-input"
              placeholder="Enter custom image model ID"
              value={settings.imageCustomModel}
              onChange={(e) =>
                onUpdateSettings({ imageCustomModel: e.target.value })
              }
            />
          )}
        </div>

        {/* 4. Diagram Rendering Mode */}
        <div className="field-group">
          <span className="field-label">Diagram Rendering Mode</span>
          <div
            className="segmented-control"
            role="radiogroup"
            aria-label="Diagram Rendering Mode"
          >
            <button
              type="button"
              role="radio"
              aria-checked={settings.diagramMode === 'image'}
              className={`segmented-btn ${
                settings.diagramMode === 'image' ? 'active' : ''
              }`}
              onClick={() => onUpdateSettings({ diagramMode: 'image' })}
            >
              AI Image Model
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={settings.diagramMode === 'svg'}
              className={`segmented-btn ${
                settings.diagramMode === 'svg' ? 'active' : ''
              }`}
              onClick={() => onUpdateSettings({ diagramMode: 'svg' })}
            >
              Instant Vector SVG
            </button>
          </div>
          <span className="field-help">
            AI Image Model generates OLED-dark labeled FBDs with{' '}
            <code>{getEffectiveImageModel(settings)}</code> and caches PNGs in
            IndexedDB, automatically falling back to sanitized SVG if unavailable.
          </span>
        </div>
      </section>

      {/* Android PWA Install */}
      <section className="ios-card stack-sm" aria-label="Install Phyzix PWA">
        <div className="row-between">
          <div className="row-gap">
            <Smartphone size={17} style={{ color: 'var(--accent-teal)' }} />
            <strong style={{ fontSize: 15 }}>Install Phyzix on Android</strong>
          </div>
          <span
            className={`badge ${
              installState.isStandalone ? 'badge-green' : 'badge-blue'
            }`}
          >
            {installState.isStandalone ? 'Installed' : 'PWA Ready'}
          </span>
        </div>
        {installState.canInstall ? (
          <button
            type="button"
            className="btn btn-teal btn-full"
            onClick={() => void installState.triggerInstall()}
          >
            Install Phyzix App
          </button>
        ) : (
          <span className="field-help">
            {installState.isStandalone
              ? 'Phyzix is running in standalone OLED app mode with offline KaTeX & PYQ caching.'
              : 'In Android Chrome, open the ⋮ menu and tap "Install app" or "Add to Home screen" for fullscreen OLED offline mode.'}
          </span>
        )}
      </section>

      {/* Lean Mobile Backup & Restore */}
      <section className="ios-card stack-sm" aria-label="Backup and Restore">
        <strong style={{ fontSize: 15 }}>Backup &amp; Transfer Device</strong>

        <div className="row-between">
          <div style={{ paddingRight: 10 }}>
            <div style={{ fontSize: 13.5, fontWeight: 600 }}>
              Include AI Diagram PNGs
            </div>
            <div className="field-help">
              Uploaded question diagram photos are always included. Leave off
              for fast, lightweight mobile JSON backups.
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-label="Include AI Diagram PNGs in backup"
            aria-checked={includeAiDiagramBlobs}
            className={`ios-switch ${includeAiDiagramBlobs ? 'on' : ''}`}
            onClick={() => setIncludeAiDiagramBlobs((v) => !v)}
          />
        </div>

        <div className="row-gap">
          <button
            type="button"
            className="btn btn-secondary"
            style={{ flex: 1 }}
            disabled={backupBusy}
            onClick={() => void handleExportBackup()}
          >
            <Download size={15} />
            Export JSON
          </button>

          <label
            className="btn btn-ghost"
            style={{ flex: 1 }}
            htmlFor="backup-restore-input"
          >
            <Upload size={15} />
            Restore JSON
            <input
              id="backup-restore-input"
              type="file"
              accept=".json,application/json"
              className="sr-only"
              disabled={backupBusy}
              onChange={(e) => void handleRestoreBackup(e)}
            />
          </label>
        </div>

        {backupFeedback && (
          <div
            className={`status-banner ${backupFeedback.ok ? 'success' : 'error'}`}
          >
            <span>{backupFeedback.message}</span>
          </div>
        )}
      </section>
    </div>
  );
}
