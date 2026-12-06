import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { MAT_DIALOG_DEFAULT_OPTIONS} from '@angular/material/dialog';
import { Router } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { BehaviorSubject, of, throwError } from 'rxjs';

import type { LearningCard } from '../../models/learning-card.model';
import type { CompletedLearningSession } from '../../models/learning-session.model';
import { LearningQuestionQueueService } from '../../services/learning-question-queue.service';
import { LearningSessionSyncService } from '../../services/learning-session-sync.service';
import {
  appendPendingGuestSession,
  clearPendingGuestSessions,
  getPendingGuestSessions,
} from '../../utils/pending-guest-session';
import { REGISTRATION_INVITATION_PREFERENCE_KEY } from '../../utils/registration-invitation-preference';
import { LearningPageComponent } from './learning-page';

describe('LearningPageComponent', () => {
  const card: LearningCard = {
    type: 'name-to-symbol',
    elementId: 8,
    prompt: 'Test question',
    options: ['O', 'Na', 'Ca', 'H'],
    correctAnswer: 'O',
  };
  const answer = { selectedAnswer: card.correctAnswer, isCorrect: true };
  const auth = {
    isLoading$: of(false),
    isAuthenticated$: new BehaviorSubject(false),
    loginWithRedirect: vi.fn(() => of(void 0)),
  };
  const questions = { nextCard: vi.fn(() => card) };
  const sessionSync = {
    retainSession: vi.fn((session: CompletedLearningSession) => appendPendingGuestSession(session)),
  };
  let page: LearningPageComponent;
  let fixture: ComponentFixture<LearningPageComponent>;

  function completeSession(correctAnswers = 10): CompletedLearningSession {
    page['startSession']();
    for (let index = 0; index < 10; index++) {
      page['recordAnswer'](
        index < correctAnswers ? answer : { selectedAnswer: 'Na', isCorrect: false },
      );
      page['nextCard']();
    }
    return page['completedSession']()!;
  }

  beforeEach(() => {
    clearPendingGuestSessions();
    localStorage.removeItem(REGISTRATION_INVITATION_PREFERENCE_KEY);
    auth.isAuthenticated$.next(false);
    auth.loginWithRedirect.mockReset().mockReturnValue(of(void 0));
    questions.nextCard.mockReset().mockReturnValue(card);
    sessionSync.retainSession.mockReset().mockImplementation(appendPendingGuestSession);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: MAT_DIALOG_DEFAULT_OPTIONS,
          useValue: { enterAnimationDuration: 0, exitAnimationDuration: 0 },
        },
        { provide: Router, useValue: { url: '/learn?from=results#session' } },
        { provide: AuthService, useValue: auth },
        { provide: LearningQuestionQueueService, useValue: questions },
        { provide: LearningSessionSyncService, useValue: sessionSync },
      ],
    });
    fixture = TestBed.createComponent(LearningPageComponent);
    page = fixture.componentInstance;
  });

  afterEach(() => {
    clearPendingGuestSessions();
    localStorage.removeItem(REGISTRATION_INVITATION_PREFERENCE_KEY);
    vi.restoreAllMocks();
  });

  it('records one answer per card and requires ten answers before finishing', () => {
    page['startSession']();
    page['nextCard']();
    expect(page['cardNumber']()).toBe(1);

    for (let index = 0; index < 10; index++) {
      expect(page['answered']()).toBe(false);
      page['recordAnswer'](answer);
      page['recordAnswer']({ selectedAnswer: 'Na', isCorrect: false });
      expect(page['answers']()).toHaveLength(index + 1);
      if (index < 9) {
        expect(page['completedSession']()).toBeNull();
        expect(sessionSync.retainSession).not.toHaveBeenCalled();
      }
      expect(page['screen']()).toBe('session');
      page['nextCard']();
    }

    expect(page['screen']()).toBe('results');
    expect(page['cardNumber']()).toBe(10);
    page['nextCard']();
    page['recordAnswer'](answer);
    expect(page['answers']()).toHaveLength(10);
    expect(questions.nextCard).toHaveBeenCalledTimes(10);
    expect(sessionSync.retainSession).toHaveBeenCalledTimes(1);
  });

  it('creates a completed record with ordered answers and calculates results', () => {
    const id = 'a4d39fa9-033e-4ab8-9a84-258667220516';
    vi.spyOn(crypto, 'randomUUID').mockReturnValue(id);
    page['selectLevel']('6');
    const completed = completeSession(7);

    expect(completed).toEqual({
      id,
      levelId: 6,
      completedAt: expect.any(String),
      answers: Array.from({ length: 10 }, (_, index) => ({
        elementId: card.elementId,
        cardType: card.type,
        selectedAnswer: index < 7 ? card.correctAnswer : 'Na',
        correctAnswer: card.correctAnswer,
        isCorrect: index < 7,
      })),
    });
    expect(new Date(completed.completedAt).toISOString()).toBe(completed.completedAt);
    expect(sessionSync.retainSession).toHaveBeenCalledWith(completed);
    expect(page['correctCount']()).toBe(7);
    expect(page['incorrectCount']()).toBe(3);
    expect(page['accuracy']()).toBe(70);
  });

  it('retains the completed session before signup and uses the current return URL', () => {
    page['startSession']();
    page['createAccount']();
    expect(auth.loginWithRedirect).not.toHaveBeenCalled();
    const completed = completeSession();
    clearPendingGuestSessions();
    auth.loginWithRedirect.mockImplementationOnce(() => {
      expect(getPendingGuestSessions()).toEqual([completed]);
      return of(void 0);
    });

    page['createAccount']();

    expect(auth.loginWithRedirect).toHaveBeenCalledExactlyOnceWith({
      appState: { target: '/learn?from=results#session' },
      authorizationParams: { screen_hint: 'signup' },
    });
  });

  it('prevents signup if retention fails and keeps the completed record available for retry', () => {
    const completed = completeSession();
    clearPendingGuestSessions();
    sessionSync.retainSession.mockReturnValueOnce(false);
    page['createAccount']();

    expect(auth.loginWithRedirect).not.toHaveBeenCalled();
    expect(page['invitationError']()).not.toBeNull();
    expect(page['completedSession']()).toBe(completed);
    page['createAccount']();
    expect(getPendingGuestSessions()).toEqual([completed]);
    expect(auth.loginWithRedirect).toHaveBeenCalledTimes(1);
  });

  it('preserves completed sessions and allows guest learning after signup fails', () => {
    const completed = completeSession();
    auth.loginWithRedirect.mockReturnValueOnce(throwError(() => new Error('Redirect failed')));
    page['createAccount']();

    expect(page['invitationError']()).not.toBeNull();
    page['continueAsGuest']();
    page['startSession']();
    page['recordAnswer'](answer);
    expect(page['answers']()).toHaveLength(1);
    expect(getPendingGuestSessions()).toEqual([completed]);
  });
});
