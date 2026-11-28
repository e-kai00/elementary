import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';

import { apiBaseUrl } from '../../core/auth/auth.config';
import type { ElementDiscoveries } from '../models/element-discoveries.model';

@Injectable({ providedIn: 'root' })
export class ElementApiService {
  private readonly http = inject(HttpClient);

  getDiscoveries(): Observable<ElementDiscoveries> {
    return this.http.get<ElementDiscoveries>(`${apiBaseUrl}/api/elements/discoveries`);
  }
}
