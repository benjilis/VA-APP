import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { DonneesDemoHttpService } from './donnees-demo.http-service';

describe('DonneesDemoHttpService (B2-C3)', () => {
  let service: DonneesDemoHttpService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), DonneesDemoHttpService] });
    service = TestBed.inject(DonneesDemoHttpService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('B2-C3 persistanceDisponible : vrai en mode api', () => {
    expect(service.persistanceDisponible()).toBe(true);
  });

  it('B2-C3 reinitialiser : échoue avec le message imposé, sans requête HTTP', async () => {
    await expect(firstValueFrom(service.reinitialiser())).rejects.toThrow(
      'La réinitialisation des données n\'est pas disponible sur le serveur.',
    );
    http.expectNone(() => true);
  });
});
