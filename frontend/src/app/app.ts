import { AsyncPipe } from '@angular/common';
import { Component, DestroyRef, effect, inject, signal, viewChild } from '@angular/core';
import type { TemplateRef } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router, RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { MatButton } from '@angular/material/button';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatProgressBar } from '@angular/material/progress-bar';
import {
  MatDialog,
  MatDialogTitle,
  MatDialogContent,
  MatDialogActions,
  MatDialogClose,
} from '@angular/material/dialog';
import type { MatDialogRef } from '@angular/material/dialog';
import { combineLatest, distinctUntilChanged, filter, finalize, map, merge, take } from 'rxjs';
import type { Subscription } from 'rxjs';

import { startLogin } from './core/auth/start-login';
import { LearningSessionSyncService } from './learning/services/learning-session-sync.service';
import { UserApiService } from './core/api/user-api.service';
import { removePendingSessionsForOwner } from './learning/utils/pending-guest-session';

@Component({
  selector: 'app-root',
  imports: [
    AsyncPipe,
    RouterLink,
    RouterOutlet,
    MatButton,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MatProgressBar,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly auth = inject(AuthService);
  private readonly authenticatedUserId$ = combineLatest([
    this.auth.isAuthenticated$,
    this.auth.user$,
  ]).pipe(
    map(([authenticated, user]) => (authenticated ? user?.sub : null)),
    distinctUntilChanged(),
  );
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly userApi = inject(UserApiService);
  private readonly sessionSync = inject(LearningSessionSyncService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly actionFailed = signal(false);
  protected readonly apiStatus = this.sessionSync.apiStatus;
  protected readonly connectionTakingLong = signal(false);
  protected readonly deletingProfile = signal(false);
  protected readonly profileDeleted = signal(false);
  protected readonly profileDeletionError = signal<string | null>(null);
  private readonly accountMenu = viewChild(MatMenuTrigger);
  private readonly deleteProfileTemplate = viewChild<TemplateRef<unknown>>('deleteProfileDialog');
  private deleteDialog?: MatDialogRef<unknown>;
  private deletionRequest?: Subscription;
  private profileOwnerId?: string;

  constructor() {
    effect((onCleanup) => {
      this.connectionTakingLong.set(false);
      if (this.apiStatus() !== 'loading') return;

      const timeoutId = setTimeout(() => this.connectionTakingLong.set(true), 5_000);
      onCleanup(() => clearTimeout(timeoutId));
    });

    merge(
      this.router.events.pipe(filter((event) => event instanceof NavigationStart)),
      this.authenticatedUserId$,
    )
      .pipe(takeUntilDestroyed())
      .subscribe((event) => {
        this.accountMenu()?.closeMenu();
        if (!(event instanceof NavigationStart)) {
          if (
            (this.deletingProfile() || this.profileDeleted()) &&
            (event === undefined || event === this.profileOwnerId)
          )
            return;
          const interrupted = this.deletingProfile() && !this.profileDeleted();
          this.deletionRequest?.unsubscribe();
          if (this.profileDeleted()) this.sessionSync.setSyncPaused(false);
          this.profileDeleted.set(false);
          this.profileDeletionError.set(
            interrupted
              ? 'Profile deletion was interrupted by an account change. Its outcome could not be confirmed. Please check the original account before retrying.'
              : null,
          );
          this.deleteDialog?.close();
        } else if (!this.deletingProfile()) {
          this.deleteDialog?.close();
        }
      });
  }

  protected requestDeleteProfile(): void {
    if (this.deleteDialog || this.deletingProfile() || this.profileDeleted()) return;

    this.authenticatedUserId$.pipe(take(1)).subscribe((ownerId) => {
      const template = this.deleteProfileTemplate();
      if (!ownerId || !template) return;

      this.openDeleteProfileDialog(template, ownerId);
    });
  }

  protected confirmDeleteProfile(): void {
    if (this.deletingProfile() || this.profileDeleted() || !this.deleteDialog) return;

    this.authenticatedUserId$.pipe(take(1)).subscribe((ownerId) => {
      if (!ownerId || ownerId !== this.profileOwnerId) return;

      this.startProfileDeletion(ownerId);
    });
  }

  private openDeleteProfileDialog(template: TemplateRef<unknown>, ownerId: string): void {
    this.profileOwnerId = ownerId;
    this.profileDeletionError.set(null);
    this.deleteDialog = this.dialog.open(template, {
      width: '32rem',
      maxWidth: 'calc(100vw - 2rem)',
      ariaDescribedBy: 'delete-profile-description',
      autoFocus: '.cancel-delete',
      closeOnNavigation: false,
    });
    this.deleteDialog
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.deleteDialog = undefined;
      });
  }

  private startProfileDeletion(ownerId: string): void {
    this.deletingProfile.set(true);
    this.profileDeletionError.set(null);
    this.deleteDialog!.disableClose = true;
    this.sessionSync.setSyncPaused(true);
    this.deletionRequest = this.userApi
      .deleteMe()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.deletingProfile.set(false);
          if (!this.profileDeleted()) this.sessionSync.setSyncPaused(false);
        }),
      )
      .subscribe({
        next: () => this.handleProfileDeleted(ownerId),
        error: (error: unknown) => this.handleProfileDeletionError(error),
      });
  }

  private handleProfileDeleted(ownerId: string): void {
    this.profileDeleted.set(true);
    if (!removePendingSessionsForOwner(ownerId)) {
      this.profileDeletionError.set(
        'Your profile was deleted, but local session data could not be cleared. Close this tab before signing in again.',
      );
    }
    this.deleteDialog?.close();
    void this.router.navigateByUrl('/');
    this.auth
      .logout({ logoutParams: { returnTo: new URL('.', document.baseURI).href } })
      .subscribe({
        error: () =>
          this.profileDeletionError.set(
            'Your profile was deleted, but sign-out failed. Please use Log out before continuing.',
          ),
      });
  }

  private handleProfileDeletionError(error: unknown): void {
    if (this.deleteDialog) this.deleteDialog.disableClose = false;
    const detail: unknown = error instanceof HttpErrorResponse ? error.error?.detail : null;
    this.profileDeletionError.set(
      typeof detail === 'string'
        ? detail
        : 'Profile deletion could not be completed. Please try again.',
    );
  }

  protected logIn(signUp = false): void {
    this.actionFailed.set(false);
    startLogin(this.auth, this.router.url, signUp).subscribe({
      error: () => this.actionFailed.set(true),
    });
  }

  protected logOut(): void {
    this.accountMenu()?.closeMenu();
    this.actionFailed.set(false);
    this.auth
      .logout({ logoutParams: { returnTo: new URL('.', document.baseURI).href } })
      .subscribe({ error: () => this.actionFailed.set(true) });
  }
}
