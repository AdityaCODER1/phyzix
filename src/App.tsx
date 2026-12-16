import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, Download, X } from 'lucide-react';
import { ApiKeyPromptSheet } from './components/ApiKeyPromptSheet';
import { AppTab, BottomNav } from './components/BottomNav';
import { ImportCenterSheet } from './components/ImportCenterSheet';
import { CHAPTER_BY_ID } from './data/physicsCatalog';
import {
  normalizeBankSubtopics,
  type BankNormalizationResult,
} from './data/subtopicMatcher';
import { useInstallPrompt } from './pwa/useInstallPrompt';
import {
  loadAppSettings,
  phyzixDb,
  saveAppSettings,
} from './services/db';
import { syncStaticPyqPacks } from './services/packLoader';
import {
  AppSettings,
  CachedGeminiSolution,
  createDefaultQuestionState,
  MARKING_SCHEMES,
  PhysicsQuestion,
  QuestionUserState,
  TestAttempt,
  TestQuestionResponse,
} from './types/models';
import { finalizeTestAttempt, isQuestionAnswerCorrect, isResponseAnswered } from './utils/grading';
import { ChapterSolverView } from './views/ChapterSolverView';
import { LibraryView } from './views/LibraryView';
import { SavedView } from './views/SavedView';
import { SolveHubView } from './views/SolveHubView';
import { TestResultView } from './views/TestResultView';
import { TestRunnerView } from './views/TestRunnerView';
import { TestsView } from './views/TestsView';

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('solve');
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(
    null,
  );
  const [focusQuestionId, setFocusQuestionId] = useState<string | undefined>(
    undefined,
  );

  // Core hydrated state
  const [questions, setQuestions] = useState<PhysicsQuestion[]>([]);
  const [statesById, setStatesById] = useState<
    Record<string, QuestionUserState>
  >({});
  const [solutionsById, setSolutionsById] = useState<
    Record<string, CachedGeminiSolution>
  >({});
  const [testHistory, setTestHistory] = useState<TestAttempt[]>([]);
  const [settings, setSettings] = useState<AppSettings>(() =>
    loadAppSettings(),
  );

  // Active test runner or test result route
  const [activeTestAttempt, setActiveTestAttempt] =
    useState<TestAttempt | null>(null);
  const [viewingResultId, setViewingResultId] = useState<string | null>(null);

  // Modals
  const [importCenterOpen, setImportCenterOpen] = useState(false);
  const [apiKeyPromptOpen, setApiKeyPromptOpen] = useState(false);
  const pendingKeyActionRef = useRef<((updated: AppSettings) => void) | null>(
    null,
  );

  const installState = useInstallPrompt();

  const hydrateFromDb = useCallback(async () => {
    const [allQuestions, allStates, allSolutions, allTests] =
      await Promise.all([
        phyzixDb.getAllQuestions(),
        phyzixDb.getAllQuestionStates(),
        phyzixDb.getAllSolutions(),
        phyzixDb.getAllTests(),
      ]);

    const normalized = normalizeBankSubtopics(allQuestions);
    if (normalized.changedQuestions.length > 0) {
      await phyzixDb.putQuestions(normalized.changedQuestions);
    }

    setQuestions(normalized.allQuestions);
    setStatesById(
      Object.fromEntries(allStates.map((st) => [st.questionId, st])),
    );
    setSolutionsById(
      Object.fromEntries(allSolutions.map((sol) => [sol.questionId, sol])),
    );
    setTestHistory(allTests);
  }, []);

  const handleRecategorizeSubtopics = useCallback(async (): Promise<BankNormalizationResult> => {
    const current = await phyzixDb.getAllQuestions();
    const result = normalizeBankSubtopics(current, {
      includeOriginalSubtopicReeval: true,
    });
    if (result.changedQuestions.length > 0) {
      await phyzixDb.putQuestions(result.changedQuestions);
    }
    setQuestions(result.allQuestions);
    return result;
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      await syncStaticPyqPacks();
      if (mounted) {
        await hydrateFromDb();
      }
    })();
    return () => {
      mounted = false;
    };
  }, [hydrateFromDb]);

  const questionsById = useMemo(
    () => Object.fromEntries(questions.map((q) => [q.id, q])),
    [questions],
  );

  const savedBadgeCount = useMemo(() => {
    let count = 0;
    for (const st of Object.values(statesById)) {
      if ((st.isDoubt && !st.doubtResolved) || st.isForReview) {
        count += 1;
      }
    }
    return count;
  }, [statesById]);

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveAppSettings(next);
      return next;
    });
  }, []);

  const handleRequireApiKey = useCallback(
    (onKeySaved: (updated: AppSettings) => void) => {
      pendingKeyActionRef.current = onKeySaved;
      setApiKeyPromptOpen(true);
    },
    [],
  );

  const handleSavePromptedKey = useCallback((apiKey: string) => {
    setSettings((prev) => {
      const next = { ...prev, geminiApiKey: apiKey };
      saveAppSettings(next);
      const pending = pendingKeyActionRef.current;
      pendingKeyActionRef.current = null;
      if (pending) {
        setTimeout(() => pending(next), 0);
      }
      return next;
    });
  }, []);

  const handleUpdateQuestionState = useCallback(
    (questionId: string, patch: Partial<QuestionUserState>) => {
      setStatesById((prev) => {
        const current = prev[questionId] ?? createDefaultQuestionState(questionId);
        const updated: QuestionUserState = {
          ...current,
          ...patch,
          questionId,
          updatedAt: new Date().toISOString(),
        };
        void phyzixDb.putQuestionState(updated);
        return { ...prev, [questionId]: updated };
      });
    },
    [],
  );

  const handleSolutionReady = useCallback((solution: CachedGeminiSolution) => {
    setSolutionsById((prev) => ({ ...prev, [solution.questionId]: solution }));
    void phyzixDb.putSolution(solution);
  }, []);

  const handleImportedQuestions = useCallback(
    async (newQuestions: PhysicsQuestion[]) => {
      if (newQuestions.length === 0) return;
      await phyzixDb.putQuestions(newQuestions);
      setQuestions((prev) => {
        const map = new Map(prev.map((q) => [q.id, q]));
        for (const q of newQuestions) {
          map.set(q.id, q);
        }
        return Array.from(map.values());
      });
    },
    [],
  );

  const handleOpenChapter = useCallback(
    (chapterId: string, initialQuestionId?: string) => {
      setActiveTab('solve');
      setSelectedChapterId(chapterId);
      setFocusQuestionId(initialQuestionId);
      setViewingResultId(null);
      setActiveTestAttempt(null);
    },
    [],
  );

  const handleStartTest = useCallback((attempt: TestAttempt) => {
    setActiveTestAttempt(attempt);
    setViewingResultId(null);
    setActiveTab('tests');
  }, []);

  const handleLaunchSavedDrill = useCallback(
    (title: string, questionIds: string[]) => {
      if (questionIds.length === 0) return;
      const responses: Record<string, TestQuestionResponse> = {};
      questionIds.forEach((id, idx) => {
        responses[id] = {
          questionId: id,
          markedForReview: false,
          visited: idx === 0,
          timeSpentSec: 0,
        };
      });
      const scheme = MARKING_SCHEMES.exam;
      const attempt: TestAttempt = {
        id: `drill-${Date.now().toString(36)}`,
        config: {
          mode: 'bank_custom',
          title,
          chapterIds: Array.from(
            new Set(
              questionIds
                .map((id) => questionsById[id]?.chapterId)
                .filter((id): id is string => Boolean(id)),
            ),
          ),
          exams: ['NEET', 'JEE_MAIN', 'JEE_ADV', 'AI_GENERATED', 'CUSTOM'],
          questionCount: questionIds.length,
          durationMinutes: Math.max(5, Math.ceil(questionIds.length * 1.5)),
          markingScheme: scheme,
          difficultyMix: 'exam_mix',
        },
        questionIds,
        responses,
        startedAt: new Date().toISOString(),
        maxScore: questionIds.length * scheme.correct,
      };
      handleStartTest(attempt);
    },
    [questionsById, handleStartTest],
  );

  const handleSubmitTest = useCallback(
    (attempt: TestAttempt) => {
      const finalized = finalizeTestAttempt(attempt, questionsById);
      void phyzixDb.putTest(finalized);

      // Sync question attempt statuses back to user state
      for (const qId of finalized.questionIds) {
        const q = questionsById[qId];
        const resp = finalized.responses[qId];
        if (!q || !isResponseAnswered(resp)) continue;
        const outcome = isQuestionAnswerCorrect(
          q,
          resp.selectedOption,
          resp.numericalInput,
        );
        if (outcome === null) continue;
        handleUpdateQuestionState(qId, {
          status: outcome ? 'correct' : 'wrong',
          attemptsCount: (statesById[qId]?.attemptsCount ?? 0) + 1,
          lastAttemptedAt: finalized.submittedAt,
          lastSelectedOption: resp.selectedOption,
          lastNumericalInput: resp.numericalInput,
        });
      }

      setTestHistory((prev) => [
        finalized,
        ...prev.filter((t) => t.id !== finalized.id),
      ]);
      setActiveTestAttempt(null);
      setViewingResultId(finalized.id);
    },
    [questionsById, handleUpdateQuestionState, statesById],
  );

  const viewingResult = useMemo(
    () => testHistory.find((t) => t.id === viewingResultId) ?? null,
    [testHistory, viewingResultId],
  );

  const isRunningTest = Boolean(activeTestAttempt);

  const renderTopBar = () => {
    if (isRunningTest) return null;

    if (activeTab === 'solve' && selectedChapterId) {
      const chapter = CHAPTER_BY_ID[selectedChapterId];
      return (
        <header className="top-bar">
          <button
            type="button"
            className="top-bar-back"
            onClick={() => {
              setSelectedChapterId(null);
              setFocusQuestionId(undefined);
            }}
          >
            <ChevronLeft size={19} />
            Solve
          </button>
          <div className="top-bar-title-group" style={{ textAlign: 'right' }}>
            <h1 className="top-bar-title" style={{ fontSize: 16 }}>
              {chapter?.shortTitle ?? 'Chapter'}
            </h1>
            <span className="top-bar-subtitle">
              Class {chapter?.classLevel ?? 11} · {chapter?.unit}
            </span>
          </div>
        </header>
      );
    }

    if (activeTab === 'tests' && viewingResult) {
      return (
        <header className="top-bar">
          <button
            type="button"
            className="top-bar-back"
            onClick={() => setViewingResultId(null)}
          >
            <ChevronLeft size={19} />
            Tests
          </button>
          <div className="top-bar-title-group" style={{ textAlign: 'right' }}>
            <h1 className="top-bar-title" style={{ fontSize: 16 }}>
              Test Analytics
            </h1>
            <span className="top-bar-subtitle">{viewingResult.config.title}</span>
          </div>
        </header>
      );
    }

    const tabMeta: Record<AppTab, { title: string; subtitle: string }> = {
      solve: {
        title: 'Phyzix',
        subtitle: 'JEE & NEET Physics PYQ Solver',
      },
      tests: {
        title: 'Tests',
        subtitle: 'Bank Drills & Gemini AI Generator',
      },
      saved: {
        title: 'Saved',
        subtitle: 'Doubts · Review Queue · Concepts',
      },
      library: {
        title: 'Library',
        subtitle: 'Imports · Gemini API · Offline Backup',
      },
    };

    return (
      <header className="top-bar">
        <div className="brand-mark">
          <span className="brand-badge" aria-hidden="true">
            Φ
          </span>
          <div className="top-bar-title-group">
            <h1 className="top-bar-title">{tabMeta[activeTab].title}</h1>
            <span className="top-bar-subtitle">
              {tabMeta[activeTab].subtitle}
            </span>
          </div>
        </div>
        {activeTab === 'solve' && (
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={() => setImportCenterOpen(true)}
          >
            + Import
          </button>
        )}
      </header>
    );
  };

  return (
    <div className="app-shell">
      {renderTopBar()}

      <main className={`app-main ${isRunningTest ? 'no-bottom-nav' : ''}`}>
        {/* Subtle dismissible Android Chrome PWA install banner */}
        {!isRunningTest &&
          installState.canInstall &&
          !installState.isBannerDismissed && (
            <div className="install-banner" role="region" aria-label="Install app">
              <div className="install-banner-text">
                <strong>Install Phyzix PWA</strong>
                <span>Fullscreen OLED dark app with offline KaTeX &amp; PYQs</span>
              </div>
              <div className="row-gap">
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => void installState.triggerInstall()}
                >
                  <Download size={13} />
                  Install
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Dismiss install banner"
                  onClick={installState.dismissBanner}
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}

        {isRunningTest && activeTestAttempt ? (
          <TestRunnerView
            attempt={activeTestAttempt}
            questionsById={questionsById}
            onUpdateAttempt={setActiveTestAttempt}
            onSubmitAttempt={handleSubmitTest}
          />
        ) : activeTab === 'solve' ? (
          selectedChapterId ? (
            <ChapterSolverView
              chapterId={selectedChapterId}
              initialQuestionId={focusQuestionId}
              questions={questions}
              statesById={statesById}
              solutionsById={solutionsById}
              settings={settings}
              onUpdateQuestionState={handleUpdateQuestionState}
              onSolutionReady={handleSolutionReady}
              onRequireApiKey={handleRequireApiKey}
              onOpenImport={() => setImportCenterOpen(true)}
            />
          ) : (
            <SolveHubView
              questions={questions}
              statesById={statesById}
              onOpenChapter={handleOpenChapter}
            />
          )
        ) : activeTab === 'tests' ? (
          viewingResult ? (
            <TestResultView
              attempt={viewingResult}
              questionsById={questionsById}
              statesById={statesById}
              solutionsById={solutionsById}
              settings={settings}
              onUpdateQuestionState={handleUpdateQuestionState}
              onSolutionReady={handleSolutionReady}
              onRequireApiKey={handleRequireApiKey}
            />
          ) : (
            <TestsView
              questions={questions}
              statesById={statesById}
              testHistory={testHistory}
              settings={settings}
              onStartTest={handleStartTest}
              onAddQuestions={handleImportedQuestions}
              onOpenResult={(id) => setViewingResultId(id)}
              onRequireApiKey={handleRequireApiKey}
            />
          )
        ) : activeTab === 'saved' ? (
          <SavedView
            questions={questions}
            statesById={statesById}
            onOpenQuestion={handleOpenChapter}
            onUpdateQuestionState={handleUpdateQuestionState}
            onLaunchSavedDrill={handleLaunchSavedDrill}
          />
        ) : (
          <LibraryView
            questions={questions}
            settings={settings}
            installState={installState}
            onUpdateSettings={handleUpdateSettings}
            onOpenImportCenter={() => setImportCenterOpen(true)}
            onBackupRestored={hydrateFromDb}
            onRecategorizeSubtopics={handleRecategorizeSubtopics}
          />
        )}
      </main>

      {!isRunningTest && (
        <BottomNav
          activeTab={activeTab}
          savedBadgeCount={savedBadgeCount}
          onSelectTab={(tab) => {
            setActiveTab(tab);
            if (tab !== 'solve') {
              setFocusQuestionId(undefined);
            }
          }}
        />
      )}

      <ImportCenterSheet
        isOpen={importCenterOpen}
        existingQuestions={questions}
        settings={settings}
        onClose={() => setImportCenterOpen(false)}
        onImportedQuestions={handleImportedQuestions}
        onRequireApiKey={handleRequireApiKey}
      />

      <ApiKeyPromptSheet
        isOpen={apiKeyPromptOpen}
        initialKey={settings.geminiApiKey}
        onClose={() => {
          setApiKeyPromptOpen(false);
          pendingKeyActionRef.current = null;
        }}
        onSaveKey={handleSavePromptedKey}
      />
    </div>
  );
}

export default App;
