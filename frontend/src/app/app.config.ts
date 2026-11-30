import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { ApplicationConfig, LOCALE_ID, Provider, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding, withNavigationErrorHandler, withRouterConfig } from '@angular/router';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { ApiAuthService } from './core/auth/api-auth.service';
import { AuthService, MockEntraIdAuthService } from './core/auth/auth.service';
import { MODE_DONNEES } from './core/config/mode-donnees';
import { CompteHttpService } from './core/http/compte.http-service';
import { provideHttpServices } from './core/http/provide-http-services';
import { CompteService } from './core/services/compte.service';
import { provideMockServices } from './core/mock/provide-mock-services';
import { NotificationService } from './core/notifications/notification.service';

registerLocaleData(localeFr);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: LOCALE_ID, useValue: 'fr-FR' },
    provideRouter(
      routes,
      withComponentInputBinding(),
      withRouterConfig({ resolveNavigationPromiseOnError: true }),
      withNavigationErrorHandler(() => inject(NotificationService).erreur('Impossible de charger cette page. Réessayez.')),
    ),
    provideHttpClient(withInterceptors([authInterceptor])),
    ...providersDonnees(),
    // Restaure la session (mode api : GET /api/auth/moi) avant la première navigation.
    provideAppInitializer(() => firstValueFrom(inject(AuthService).initialiser(), { defaultValue: undefined })),
  ],
};

/** B2 : mode `mocks` (maquette GitHub Pages, tests) ou `api` (configurations de build `api` et `api-production`). */
function providersDonnees(): Provider[] {
  return MODE_DONNEES === 'api'
    ? [{ provide: AuthService, useClass: ApiAuthService }, { provide: CompteService, useClass: CompteHttpService }, ...provideHttpServices()]
    : [{ provide: AuthService, useClass: MockEntraIdAuthService }, ...provideMockServices()];
}
