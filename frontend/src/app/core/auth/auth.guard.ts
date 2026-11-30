import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  return auth.isAuthenticated()
    ? true
    : inject(Router).createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

/** Tant que le changement de mot de passe est obligatoire, aucune page de l'application n'est accessible. */
export const doitChangerGuard: CanActivateFn = () =>
  inject(AuthService).doitChangerMotDePasse() ? inject(Router).createUrlTree(['/mot-de-passe']) : true;
