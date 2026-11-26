import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { ApplicationConfig, LOCALE_ID, inject, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding, withNavigationErrorHandler, withRouterConfig } from '@angular/router';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { AuthService, MockEntraIdAuthService } from './core/auth/auth.service';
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
    // Auth simulée ; remplacer par une implémentation MSAL / Entra ID plus tard.
    { provide: AuthService, useClass: MockEntraIdAuthService },
    // Services métier mockés ; remplacer par des implémentations HTTP plus tard.
    provideMockServices(),
  ],
};
