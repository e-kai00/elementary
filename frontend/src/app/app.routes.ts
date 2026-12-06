import { Routes } from '@angular/router';
import { authGuardFn } from '@auth0/auth0-angular';
import { HomePageComponent } from './home/components/home-page/home-page';
import { LearningPageComponent } from './learning/components/learning-page/learning-page';
import { ProgressPageComponent } from './progress/components/progress-page/progress-page';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    component: HomePageComponent,
  },
  {
    path: 'learn',
    component: LearningPageComponent,
  },
  {
    path: 'progress',
    component: ProgressPageComponent,
    canActivate: [authGuardFn],
  },
  {
    path: 'periodic-table',
    loadComponent: () =>
      import('./periodic-table/components/periodic-table-page/periodic-table-page').then(
        (module) => module.PeriodicTablePageComponent,
      ),
    canActivate: [authGuardFn],
  },
];
