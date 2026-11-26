import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header class="topbar">
      <a class="brand" routerLink="/">Gestion de projet</a>
      <nav>
        <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Accueil</a>
      </nav>
      <div class="user">
        <span>{{ auth.user()?.name }}</span>
        <button type="button" (click)="logout()">Déconnexion</button>
      </div>
    </header>
    <main class="content"><router-outlet /></main>
  `,
  styles: `
    .topbar { display: flex; align-items: center; gap: 1.5rem; padding: 0 1rem; height: 56px; background: #172b4d; color: #fff; }
    .brand { color: #fff; font-weight: 700; text-decoration: none; }
    nav { flex: 1; display: flex; gap: 1rem; }
    nav a { color: #c1c7d0; text-decoration: none; }
    nav a.active { color: #fff; }
    .user { display: flex; align-items: center; gap: .75rem; }
    .user button { background: transparent; color: #fff; border: 1px solid #fff6; border-radius: 4px; padding: .25rem .75rem; cursor: pointer; }
    .content { padding: 1.5rem 1rem; }
  `,
})
export class Shell {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  logout(): void {
    this.auth.logout();
    void this.router.navigateByUrl('/login');
  }
}
