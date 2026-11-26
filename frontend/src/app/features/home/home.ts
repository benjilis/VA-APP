import { Component, inject } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-home',
  template: `
    <h1>Bienvenue, {{ auth.user()?.name }}</h1>
    <p>Rôles : {{ auth.user()?.roles?.join(', ') }}</p>
  `,
})
export class Home {
  protected readonly auth = inject(AuthService);
}
