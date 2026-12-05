import { createTestSession } from '../../../testing/create-test-session';
import { LEARNING_LEVELS } from '../../learning/config/learning-levels.config';
import { CHEMICAL_ELEMENTS } from '../../learning/data/chemical-elements.data';
import type { CompletedLearningSession } from '../../learning/models/learning-session.model';
import { calculateProgressStatistics } from './progress-statistics';

function completedSession(levelId: number, correctAnswers: number): CompletedLearningSession {
  return createTestSession({
    levelId,
    answers: CHEMICAL_ELEMENTS.slice(0, 10).map((element, index) => ({
      elementId: element.atomicNumber,
      cardType: 'name-to-symbol',
      selectedAnswer: index < correctAnswers ? element.symbol : '?',
      correctAnswer: element.symbol,
      isCorrect: index < correctAnswers,
    })),
  });
}

describe('calculateProgressStatistics', () => {
  it('returns zero totals and all configured levels for an empty history', () => {
    expect(calculateProgressStatistics([])).toEqual({
      totalCompletedSessions: 0,
      totalQuestionsAnswered: 0,
      totalCorrectAnswers: 0,
      overallAccuracyPercentage: 0,
      perLevel: LEARNING_LEVELS.map((level) => ({
        levelId: level.id,
        levelName: level.name,
        completedSessions: 0,
        questionsAnswered: 0,
        correctAnswers: 0,
        accuracyPercentage: 0,
      })),
    });
  });

  it('aggregates mixed answers across sessions and levels, rounding accuracy to whole percentages', () => {
    const stats = calculateProgressStatistics([
      completedSession(1, 8),
      completedSession(6, 10),
      completedSession(1, 1),
    ]);

    expect(stats).toMatchObject({
      totalCompletedSessions: 3,
      totalQuestionsAnswered: 30,
      totalCorrectAnswers: 19,
      overallAccuracyPercentage: 63,
    });
    expect(stats.perLevel.map((level) => level.levelId)).toEqual(
      LEARNING_LEVELS.map((level) => level.id),
    );
    expect(stats.perLevel[0]).toMatchObject({
      completedSessions: 2,
      questionsAnswered: 20,
      correctAnswers: 9,
      accuracyPercentage: 45,
    });
    expect(stats.perLevel[5]).toMatchObject({
      completedSessions: 1,
      questionsAnswered: 10,
      correctAnswers: 10,
      accuracyPercentage: 100,
    });
    for (const level of stats.perLevel.slice(1, 5)) {
      expect(level).toMatchObject({
        completedSessions: 0,
        questionsAnswered: 0,
        correctAnswers: 0,
        accuracyPercentage: 0,
      });
    }
  });

  it('does not modify session data or the shared level configuration', () => {
    const sessions = [completedSession(6, 0), completedSession(1, 7)];
    const originalSessions = structuredClone(sessions);
    const originalLevels = structuredClone(LEARNING_LEVELS);

    calculateProgressStatistics(sessions);

    expect(sessions).toEqual(originalSessions);
    expect(LEARNING_LEVELS).toEqual(originalLevels);
  });
});
