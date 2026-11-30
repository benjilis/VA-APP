import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { MODE_DONNEES_JETON } from '../config/mode-donnees.jeton';
import { ApiAuthService } from './api-auth.service';
import { AuthService } from './auth.service';

const MESSAGE_CHANGEMENT_OBLIGATOIRE = 'Changement de mot de passe obligatoire.';
const URLS_SANS_REDIRECTION = ['/api/auth/connexion', '/api/auth/moi'];

/**
 * Mode mocks : ajoute le jeton (et, en simulation, l'en-tête X-Fake-User attendu par le back).
 * Mode api : la session est portée par un cookie, aucun en-tête ; 401 → retour à la connexion,
 * 403 « Changement de mot de passe obligatoire. » → page /mot-de-passe.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  if (inject(MODE_DONNEES_JETON) === 'api') {
    const router = inject(Router);
    return next(req).pipe(
      catchError((e: unknown) => {
        if (e instanceof HttpErrorResponse) traiterErreurApi(e, req.url, auth, router);
        return throwError(() => e);
      }),
    );
  }
  const token = auth.getAccessToken();
  const user = auth.user();
  if (!token || !user) return next(req);
  return next(
    req.clone({
      setHeaders: { Authorization: `Bearer ${token}`, 'X-Fake-User': user.objectId },
    }),
  );
};

function traiterErreurApi(e: HttpErrorResponse, url: string, auth: AuthService, router: Router): void {
  if (e.status === 401 && !URLS_SANS_REDIRECTION.some((u) => url.startsWith(u))) {
    auth.oublierSession();
    if (!router.url.startsWith('/login')) {
      void router.navigate(['/login'], { queryParams: { returnUrl: router.url } });
    }
  } else if (e.status === 403 && (e.error as { detail?: string } | null)?.detail === MESSAGE_CHANGEMENT_OBLIGATOIRE) {
    if (auth instanceof ApiAuthService) auth.exigerChangementMotDePasse();
    if (!router.url.startsWith('/mot-de-passe')) void router.navigateByUrl('/mot-de-passe');
  }
}
