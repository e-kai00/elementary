import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthService } from '@auth0/auth0-angular';
import { MatProgressBar } from '@angular/material/progress-bar';
import {
  catchError,
  combineLatest,
  distinctUntilChanged,
  map,
  of,
  startWith,
  switchMap,
} from 'rxjs';

import { CHEMICAL_ELEMENTS } from '../../../learning/data/chemical-elements.data';
import type { ChemicalElement } from '../../../learning/models/chemical-element.model';

import { ElementApiService } from '../../services/element-api.service';

@Component({
  selector: 'app-periodic-table-page',
  standalone: true,
  imports: [MatProgressBar],
  templateUrl: './periodic-table-page.html',
  styleUrl: './periodic-table-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PeriodicTablePageComponent {
  private readonly auth = inject(AuthService);
  private readonly elementApi = inject(ElementApiService);

  protected readonly elements = CHEMICAL_ELEMENTS;
  protected readonly discoveries = toSignal(this.loadDiscoveries(), {
    initialValue: { status: 'loading' as const, discoveredElementIds: [] },
  });
  protected readonly discoveredElementIds = computed(
    () => new Set(this.discoveries().discoveredElementIds),
  );
  protected readonly discoveredCount = computed(
    () =>
      this.elements.filter((element) => this.discoveredElementIds().has(element.atomicNumber))
        .length,
  );

  protected tableColumn(element: ChemicalElement): number | null {
    if (element.category === 'lanthanide') {
      return element.atomicNumber - 54;
    }
    if (element.category === 'actinide') {
      return element.atomicNumber - 86;
    }
    return element.group;
  }

  protected tableRow(element: ChemicalElement): number {
    if (element.category === 'lanthanide') {
      return 9;
    }
    if (element.category === 'actinide') {
      return 10;
    }
    return element.period;
  }

  private loadDiscoveries() {
    return combineLatest([this.auth.isAuthenticated$, this.auth.user$]).pipe(
      map(([authenticated, user]) => (authenticated ? user?.sub : null)),
      distinctUntilChanged(),
      switchMap((ownerId) =>
        ownerId
          ? this.elementApi.getDiscoveries().pipe(
              map((response) => ({ status: 'loaded' as const, ...response })),
              startWith({ status: 'loading' as const, discoveredElementIds: [] }),
              catchError(() => of({ status: 'error' as const, discoveredElementIds: [] })),
            )
          : of({
              status: ownerId === null ? ('signed-out' as const) : ('loading' as const),
              discoveredElementIds: [],
            }),
      ),
    );
  }
}
