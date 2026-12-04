import { AsyncPipe } from '@angular/common';
import { Component, inject, signal, viewChild } from '@angular/core';
import type { ElementRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router, RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { combineLatest, distinctUntilChanged, filter, map, merge } from 'rxjs';

import { startLogin } from './core/auth/start-login';
import { LearningSessionSyncService } from './learning/services/learning-session-sync.service';

@Component({
  selector: 'app-root',
  imports: [AsyncPipe, RouterLink, RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly actionFailed = signal(false);
  protected readonly apiStatus = inject(LearningSessionSyncService).apiStatus;
  private readonly accountPopover = viewChild<ElementRef<HTMLElement>>('accountPopover');

  constructor() {
    merge(
      this.router.events.pipe(filter((event) => event instanceof NavigationStart)),
      combineLatest([this.auth.isAuthenticated$, this.auth.user$]).pipe(
        map(([authenticated, user]) => (authenticated ? user?.sub : null)),
        distinctUntilChanged(),
      ),
    )
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.accountPopover()?.nativeElement.hidePopover());
  }

  protected logIn(signUp = false): void {
    this.actionFailed.set(false);
    startLogin(this.auth, this.router.url, signUp).subscribe({
      error: () => this.actionFailed.set(true),
    });
  }

  protected positionAccountPopover(event: Event, button: HTMLButtonElement): void {
    if (!('newState' in event) || event.newState !== 'open') {
      return;
    }
    const bounds = button.getBoundingClientRect();
    const panel = this.accountPopover()?.nativeElement;
    panel?.style.setProperty('--account-top', `${bounds.bottom}px`);
    panel?.style.setProperty(
      '--account-right',
      `${Math.max(0, button.ownerDocument.documentElement.clientWidth - bounds.right)}px`,
    );
  }

  protected logOut(): void {
    this.accountPopover()?.nativeElement.hidePopover();
    this.actionFailed.set(false);
    this.auth
      .logout({ logoutParams: { returnTo: new URL('.', document.baseURI).href } })
      .subscribe({ error: () => this.actionFailed.set(true) });
  }
}
