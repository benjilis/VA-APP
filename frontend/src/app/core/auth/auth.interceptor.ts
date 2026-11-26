import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from './auth.service';

/** Ajoute le jeton (et, en simulation, l'en-tête X-Fake-User attendu par le back). */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.getAccessToken();
  const user = auth.user();
  if (!token || !user) return next(req);
  return next(
    req.clone({
      setHeaders: { Authorization: `Bearer ${token}`, 'X-Fake-User': user.objectId },
    }),
  );
};
