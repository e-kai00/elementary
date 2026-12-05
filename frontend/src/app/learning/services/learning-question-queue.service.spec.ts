import { TestBed } from '@angular/core/testing';
import { CHEMICAL_ELEMENTS } from '../data/chemical-elements.data';
import { LEARNING_LEVELS } from '../config/learning-levels.config';
import { LearningQuestionQueueService } from './learning-question-queue.service';

describe('LearningQuestionQueueService', () => {
  it.each(LEARNING_LEVELS)(
    'generates every eligible question once per cycle for $name',
    (level) => {
      const questions = TestBed.inject(LearningQuestionQueueService);
      const expectedKeys = CHEMICAL_ELEMENTS.flatMap((element) =>
        level.cardTypes
          .filter((type) => type !== 'name-to-group' || element.group !== null)
          .map((type) => `${element.atomicNumber}:${type}`),
      );
      const keys = Array.from({ length: expectedKeys.length }, () => {
        const card = questions.nextCard(level);
        if (card.type === 'name-to-group') {
          expect(
            CHEMICAL_ELEMENTS.find((element) => element.atomicNumber === card.elementId)!.group,
          ).not.toBeNull();
        }
        return `${card.elementId}:${card.type}`;
      });

      expect(new Set(keys)).toEqual(new Set(expectedKeys));
    },
  );

  it('keeps unused questions when switching learning levels', () => {
    const questions = TestBed.inject(LearningQuestionQueueService);
    const firstPart = Array.from({ length: 10 }, () => questions.nextCard(LEARNING_LEVELS[0]));
    questions.nextCard(LEARNING_LEVELS[1]);
    const remaining = Array.from({ length: CHEMICAL_ELEMENTS.length - firstPart.length }, () =>
      questions.nextCard(LEARNING_LEVELS[0]),
    );

    expect(new Set([...firstPart, ...remaining].map((card) => card.elementId))).toEqual(
      new Set(CHEMICAL_ELEMENTS.map((element) => element.atomicNumber)),
    );
  });
});
