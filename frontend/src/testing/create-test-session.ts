import type { CompletedLearningSession } from '../app/learning/models/learning-session.model';

export function createTestSession(
  overrides: Partial<CompletedLearningSession> = {},
): CompletedLearningSession {
  return {
    id: crypto.randomUUID(),
    levelId: 1,
    completedAt: '2026-01-01T12:00:00Z',
    ...overrides,
    answers: overrides.answers
      ? overrides.answers.map((answer) => ({ ...answer }))
      : Array.from({ length: 10 }, () => ({
          elementId: 8,
          cardType: 'name-to-symbol',
          selectedAnswer: 'O',
          correctAnswer: 'O',
          isCorrect: true,
        })),
  };
}
