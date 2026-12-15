import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '@auth0/auth0-angular';
import {
  catchError,
  BehaviorSubject,
  combineLatestWith,
  concatMap,
  defer,
  distinctUntilChanged,
  EMPTY,
  filter,
  finalize,
  from,
  map,
  mergeMap,
  of,
  retry,
  startWith,
  Subject,
  switchMap,
  tap,
  throwError,
  timeout,
  TimeoutError,
  timer,
} from 'rxjs';
import type { Observable } from 'rxjs';

import { UserApiService } from '../../core/api/user-api.service';
import type { CompletedLearningSession } from '../models/learning-session.model';
import {
  appendPendingGuestSession,
  claimPendingGuestSession,
  getPendingGuestSessions,
  removePendingGuestSession,
} from '../utils/pending-guest-session';
import { LearningSessionApiService } from './learning-session-api.service';

@Injectable({ providedIn: 'root' })
export class LearningSessionSyncService {
  private readonly auth = inject(AuthService);
  private readonly userApi = inject(UserApiService);
  private readonly sessionApi = inject(LearningSessionApiService);
  private readonly connectionStatus = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  readonly apiStatus = this.connectionStatus.asReadonly();

  private readonly syncRequests = new Subject<void>();
  private readonly paused = new BehaviorSubject(false);
  private readonly scheduledIds = new Set<string>();
  // null means confirmed guest; undefined means the authenticated subject is unresolved.
  private ownerId: string | null | undefined;

  constructor() {
    this.observeAuthentication();
  }

  setSyncPaused(paused: boolean): void {
    if (paused) this.connectionStatus.set('idle');
    this.paused.next(paused);
  }

  retainSession(session: CompletedLearningSession): boolean {
    if (this.ownerId === undefined) {
      return false;
    }
    const retained = appendPendingGuestSession(session, this.ownerId);
    if (retained && this.connectionStatus() === 'ready') {
      this.syncRequests.next();
    }
    return retained;
  }

  private observeAuthentication(): void {
    this.auth.isAuthenticated$
      .pipe(
        distinctUntilChanged(),
        tap((authenticated) => {
          this.ownerId = authenticated ? undefined : null;
        }),
        switchMap((authenticated) =>
          authenticated
            ? this.auth.user$.pipe(
                map((user) => (user?.sub?.trim() ? user.sub : undefined)),
                startWith(undefined),
              )
            : of(null),
        ),
        distinctUntilChanged(),
        tap((ownerId) => {
          if (ownerId !== undefined) this.ownerId = ownerId;
        }),
        combineLatestWith(this.paused.pipe(distinctUntilChanged())),
        // Switching identity cancels the entire connection and upload queue.
        switchMap(([ownerId, paused]) => (paused ? EMPTY : this.connectAndSync(ownerId))),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  private connectAndSync(ownerId: string | null | undefined): Observable<CompletedLearningSession> {
    this.connectionStatus.set(ownerId === null ? 'idle' : 'loading');
    if (!ownerId) {
      // Keep a previously known owner during a temporary profile gap.
      return EMPTY;
    }
    this.ownerId = ownerId;
    return defer(() => this.userApi.getMe()).pipe(
      timeout(15_000),
      // retry transient failures up to 3 times (2s, 4s, 8s)
      retry({
        count: 3,
        delay: (error, attempt) => this.retryDelay(error, attempt),
      }),
      tap(() => this.connectionStatus.set('ready')),
      switchMap(() => this.processPendingSessions(ownerId)),
      catchError(() => {
        this.connectionStatus.set('error');
        return EMPTY;
      }),
      finalize(() => this.scheduledIds.clear()),
    );
  }

  private retryDelay(error: unknown, attempt: number): Observable<unknown> {
    const temporary =
      error instanceof TimeoutError ||
      (error instanceof HttpErrorResponse && [0, 502, 503, 504].includes(error.status));

    if (!temporary) {
      return throwError(() => error);
    }
    return timer(2_000 * 2 ** (attempt - 1));
  }

  private processPendingSessions(ownerId: string): Observable<CompletedLearningSession> {
    return this.syncRequests.pipe(
      startWith(undefined),
      mergeMap(() => from(getPendingGuestSessions())),
      filter(
        (session) =>
          !this.scheduledIds.has(session.id) && claimPendingGuestSession(session.id, ownerId),
      ),
      tap((session) => this.scheduledIds.add(session.id)),
      concatMap((session) => this.uploadSession(session)),
    );
  }

  private uploadSession(session: CompletedLearningSession): Observable<CompletedLearningSession> {
    return defer(() => this.sessionApi.saveSession(session)).pipe(
      tap(() => removePendingGuestSession(session.id)),
      catchError(() => EMPTY),
      finalize(() => this.scheduledIds.delete(session.id)),
    );
  }
}
