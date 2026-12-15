import {
  ChangeDetectionStrategy,
  Component,
  afterRenderEffect,
  computed,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { ElementRef, TemplateRef } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatCard, MatCardContent } from '@angular/material/card';
import { MatCheckbox } from '@angular/material/checkbox';
import {
  MatDialog,
  MatDialogTitle,
  MatDialogContent,
  MatDialogActions,
  MatDialogClose,
} from '@angular/material/dialog';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatSelect, MatOption } from '@angular/material/select';
import { MatProgressBar } from '@angular/material/progress-bar';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { combineLatest, map } from 'rxjs';

import { startLogin } from '../../../core/auth/start-login';
import {
  hideRegistrationInvitation,
  isRegistrationInvitationHidden,
} from '../../utils/registration-invitation-preference';
import type { LearningCard } from '../../models/learning-card.model';
import type {
  CompletedLearningSession,
  LearningSessionAnswer,
} from '../../models/learning-session.model';
import { LearningCardComponent } from '../learning-card/learning-card';
import { LEARNING_LEVELS } from '../../config/learning-levels.config';
import type { LearningLevel } from '../../config/learning-levels.config';
import { LearningQuestionQueueService } from '../../services/learning-question-queue.service';
import { LearningSessionSyncService } from '../../services/learning-session-sync.service';

@Component({
  selector: 'app-learning-page',
  standalone: true,
  imports: [
    LearningCardComponent,
    MatButton,
    MatIconButton,
    MatCard,
    MatCardContent,
    MatCheckbox,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatFormField,
    MatLabel,
    MatSelect,
    MatOption,
    MatProgressBar,
  ],
  templateUrl: './learning-page.html',
  styleUrl: './learning-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LearningPageComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly questions = inject(LearningQuestionQueueService);
  private readonly sessionSync = inject(LearningSessionSyncService);
  private readonly heading = viewChild<ElementRef<HTMLHeadingElement>>('screenHeading');
  private readonly dialog = inject(MatDialog);
  private readonly registrationDialog = viewChild<TemplateRef<unknown>>('registrationDialog');
  protected readonly isGuest = toSignal(
    combineLatest([this.auth.isLoading$, this.auth.isAuthenticated$]).pipe(
      map(([loading, authenticated]) => !loading && !authenticated),
    ),
    { initialValue: false },
  );
  protected readonly registrationInvitation = signal(false);
  protected readonly invitationError = signal<string | null>(null);
  protected readonly skipFutureInvitations = signal(false);

  protected readonly levels = LEARNING_LEVELS;
  protected readonly sessionLength = 10;
  protected readonly selectedLevel = signal<LearningLevel>(LEARNING_LEVELS[0]);
  protected readonly screen = signal<'selection' | 'session' | 'results'>('selection');
  protected readonly currentCard = signal<LearningCard | null>(null);
  protected readonly cardNumber = signal(1);
  protected readonly answered = signal(false);
  protected readonly answers = signal<readonly LearningSessionAnswer[]>([]);
  protected readonly completedSession = signal<CompletedLearningSession | null>(null);
  protected readonly retentionMessage = signal<string | null>(null);
  protected readonly correctCount = computed(
    () => this.answers().filter((answer) => answer.isCorrect).length,
  );
  protected readonly incorrectCount = computed(() => this.answers().length - this.correctCount());
  protected readonly accuracy = computed(() =>
    Math.round((this.correctCount() / this.sessionLength) * 100),
  );

  constructor() {
    afterRenderEffect((onCleanup) => {
      const template = this.registrationDialog();
      if (!template) {
        return;
      }
      const dialog = untracked(() =>
        this.dialog.open(template, {
          width: '40rem',
          maxWidth: 'calc(100vw - 2rem)',
          maxHeight: 'calc(100dvh - 2rem)',
          autoFocus: 'first-heading',
          ariaDescribedBy: 'registration-message',
        }),
      );
      const closed = dialog.afterClosed().subscribe(() => this.dismissInvitation());
      onCleanup(() => {
        closed.unsubscribe();
        dialog.close();
      });
    });
  }

  protected selectLevel(levelId: string): void {
    const level = this.levels.find((candidate) => candidate.id === Number(levelId));
    if (level) {
      this.selectedLevel.set(level);
    }
  }

  protected startSession(): void {
    this.registrationInvitation.set(false);
    this.invitationError.set(null);
    this.skipFutureInvitations.set(false);
    this.completedSession.set(null);
    this.retentionMessage.set(null);
    this.answers.set([]);
    this.cardNumber.set(1);
    this.answered.set(false);
    this.currentCard.set(this.questions.nextCard(this.selectedLevel()));
    this.screen.set('session');
    this.focusHeading();
  }

  protected recordAnswer(answer: { selectedAnswer: string; isCorrect: boolean }): void {
    const card = this.currentCard();
    if (this.screen() !== 'session' || this.answered() || card === null) {
      return;
    }

    this.answers.update((answers) => [
      ...answers,
      {
        elementId: card.elementId,
        cardType: card.type,
        selectedAnswer: answer.selectedAnswer,
        correctAnswer: card.correctAnswer,
        isCorrect: answer.isCorrect,
      },
    ]);
    this.answered.set(true);

    if (this.answers().length === this.sessionLength) {
      const session: CompletedLearningSession = {
        id: crypto.randomUUID(),
        levelId: this.selectedLevel().id,
        completedAt: new Date().toISOString(),
        answers: this.answers(),
      };
      this.completedSession.set(session);
      this.registrationInvitation.set(this.isGuest() && !isRegistrationInvitationHidden());
      const retained = this.sessionSync.retainSession(session);
      this.retentionMessage.set(
          !retained
            ? 'Your session could not be saved. Please try again.'
            : this.isGuest()
              ? 'Sign in to save your progress to your account.'
              : 'Your progress is saved to your account.',
      );
    }
  }

  protected nextCard(): void {
    if (this.screen() !== 'session' || !this.answered()) {
      return;
    }

    if (this.cardNumber() === this.sessionLength) {
      this.screen.set('results');
      this.focusHeading();
      return;
    }

    this.currentCard.set(this.questions.nextCard(this.selectedLevel()));
    this.cardNumber.update((number) => number + 1);
    this.answered.set(false);
    this.focusHeading();
  }

  protected chooseLevel(): void {
    this.focusHeading();
    this.screen.set('selection');
    this.currentCard.set(null);
    this.answers.set([]);
    this.cardNumber.set(1);
    this.answered.set(false);
  }

  protected createAccount(): void {
    this.logIn(true);
  }

  protected logIn(signUp = false): void {
    const session = this.completedSession();
    if (
      !this.isGuest() ||
      !this.registrationInvitation() ||
      this.screen() !== 'results' ||
      !session
    ) {
      return;
    }
    this.invitationError.set(null);
    if (!this.sessionSync.retainSession(session)) {
      this.invitationError.set(
        'Your session could not be retained in this tab. You can continue learning as a guest.',
      );
      return;
    }
    startLogin(this.auth, this.router.url, signUp).subscribe({
      error: () =>
        this.invitationError.set(
          signUp
            ? 'Signup could not be started. Please try again or continue as a guest.'
            : 'Login could not be started. Please try again or continue as a guest.',
        ),
    });
  }

  protected continueAsGuest(): void {
    if (this.skipFutureInvitations()) {
      hideRegistrationInvitation();
    }
    this.dismissInvitation();
  }

  private dismissInvitation(): void {
    this.registrationInvitation.set(false);
    this.invitationError.set(null);
    this.skipFutureInvitations.set(false);
    this.focusHeading();
  }

  private focusHeading(): void {
    this.heading()?.nativeElement.focus();
  }
}
