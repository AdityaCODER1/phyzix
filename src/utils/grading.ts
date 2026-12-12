import {
  ChapterScoreBreakdown,
  OptionKey,
  PhysicsQuestion,
  TestAttempt,
  TestQuestionResponse,
} from '../types/models';

export function isQuestionAnswerCorrect(
  question: PhysicsQuestion,
  selectedOption?: OptionKey,
  numericalInput?: string,
): boolean | null {
  if (question.format === 'mcq') {
    if (!selectedOption || !question.correctOption) return null;
    return selectedOption === question.correctOption;
  }

  if (question.format === 'numerical') {
    if (!numericalInput || !numericalInput.trim() || !question.numericalAnswer) {
      return null;
    }
    const parsed = Number(numericalInput.trim());
    if (!Number.isFinite(parsed)) return false;
    const tol = question.numericalAnswer.tolerance ?? 0.05;
    return Math.abs(parsed - question.numericalAnswer.value) <= tol;
  }

  return null;
}

export function isResponseAnswered(response?: TestQuestionResponse): boolean {
  if (!response) return false;
  return Boolean(
    response.selectedOption ||
      (response.numericalInput && response.numericalInput.trim().length > 0),
  );
}

export function finalizeTestAttempt(
  attempt: TestAttempt,
  questionsById: Record<string, PhysicsQuestion>,
): TestAttempt {
  let score = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let unattemptedCount = 0;
  let totalTimeSec = 0;

  const chapterMap = new Map<
    string,
    { total: number; attempted: number; correct: number; wrong: number }
  >();

  for (const qId of attempt.questionIds) {
    const q = questionsById[qId];
    if (!q) continue;
    const resp = attempt.responses[qId];
    totalTimeSec += resp?.timeSpentSec ?? 0;

    const bucket = chapterMap.get(q.chapterId) ?? {
      total: 0,
      attempted: 0,
      correct: 0,
      wrong: 0,
    };
    bucket.total += 1;

    if (!isResponseAnswered(resp)) {
      unattemptedCount += 1;
    } else {
      bucket.attempted += 1;
      const outcome = isQuestionAnswerCorrect(
        q,
        resp?.selectedOption,
        resp?.numericalInput,
      );
      if (outcome === true) {
        correctCount += 1;
        bucket.correct += 1;
        score += attempt.config.markingScheme.correct;
      } else {
        wrongCount += 1;
        bucket.wrong += 1;
        score += attempt.config.markingScheme.wrong;
      }
    }

    chapterMap.set(q.chapterId, bucket);
  }

  const attemptedTotal = correctCount + wrongCount;
  const accuracyPercent =
    attemptedTotal > 0 ? Math.round((correctCount / attemptedTotal) * 100) : 0;

  const chapterBreakdown: ChapterScoreBreakdown[] = Array.from(
    chapterMap.entries(),
  ).map(([chapterId, stats]) => ({
    chapterId,
    total: stats.total,
    attempted: stats.attempted,
    correct: stats.correct,
    wrong: stats.wrong,
    accuracyPercent:
      stats.attempted > 0
        ? Math.round((stats.correct / stats.attempted) * 100)
        : 0,
  }));

  return {
    ...attempt,
    submittedAt: new Date().toISOString(),
    score,
    correctCount,
    wrongCount,
    unattemptedCount,
    accuracyPercent,
    totalTimeSec,
    chapterBreakdown,
  };
}

export function formatDurationClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
