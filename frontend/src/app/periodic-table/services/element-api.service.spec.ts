import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { apiBaseUrl } from '../../core/auth/auth.config';
import { ElementApiService } from './element-api.service';

describe('ElementApiService', () => {
  let service: ElementApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ElementApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('gets discoveries in the backend camelCase format', async () => {
    const result = firstValueFrom(service.getDiscoveries());
    const response = { discoveredElementIds: [1, 6, 8, 12] };
    http
      .expectOne({ method: 'GET', url: `${apiBaseUrl}/api/elements/discoveries` })
      .flush(response);
    expect(await result).toEqual(response);
  });
});
